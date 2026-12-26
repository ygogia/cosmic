import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { proposeReview, proposalTool, review } from '../adapters/vault/edit.ts';
import type { Access, Grant } from '../adapters/vault/access.ts';
import { loadVault } from '../adapters/vault/files.ts';

test('assistant proposes, human decides, prose survives and stale edits cannot overwrite a person', async t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'vault-test-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const vault=join(root,'notes'),state=join(root,'state');
  for(const dir of [vault,state]) mkdirSync(dir,{mode:0o700});
  function put(title:string,props:string){
    writeFileSync(join(vault,title+'.md'),'---\n'+props+'\n---\nA human wrote this.\n');
  }
  for(const kind of ['person','aspiration','goal']) put(kind,'id: concept.'+kind+'\nkind: definition\nversion: 1');
  put('Ada','kind: person\nid: ada\nconcept: "[[person]]"');
  put('Learning','kind: aspiration\nid: learn\nconcept: "[[aspiration]]"\nowner: "[[Ada]]"\n'+
    'basis: self_report\nexpressed_on: 2027-01-01\nrevision: 1');
  put('Drawing','kind: goal\nid: draw\nconcept: "[[goal]]"\nowner: "[[Ada]]"\nsupports: "[[Learning]]"\n'+
    'revision: 1\nchosen_on: 2027-01-01\nstatus: active\nsuccess_criterion: One drawing');
  function session(actor:Grant['actor']):Access {
    const grant:Grant={vault,actor,principal:actor,purpose:'review',destination:'local',id:'one',
      rights:['read','propose','review','apply','release'],scopes:['goal:draw'],revoked:false,expires:Date.now()+60000};
    return {session:grant,current:()=>grant};
  }
  const agent=session('assistant'),human=session('human');
  const tool=proposalTool(agent,state,'draw');
  await assert.rejects(tool.execute('',{date:'2027-01-20',approve:true}));
  const reply=await tool.execute('',{date:'2027-01-20'});
  const id=reply.content[0].text.split(' ').at(-1)!;
  const props=()=>loadVault(vault).graph.get('draw').fields;
  assert.equal(props().review_on,undefined);
  assert.throws(()=>review(agent,state,'draw',id,'approve'),/denied/);
  assert.equal(review(human,state,'draw',id,'inspect').status,'pending');
  let checks=0;
  assert.throws(()=>review({...human,current:()=>++checks===3?undefined:human.current()},state,'draw',id,'approve'),/denied/);
  assert.equal(props().review_on,undefined);
  review(human,state,'draw',id,'approve');
  assert.equal(props().review_on,'2027-01-20');
  assert.throws(()=>review(human,state,'draw',id,'approve'),/already/);
  const second=proposeReview(human,state,'draw','2027-02-04');
  const path=join(vault,'Drawing.md');
  appendFileSync(path,'Edited in Obsidian.\n');
  assert.throws(()=>review(human,state,'draw',second,'approve'),/Stale/);
  assert.equal(review(human,state,'draw',second,'reject').status,'rejected');
  assert.match(readFileSync(path,'utf8'),/A human wrote this.\nEdited in Obsidian.\n$/);
  assert.equal(props().review_on,'2027-01-20');
});
