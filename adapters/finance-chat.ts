import { spendingSummary, type Access } from '../src/finance-access.ts';
import { localDate } from '../src/project.ts';

function request(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== 3 || !['account', 'first', 'last'].every(k => Object.hasOwn(input, k))) {
    throw Error('Expected account and two months');
  }
  const { account, first, last } = input as Record<string, unknown>;
  if (typeof account !== 'string' || !account.trim() || typeof first !== 'string' ||
      typeof last !== 'string' || localDate(first + '-01') > localDate(last + '-01')) {
    throw Error('Invalid summary scope');
  }
  return { account, first, last };
}

// Separate from the installed forecast plugin. Only the synthetic harness registers this binding.
export function financeTool(access: Access) {
  return {
    name: 'cosmic_spending_summary',
    label: 'Cosmic spending summary',
    description: 'Monthly spending totals for an authorised fictional account in a private test conversation.',
    parameters: {
      type: 'object',
      properties: { account: { type: 'string' }, first: { type: 'string' }, last: { type: 'string' } },
      required: ['account', 'first', 'last'], additionalProperties: false
    },
    async execute(_id: string, input: unknown) {
      const scope = request(input);
      const summary = await spendingSummary(access, scope).catch(() => {
        throw Error('Spending summary unavailable');
      });
      const lines = ['Fictional spending from ' + summary.from + ' through ' + summary.to + '.'];
      if (summary.status === 'incomplete') {
        lines.push('Incomplete statement coverage or unresolved transactions. Comparison withheld.');
      } else {
        lines.push('Based on declared statement periods. Completeness is unverified.');
        for (const { month, total } of summary.months) {
          const digits = String(Math.abs(total)).padStart(3, '0');
          const amount = (total < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2);
          lines.push(month + ' · ' + summary.currency + ' ' + amount);
        }
      }
      return { content: [{ type: 'text', text: lines.join('\n') }], details: { synthetic: true } };
    }
  };
}

export function registerFinanceTool(api: { registerTool: (tool: ReturnType<typeof financeTool>) => void },
                                    access: Access) {
  api.registerTool(financeTool(access));
}
