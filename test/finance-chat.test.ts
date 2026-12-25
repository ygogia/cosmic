import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { registerFinanceTool, type financeTool } from '../adapters/finance-chat.ts';
import type { Access, Grant } from '../src/finance-access.ts';
import { compareMonths } from '../src/monthly.ts';
import { current, confirmed, january } from '../examples/statements.ts';
import { importStatement } from '../adapters/statements.ts';

const request = { account: current.id, first: '2027-01', last: '2027-01' };
const privateChat = { caller: 'person', destination: 'private-inbox', private: true };
const grant = { ...privateChat, ...request, version: confirmed.version, readSpending: true, releaseTotals: true };
function result() {
  const book = importStatement(current, january.csv, january.format);
  return compareMonths(current, book.postings, [{ ...january, status: 'accepted', acceptedAt: 1 }],
    confirmed, request.first, request.last);
}
function mock(access: Partial<Access> = {}) {
  const tools: ReturnType<typeof financeTool>[] = [];
  registerFinanceTool({ registerTool: tool => tools.push(tool) }, {
    context: () => privateChat, grant: () => grant, read: result, ...access
  });
  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, 'cosmic_spending_summary');
  return (input: unknown) => tools[0].execute('once', input);
}

test('private one-time summary releases only the permitted period and totals', async () => {
  const run = mock();
  const response = await run(request);
  assert.deepEqual(response.details, { synthetic: true });
  assert.match(response.content[0].text, /2027-01-01 through 2027-01-31[\s\S]*unverified[\s\S]*INR 1100.00/);
  assert.doesNotMatch(JSON.stringify(response), /Market|P1|P2|Groceries|8900|private-inbox|current/);
  assert.deepEqual(await run(request), response);
  const fail = mock({ read: () => { throw Error('sensitive-marker'); } });
  await assert.rejects(fail(request), { message: 'Spending summary unavailable' });
  const outside = result();
  assert.equal(outside.status, 'declared');
  outside.months[0].to = '2027-02-28';
  await assert.rejects(mock({ read: () => outside })(request), /unavailable/);
});

test('ungranted accounts, shared chats and extra arguments cause zero reads', async () => {
  let reads = 0;
  const read = () => { reads++; return result(); };
  const run = mock({ read });
  for (const input of [null, {}, [], { ...request, account: 'other' }, { ...request, first: '2026-12' },
      { ...request, last: '2027-02' }, { ...request, first: '2027-13' },
      ...['path', 'query', 'write', 'schedule', 'destination', 'caller', 'grant', 'version']
        .map(key => ({ ...request, [key]: 'outside-scope' }))]) {
    await assert.rejects(run(input));
  }
  for (const context of [{ ...privateChat, private: false }, { ...privateChat, caller: 'other' },
      { ...privateChat, destination: 'other' }]) {
    await assert.rejects(mock({ read, context: () => context })(request));
  }
  for (const permission of [undefined, { ...grant, readSpending: false }, { ...grant, releaseTotals: false }]) {
    await assert.rejects(mock({ read, grant: () => permission })(request));
  }
  assert.equal(reads, 0);
});

test('withdrawal or a destination change during calculation prevents release', async () => {
  for (const change of ['revoke', 'redirect', 'version']) {
    let permission: Grant | undefined = { ...grant };
    const chat = { ...privateChat };
    let reads = 0;
    const run = mock({
      grant: () => permission, context: () => chat,
      read: async () => {
        reads++;
        const report = result();
        if (change === 'revoke') permission = undefined;
        if (change === 'redirect') {
          chat.destination = 'other';
          permission = { ...grant, destination: chat.destination };
        }
        if (change === 'version') permission = { ...grant, version: 'other' };
        return report;
      }
    });
    await assert.rejects(run(request), { message: 'Spending summary unavailable' });
    assert.equal(reads, 1);
  }
});

test('the offline harness withholds the entire comparison for a missing month', () => {
  const run = (...args: string[]) => execFileSync(process.execPath, ['examples/finance-chat.ts', ...args],
    { encoding: 'utf8' });
  assert.match(run(), /INR 1100.00[\s\S]*INR 600.00[\s\S]*INR 300.00/);
  const output = run('--gap');
  assert.match(output, /Comparison withheld/);
  assert.doesNotMatch(output, /INR|Market|P1/);
});

test('release requires exactly one full calendar interval per requested month in order', async () => {
  const range = { ...request, first: '2027-12', last: '2028-02' };
  const report = compareMonths({ ...current, openingDate: '2027-12-01' }, [], [
    { start: '2027-12-01', end: '2028-02-29', status: 'accepted', acceptedAt: 1 }
  ], confirmed, range.first, range.last);
  assert.equal(report.status, 'declared');
  const [dec, jan, feb] = report.months;
  const execute = (months: typeof report.months, to = report.to) => mock({
    grant: () => ({ ...grant, ...range }), read: () => ({ ...report, months, to })
  })(range);
  assert.match((await execute(report.months)).content[0].text, /2028-02-29/);
  for (const rows of [
    [], [dec, jan], [dec, feb], [dec, jan, jan, feb], [jan, dec, feb], [dec, jan, feb, feb],
    [dec, { ...jan, to: '2028-01-02' }, feb], [dec, { ...jan, from: '2028-01-02' }, feb],
    [dec, jan, { ...feb, to: '2028-02-28' }]
  ]) {
    await assert.rejects(execute(rows), { message: 'Spending summary unavailable' });
  }
  await assert.rejects(execute([dec, jan, { ...feb, to: '2028-02-28' }], '2028-02-28'), /unavailable/);
});
