import assert from 'node:assert/strict';
import { computeBalances, computeShares, simplifyDebts, validateSplit } from './split';
import { formatMoney, parseMoney } from './money';
import type { Expense } from './types';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

test('equal split distributes leftover paise', () => {
  const s = computeShares(1000, { mode: 'equal', values: { a: 1, b: 1, c: 1 } });
  assert.equal(sum(s), 1000);
  assert.deepEqual(Object.values(s).sort(), [333, 333, 334]);
});

test('equal split skips excluded members', () => {
  const s = computeShares(900, { mode: 'equal', values: { a: 1, b: 0, c: 1 } });
  assert.deepEqual(s, { a: 450, c: 450 });
});

test('shares split by weight', () => {
  const s = computeShares(3000, { mode: 'shares', values: { a: 2, b: 1 } });
  assert.deepEqual(s, { a: 2000, b: 1000 });
});

test('percent split always totals the amount', () => {
  const s = computeShares(9999, { mode: 'percent', values: { a: 33.33, b: 33.33, c: 33.34 } });
  assert.equal(sum(s), 9999);
});

test('validation catches bad exact and percent splits', () => {
  assert.equal(validateSplit(1000, { mode: 'equal', values: { a: 0 } })?.kind, 'none-selected');
  assert.equal(validateSplit(1000, { mode: 'exact', values: { a: 400, b: 500 } })?.kind, 'exact-mismatch');
  assert.equal(validateSplit(1000, { mode: 'percent', values: { a: 50, b: 40 } })?.kind, 'percent-mismatch');
  assert.equal(validateSplit(1000, { mode: 'exact', values: { a: 400, b: 600 } }), null);
});

test('balances and simplified debts', () => {
  const base = { groupId: 'g', category: 'food', date: '2026-11-01', createdAt: '' };
  const expenses: Expense[] = [
    { ...base, id: '1', title: 'Hotel', amount: 9000, paidBy: 'a', split: { mode: 'equal', values: { a: 1, b: 1, c: 1 } } },
    { ...base, id: '2', title: 'Cab', amount: 3000, paidBy: 'b', split: { mode: 'equal', values: { a: 1, b: 1, c: 1 } } },
  ];
  const bal = computeBalances(['a', 'b', 'c'], expenses, [
    { id: 'p', groupId: 'g', from: 'c', to: 'a', amount: 1000, date: '', createdAt: '' },
  ]);
  assert.deepEqual(bal, { a: 4000, b: -1000, c: -3000 });
  assert.equal(sum(bal), 0);
  const t = simplifyDebts(bal);
  assert.deepEqual(t, [
    { from: 'c', to: 'a', amount: 3000 },
    { from: 'b', to: 'a', amount: 1000 },
  ]);
});

test('money formatting and parsing', () => {
  assert.equal(formatMoney(12345678, 'INR'), '₹1,23,456.78');
  assert.equal(formatMoney(12345678, 'USD'), '$123,456.78');
  assert.equal(formatMoney(-500, 'EUR'), '-€5.00');
  assert.equal(parseMoney('1,250.5'), 125050);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseMoney('12.345'), null);
});

console.log(`\n${passed} tests passed`);
