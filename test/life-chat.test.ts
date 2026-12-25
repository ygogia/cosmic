import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import plugin from '../index.ts';
import { demoAuthority, lifeAnswer, lifeTool, views } from '../examples/life-chat.ts';
import { fictionalLife, today } from '../examples/life-household.ts';

test('the registered life tool explains decisions, sources and what-ifs while keeping its fixture intact', async () => {
  const tools = new Map<string, Pick<typeof lifeTool, 'execute'>>();
  plugin.register({ registerTool: tool => tools.set(tool.name, tool) });
  const tool = tools.get('cosmic_life')!;
  const ask = async (view: string) => (await tool.execute('test', { view })).content[0].text;
  const initial = await ask('overview');
  for (const view of views) assert.match(await ask(view), /Fictional household/);
  assert.match(initial, /3 Jan.*care appointment[\s\S]*5 Jan.*13:00/);
  assert.match(await ask('pickup'), /earlier reply[\s\S]*Alex must arrange[\s\S]*No message sent/);
  assert.match(await ask('connections'), /Salary → Cash → School fees/);
  assert.match(await ask('evidence'), /School notice · observed/);
  assert.match(await ask('delayed'), /8 Jan.*below reserve[\s\S]*10 Jan.*funding gap of ₹5,000/);
  assert.match(await ask('rescheduled'), /No projected funding gap/);
  assert.equal(await ask('overview'), initial);
  for (const data of [null, [], { view: 'accept' }, { view: 'constructor' }, { view: ['pickup'] },
    ...['path', 'grant', 'destination', 'action', 'schedule'].map(k => ({ view: 'care', [k]: 'other' }))]) {
    await assert.rejects(tool.execute('test', data));
  }
});

test('a private read checks identity and release rights before loading and after computation', () => {
  let reads = 0;
  const get = () => { reads++; return fictionalLife(); };
  const auth = demoAuthority();
  const input = { view: 'pickup' };
  assert.throws(() => lifeAnswer(input, today, () => ({ session: auth.session }), get));
  assert.throws(() => lifeAnswer(input, '2027-01-08', demoAuthority, get));
  assert.throws(() => lifeAnswer(input, today, () => ({
    ...auth, session: { ...auth.session, caller: 'lee' }
  }), get));
  assert.equal(reads, 0);
  assert.throws(() => lifeAnswer(input, today, () => auth, () => {
    auth.grant!.releaseSummary = false;
    return get();
  }), /denied/);
  assert.equal(reads, 1);
});

test('a typed session reopens a pending watch and can dispatch only once', t => {
  const run = (args: string[], input: string) => execFileSync(process.execPath, ['examples/life.ts', ...args],
    { input, encoding: 'utf8' });
  const created = run(['--chat'], 'status\npropose\naccept\ncheck\nexit\n');
  const name = /--resume (cosmic-household-[A-Za-z0-9]{6})/.exec(created)![1];
  t.after(() => rmSync(join(tmpdir(), name), { recursive: true, force: true }));
  assert.match(created, /No watch[\s\S]*Proposed[\s\S]*alert waiting/);
  const reopened = run(['--resume', name], 'dispatch\ndispatch\ninbox\nrevoke\ninbox\nexit\n');
  assert.match(reopened, /inbox 1[\s\S]*Simulated alert 1[\s\S]*revoked[\s\S]*Unavailable/);
  assert.doesNotMatch(reopened, /inbox 2/);
});
