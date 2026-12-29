import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adReturn, readTraffic, trafficColumns } from './traffic-import';

test('funnel import only uses a single matching shop and period and never guesses ad revenue', () => {
  const period = { from: '2026-12-01', to: '2026-12-28' };
  const row = '2026-12-01,2026-12-28,09,150,30,10,,';
  const csv = [trafficColumns, row, row.replace(',09,', ',all,')].join('\n');
  const expected = ['150','30','10','',''];
  assert.deepEqual(readTraffic(csv, period, '09'), expected);
  assert.deepEqual(readTraffic(csv.replaceAll(',', '\t'), period, '09'), expected);
  assert.throws(() => readTraffic(csv, period, 'other'));
  assert.throws(() => readTraffic(csv + '\n' + row, period, '09'));
  assert.throws(() => readTraffic(csv.replace(',30,', ',-30,'), period, '09'));
  assert.equal(adReturn('10000', ''), null);
  assert.equal(adReturn('0', '25000'), null);
  assert.equal(adReturn('10000', '0'), 0);
  assert.equal(adReturn('10000', '25000'), 2.5);
});
