import { randomUUID } from 'node:crypto';
import { chmodSync, lstatSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { localDate } from '../../src/project.ts';
import { authorize, type Access } from './access.ts';
import { digest, loadVault, readText } from './files.ts';
import { frontmatter, parseNote } from './markdown.ts';
import { rebuild } from './graph.ts';

type Draft = {
  id: string; vault: string; target: string; actor: string; principal: string;
  before: string | null; after: string; revision: number; version: string;
  result: string; status: string;
};

function journal<T>(directory: string, vault: string, fn: (db: DatabaseSync) => T) {
  const root = realpathSync(directory);
  const stat = lstatSync(directory);
  if (!stat.isDirectory() || root !== resolve(directory) || stat.mode & 0o077 ||
      root === vault || root.startsWith(vault + sep) || vault.startsWith(root + sep))
    throw Error('Select a separate private state directory');
  const file = join(root,'proposals.sqlite');
  const current = lstatSync(file,{throwIfNoEntry:false});
  if (current && (!current.isFile() || current.nlink !== 1)) throw Error('Invalid journal');
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, vault TEXT, target TEXT, actor TEXT,' +
      'principal TEXT, before TEXT, after TEXT, revision INTEGER, version TEXT, result TEXT, status TEXT) STRICT');
    const value = fn(db);
    db.exec('COMMIT');
    return value;
  } finally { db.close(); }
}

// A review date is a prompt for reflection. It cannot change success criteria,
// goal status, permissions, financial facts or scheduling. Preserve the body verbatim.
function plan(root: string, target: string, date: string) {
  const { graph,files,version } = loadVault(root);
  const goal = graph.get(target,'goal');
  const {path,hash} = files.get(target)!;
  const raw = readText(path);
  if (digest(raw) !== hash) throw Error('Stale proposal');
  const { doc, body, newline } = frontmatter(raw);
  const before = goal.fields.review_on as string | undefined;
  if (goal.fields.status !== 'active' || typeof date !== 'string' ||
      localDate(date) < goal.fields.chosen_on || date === before) throw Error('Invalid goal review date');
  doc.set('review_on',date);
  const updated = (raw.startsWith('\uFEFF') ? '\uFEFF' : '') +
    ('---\n'+doc.toString({lineWidth:0})+'---\n').replaceAll('\n',newline) + body;
  const next = parseNote(goal.title, updated);
  rebuild(graph.all.map(n=>n.id===target ? next : n));
  if (JSON.stringify(next.fields)!==JSON.stringify({...goal.fields,review_on:date})) throw Error('Unexpected edit');
  return { before:before ?? null, revision:Number(goal.fields.revision), version, path, updated, hash };
}

export function proposeReview(access: Access, state: string, target: string, date: string) {
  const verify = authorize(access,'goal:'+target,'read','propose','release');
  const {vault,actor,principal} = access.session;
  const p = plan(vault,target,date);
  const id = randomUUID();
  return journal(state,vault,db=>{
    verify();
    db.prepare("INSERT INTO drafts VALUES(?,?,?,?,?,?,?,?,?,?,'pending')")
      .run(id,vault,target,actor,principal,p.before,date,p.revision,p.version,digest(p.updated));
    return id;
  });
}

export function review(access: Access, state: string, target: string, id: string,
                       action: 'inspect' | 'reject' | 'approve') {
  const verify = authorize(access,'goal:'+target,'read','review','release');
  const {vault} = access.session;
  return journal(state,vault,db=>{
    const draft = db.prepare('SELECT * FROM drafts WHERE vault=? AND target=? AND id=?')
      .get(vault,target,id) as Draft | undefined;
    if (!draft) throw Error('No matching proposal');
    const {actor,before,after,revision,status} = draft;
    if (action === 'inspect') {
      verify();
      return {id,target,actor,before,after,revision,status};
    }
    if (status !== 'pending') throw Error('Decision already recorded');
    if (action === 'approve') {
      verify('apply');
      const p = plan(vault,target,after);
      if (p.version !== draft.version || p.revision !== revision || p.before !== before ||
          digest(p.updated) !== draft.result) throw Error('Stale proposal');
      const tmp = join(dirname(p.path),'.review-'+randomUUID());
      writeFileSync(tmp,p.updated,{mode:0o600,flag:'wx'});
      try {
        chmodSync(tmp,0o600);
        if (realpathSync(p.path)!==p.path || digest(readText(p.path))!==p.hash) throw Error('Stale proposal');
        verify('apply');
        renameSync(tmp,p.path);
      } catch (error) { unlinkSync(tmp); throw error; }
    } else if (action === 'reject') verify();
    else throw Error('Invalid review action');
    const result = action === 'approve' ? 'applied' : 'rejected';
    db.prepare('UPDATE drafts SET status=? WHERE id=?').run(result,id);
    return {id,status:result};
  });
}

// The host binds one goal. An assistant never receives a path, reviewer or raw document.
export function proposalTool(access: Access, state: string, target: string) {
  if (access.session.actor !== 'assistant') throw Error('Assistant session required');
  return {
    name: 'cosmic_propose_review',
    description: 'Suggest a review date for one authorised fictional goal. A human must decide.',
    parameters: { type:'object',properties:{date:{type:'string'}},required:['date'],additionalProperties:false },
    async execute(_id: string, input: unknown) {
      if (!input || typeof input !== 'object' || Object.keys(input).length !== 1 ||
          !Object.hasOwn(input,'date')) throw Error('Expected only date');
      const id = proposeReview(access,state,target,(input as {date:string}).date);
      return {content:[{type:'text',text:'Pending human review: '+id}]};
    }
  };
}
