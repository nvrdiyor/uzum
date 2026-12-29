import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marketColumns, marketSummary, readMarket } from './market-snapshots';

const heading = marketColumns.join(',') + '\n';
test('market history compares the same product and keyword and counts only comparable category changes', () => {
  const report = marketSummary(readMarket(heading + [
    '2025-01-01,1,"Keyboard, RGB",PC,110000,3,keyboard,15',
    '2025-01-01,3,Cable,PC,25000,8,,',
    '2025-01-02,2,Mouse,PC,99000,21,new,2',
    '2025-01-02,1,"Keyboard, RGB",PC,105000,8,keyboard,9',
  ].join('\n')));
  const first = report.products[0]!;
  assert.equal(first.now.product, 'Keyboard, RGB');
  assert.equal(first.priceChange, -5000);
  assert.equal(first.movement, 6);
  assert.deepEqual(report.trends, [{ name: 'PC', sales: 29, change: 5, matched: 1 }]);
});

test('market import rejects duplicates, invalid dates, negative amounts and incomplete ranks', () => {
  const line = '2025-02-01,1,Mouse,PC,10000,0,,';
  assert.equal(readMarket((heading + line).replaceAll(',', '\t'))[0]?.sales, 0);
  for (const input of [line + '\n' + line, line.replace('02-01', '02-30'), line.replace('10000', '-1'), line + '2']) {
    assert.throws(() => readMarket(heading + input));
  }
});
