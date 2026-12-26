import { realpathSync, mkdtempSync, rmSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../examples/vault-sample.ts';
import { loadVault } from '../adapters/vault/files.ts';
import { household, vaultTool } from '../adapters/vault/answers.ts';
import type { Grant } from '../adapters/vault/access.ts';

test('rebuild from Markdown projects cash, leave and pickup without mutating the plan', async t=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'cosmic-calc-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const vault=join(dir,'sample');
  sample(vault);
  const {graph,version}=loadVault(vault);
  const run=(v: 'baseline'|'delayed'|'rescheduled'|'pickup')=>household(graph,v,'2027-01-01');
  for(const name of ['baseline','delayed','rescheduled'] as const){
    const result=run(name);
    assert.equal(result.status,'checked');
    assert.equal(result.forecast.closing['resource.cash'],8500000);
    assert.equal(result.forecast.closing['resource.leave'],1);
    assert.deepEqual(result.findings.map(f=>f.reason),name==='baseline'?[]:name==='delayed'?['reserve','gap']:['reserve']);
  }
  const pickup=run('pickup');
  assert.equal(pickup.status,'checked');
  assert.equal(pickup.findings[0].reason,'handoff');
  assert.equal(loadVault(vault).version,version);
  assert.equal(household(graph,'pickup','2027-02-01').status,'incomplete');
  const grant:Grant={actor:'human',id:'one',principal:'demo',purpose:'forecast',destination:'local',
    vault,rights:['read','release'],scopes:['view:delayed'],revoked:false,expires:Date.now()+60000};
  const tool=vaultTool({session:grant,current:()=>grant});
  const ask=async()=> (await tool.execute('',{view:'delayed'})).content[0].text;
  await assert.rejects(tool.execute('',{view:'pickup'}),/denied/);
  await assert.rejects(tool.execute('',{view:'delayed',path:'/'}),/Invalid/);
  assert.match(await ask(),/2027-01-10.*₹5,000/);
  const file=join(vault,'fees.md');
  writeFileSync(file,readFileSync(file,'utf8').replace('-2000000','-2200000'));
  assert.match(await ask(),/2027-01-10.*₹7,000/);
  unlinkSync(file);
  await assert.rejects(ask(),/withheld/);
});
