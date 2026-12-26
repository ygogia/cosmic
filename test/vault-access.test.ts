import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize, privateAnswer, type Grant, type Session } from '../adapters/vault/access.ts';

test('authority is checked before reading and again before releasing a result', () => {
  const session: Session = {principal:'owner',actor:'human',vault:'sample',purpose:'read',destination:'private'};
  const grant: Grant = {...session,id:'one',expires:Date.now()+60000,revoked:false,
    scopes:['summary'],rights:['read','release']};
  let current: Grant | undefined;
  let reads = 0;
  const access = { session, current: () => current };
  for (const changed of [undefined, {...grant,rights:['read'] as const}, {...grant,expires:0},
    {...grant,principal:'other'}, {...grant,purpose:'share'}, {...grant,vault:'other'},
    {...grant,destination:'group'}, {...grant,scopes:['other']}]) {
    current = changed;
    assert.throws(()=>privateAnswer(access,'summary',()=>++reads),/denied/);
  }
  assert.equal(reads,0);
  for (const changed of [{...grant,id:'replaced'}, {...grant,revoked:true}, undefined]) {
    current=grant;
    assert.throws(()=>privateAnswer(access,'summary',()=>{current=changed; return 'sensitive';}),/denied/);
  }
  current=grant;
  assert.equal(privateAnswer(access,'summary',()=>true),true);
  const assistant: Grant = {...grant,actor:'assistant',rights:['propose','apply','review']};
  for (const right of ['apply','review'] as const) {
    assert.throws(()=>authorize({session:assistant,current:()=>assistant},'summary',right),/denied/);
  }
});
