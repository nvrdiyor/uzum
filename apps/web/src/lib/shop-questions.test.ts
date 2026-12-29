import assert from 'node:assert/strict';
import { test } from 'node:test';
import { questionBudget, questionTopic } from './shop-questions';

test('local assistant recognizes supported questions and rejects weak matches', () => {
  const cases = [
    ['salom', null], ['???', null], ['Nega foyda kamaydi?', 'profit'], ['Reklama xarajati', 'ads'],
    ['Qaysi mahsulot zarar keltiryapti?', 'loss'], ['Eng foydali mahsulot', 'best'],
    ['Bugungi hisobot', 'daily'], ['qoldiq', 'stock'], ['10 mln budjet', 'budget'],
    ['Бюджет 10 млн', 'budget'], ['Net profit', 'profit'], ['Mouse', null],
  ] as const;
  for (const [text, expected] of cases) assert.equal(questionTopic(text), expected, text);
});

test('budgets handle decimals, thousands and grouped numbers', () => {
  assert.equal(questionBudget('2,5 million'), 2500000);
  assert.equal(questionBudget('10 000 000 so‘m'), 10000000);
  assert.equal(questionBudget('750 ming'), 750000);
  assert.equal(questionBudget('budjet'), null);
});
