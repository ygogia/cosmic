import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFinanceWorkspace, saveLedger } from '../adapters/finance-workspace.ts';
import { importBatch } from '../adapters/statement-history.ts';
import { confirmRules } from '../adapters/classifications.ts';
import { spendingHistory } from '../adapters/finance-reports.ts';
import { registerFinanceTool, type financeTool } from '../adapters/finance-chat.ts';
import { confirmed, current, january, february, march } from './statements.ts';

const dir = mkdtempSync(join(tmpdir(), 'cosmic-chat-'));
try {
  const file = join(dir, 'finance.sqlite');
  createFinanceWorkspace(file);
  saveLedger(file, current, []);
  const inputs = process.argv.includes('--gap') ? [january, march] : [january, february, march];
  for (const batch of inputs) importBatch(file, batch);
  confirmRules(file, current.id, confirmed);

  const request = { account: current.id, first: '2027-01', last: '2027-03' };
  const context = { caller: 'demo', destination: 'demo-inbox', private: true };
  const tools: ReturnType<typeof financeTool>[] = [];
  registerFinanceTool({ registerTool: tool => tools.push(tool) }, {
    context: () => context,
    grant: () => ({ ...context, ...request, version: confirmed.version, readSpending: true, releaseTotals: true }),
    read: scope => spendingHistory(file, scope.account, scope.version, scope.first, scope.last)
  });
  console.log((await tools[0].execute('demo', request)).content[0].text);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
