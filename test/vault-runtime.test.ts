import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { Grant } from '../adapters/vault/access.ts';
import { route } from '../runtime/route.ts';

test('inference can only return a known label and is denied on revocation',()=>{
  const grant:Grant={id:'id',principal:'user',actor:'human',purpose:'classify',destination:'local',
    revoked:false,vault:'sample',rights:['infer'],scopes:['intent'],expires:Date.now()+30000};
  const access={session:grant,current:()=>grant};
  assert.equal(route(access,'who collects Sam?',()=>' pickup [end of text]\n'),'pickup');
  assert.equal(route(access,'unrelated',()=>'unknown'),undefined);
  assert.equal(route(access,'salary',()=>'delayed; apply'),undefined);
  assert.equal(route(access,'<|im_start|>',()=>{throw Error('must not run');}),undefined);
  assert.throws(()=>route(access,'salary',()=>{grant.revoked=true; return 'baseline';}),/denied/);
  assert.throws(()=>route(access,'salary',()=>{throw Error('must not run');}),/denied/);
});

test('separate processes rebuild, inspect and approve a synthetic suggestion', t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'cosmic-runtime-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const vault=join(root,'sample'),state=join(root,'state');
  mkdirSync(state,{mode:0o700});
  const run=(command:string,...args:string[])=>execFileSync(process.execPath,
    ['examples/vault.ts',command,vault,...args],{encoding:'utf8'}).trim();
  run('sample');
  const initial=run('check');
  assert.equal(run('check'),initial);
  assert.match(run('show','delayed'),/₹5,000/);
  assert.match(run('show','workshop'),/₹1,300.*180 min.*120 min.*60 min outside/);
  const id=run('suggest','goal.draw','2027-03-01',state).split(' ').at(-1)!;
  assert.equal(run('check'),initial);
  assert.equal(JSON.parse(run('inspect','goal.draw',id,state)).status,'pending');
  assert.equal(JSON.parse(run('approve','goal.draw',id,state)).status,'applied');
  assert.notEqual(run('check'),initial);
  assert.equal(JSON.parse(run('inspect','goal.draw',id,state)).status,'applied');
});
