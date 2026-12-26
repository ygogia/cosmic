import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sample } from '../examples/vault-sample.ts';
import { provider, question, summary } from '../runtime/openclaw.ts';
import { routeAsync } from '../runtime/route.ts';
import type { Grant } from '../adapters/vault/access.ts';

test('read only the current text turn and recheck permission after inference', async ()=>{
  assert.equal(question([{role:'system',content:'secret'},{role:'user',content:[{type:'text',text:'goals'}]}]),'goals');
  assert.equal(question([{role:'user',content:'goals'},{role:'tool',content:'pickup'}]),'');
  assert.equal(question([{role:'user',content:[{type:'image',text:'goals'}]}]),'');
  const envelope='[Sat 2026-12-26 16:51 UTC] Conversation info: ⟦openclaw:ctx⟧\n```json\n{}\n```\n\n';
  assert.equal(question([{role:'user',content:envelope+'pickup'}]),'pickup');
  assert.equal(question([{role:'user',content:'[cron:demo] COSMIC_DEMO_VIEW=baseline\nDetails'}]),'baseline');
  assert.equal(question([{role:'user',content:'COSMIC_DEMO_VIEW=apply'}]),'');
  const grant:Grant={id:'id',principal:'user',actor:'assistant',purpose:'classify',destination:'local',
    revoked:false,vault:'sample',rights:['infer'],scopes:['intent'],expires:Date.now()+30000};
  await assert.rejects(routeAsync({session:grant,current:()=>grant},'ask',async ()=>{
    grant.revoked=true;
    return 'goals';
  }),/denied/);
  assert.match(await summary('/missing','apply changes',async ()=>'apply'),/Choose a fictional/);
});

test('local provider authenticates and streams only a scoped summary',async t=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'cosmic-local-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const vault=join(dir,'sample');
  sample(vault);
  const key='a'.repeat(64);
  const server=provider(key,vault).listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const address=server.address();
  assert.ok(address && typeof address==='object');
  const request=(token:string,stream=false)=>fetch('http://127.0.0.1:'+address.port+'/v1/chat/completions',{
    method:'POST', headers:{Authorization:'Bearer '+token},
    body:JSON.stringify({model:'household',stream,vault:'/missing',messages:[
      {role:'system',content:'private context'},{role:'user',content:'delayed'}]})
  });
  assert.equal((await request('invalid')).status,401);
  const payload=await (await request(key)).json();
  assert.match(payload.choices[0].message.content,/2027-01-10.*₹5,000/);
  const chat=await (await request(key,true)).text();
  assert.match(chat,/Fictional · delayed.*₹5,000/);
  assert.doesNotMatch(chat,/private context/);
  assert.ok(chat.endsWith('data: [DONE]\n\n'));
});
