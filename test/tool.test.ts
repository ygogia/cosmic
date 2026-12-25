import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import plugin from '../index.ts';

test('OpenClaw manifest declares the registered tool and bundled skill', () => {
  const manifest = JSON.parse(readFileSync(new URL('../openclaw.plugin.json', import.meta.url), 'utf8'));
  assert.equal(manifest.id, plugin.id);
  const names: string[] = [];
  plugin.register({ registerTool: tool => names.push(tool.name) });
  assert.deepEqual(manifest.contracts.tools, names);
  assert.deepEqual(names, ['cosmic_forecast', 'cosmic_life']);
  const life = '../' + manifest.skills[0] + '/cosmic-life/SKILL.md';
  assert.match(readFileSync(new URL(life, import.meta.url), 'utf8'), /^name: cosmic-life\r?$/m);
  const path = '../' + manifest.skills[0] + '/cosmic-forecast/SKILL.md';
  assert.match(readFileSync(new URL(path, import.meta.url), 'utf8'), /^name: cosmic-forecast\r?$/m);
});

test('registers a read-only fixture tool with evidence and decision dates', async () => {
  const tools: { name: string; execute(id: string, data: unknown): Promise<{ content: { text: string }[] }> }[] = [];
  plugin.register({ registerTool: t => tools.push(t) });
  assert.equal(tools.length, 2);
  const tool = tools[0];
  assert.equal(tool.name, 'cosmic_forecast');
  const run = async (scenario: string) => (await tool.execute('demo', { scenario })).content[0].text;
  assert.match(await run('baseline'), /Fictional projection.*No payments observed/);
  assert.match(await run('delayed'), /School fees on 8 Jan.*₹25,000.*₹5,000 below.*\nTrip deposit on 10 Jan.*₹5,000 funding gap/);
  assert.match(await run('rescheduled'), /No projected funding gap[\s\S]*First decision:.*8 Jan/);
  for (const invalid of [null, {}, { scenario: 'constructor' }, { scenario: 'real' },
    { scenario: 'delayed', recipient: 'other' }, { scenario: 'delayed', schedule: true }]) {
    await assert.rejects(tool.execute('demo', invalid));
  }
});
