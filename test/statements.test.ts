import test from 'node:test';
import assert from 'node:assert/strict';
import { importStatement } from '../adapters/statements.ts';

const account = { id: 'a', opening: 0, openingDate: '2027-01-01', currency: 'INR' };
const header = 'Transaction Date,Reference,Narration,Debit,Credit\n';
const generic = 'Date,Reference,Description,Amount\n';

test('equivalent statement formats reconcile without duplicate postings', () => {
  const india = '\uFEFF' + header + '02/01/2027,x,"Shop, ""A""",0.05,\r\n03/01/2027,y,Pay,,"1,23,456.7"\r\n';
  const signed = generic + '2027-01-02,x,"Shop, ""A""",-0.05\n2027-01-03,y,Pay,+123456.70';
  const result = importStatement(account, india, 'india');
  assert.equal(result.closing, 12_345_665);
  assert.equal(result.postings[0].description, 'Shop, "A"');
  assert.deepEqual(importStatement(account, signed, 'signed', result.postings), result);
});

test('bad rows reject the whole input without echoing its contents', () => {
  for (const row of ['31/02/2027,x,Private,1,', '2027-01-01,x,Private,1,',
    '02/01/2027,x,Private,1,2', '02/01/2027,x,Private,,', '02/01/2027,x,Private,1.001,',
    '02/01/2027,x,Private,"1,000,00",', '02/01/2027,x,"Private,1,']) {
    assert.throws(() => importStatement(account, header + '01/01/2027,z,Pay,,100\n' + row, 'india'),
      { message: 'Invalid statement row at line 3' });
  }
  assert.throws(() => importStatement({ ...account, currency: 'USD' }, header, 'india'), /currency/);
  assert.throws(() => importStatement(account, generic, 'signed'), /header/);
});
