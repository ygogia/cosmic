import { ledger, type Account, type Posting } from '../src/ledger.ts';
import { integer, localDate } from '../src/project.ts';

const headers = {
  signed: 'Date,Reference,Description,Amount',
  india: 'Transaction Date,Reference,Narration,Debit,Credit'
};

// A single physical line per posting. Quoted fields support commas and doubled quotes.
function fields(line: string) {
  const result: string[] = [];
  let value = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (line[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') {
      result.push(value.trim());
      value = '';
      closed = false;
    } else if (closed) throw Error('Unexpected character after quote');
    else if (c === '"' && !value) quoted = true;
    else if (c === '"') throw Error('Unexpected quote');
    else value += c;
  }
  if (quoted) throw Error('Unclosed quote');
  return [...result, value.trim()];
}

function minor(text: string, indian: boolean) {
  const valid = indian
    ? /^(?:\d+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/
    : /^[+-]?\d+(?:\.\d{1,2})?$/;
  if (!valid.test(text)) throw Error('Invalid amount');
  const [whole, fraction = ''] = text.replaceAll(',', '').split('.');
  return integer(Number(whole + fraction.padEnd(2, '0')));
}

export type StatementFormat = keyof typeof headers;

export function parseStatement(account: Account, csv: string, format: StatementFormat) {
  if (!Object.hasOwn(headers, format) || !['INR', 'USD', 'EUR', 'GBP'].includes(account.currency)
      || (format === 'india' && account.currency !== 'INR')) throw Error('Unsupported format or currency');
  const lines = csv.replace(/^\uFEFF/, '').replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.shift() !== headers[format] || !lines.length) throw Error('Expected header and data');
  return lines.map((line, index) => {
    try {
      const cells = fields(line);
      const [raw, reference, description, amount, credit] = cells;
      const india = format === 'india';
      if (cells.length !== (india ? 5 : 4) || !reference || !description || line.includes('\r')) {
        throw Error('Invalid fields');
      }
      if (india && (!/^\d{2}\/\d{2}\/\d{4}$/.test(raw) || Boolean(amount) === Boolean(credit))) {
        throw Error('Expected day/month/year and one amount');
      }
      const date = localDate(india ? raw.split('/').reverse().join('-') : raw);
      const delta = india ? (credit ? minor(credit, true) : -minor(amount, true)) : minor(amount, false);
      if (!delta || date < account.openingDate) throw Error('Invalid posting');
      return { account: account.id, date, reference, description, amount: delta };
    } catch {
      throw Error('Invalid statement row at line ' + (index + 2));
    }
  });
}

export function importStatement(account: Account, csv: string, format: StatementFormat,
                                previous: readonly Posting[] = []) {
  return ledger(account, [...previous, ...parseStatement(account, csv, format)]);
}
