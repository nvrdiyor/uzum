import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explicitTopic, questionBudget, questionPeriod, questionTopic } from './shop-questions';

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

test('shop context distinguishes a budget from revenue and ad loss, and understands dates', () => {
  assert.equal(explicitTopic('10 mln so‘mga nima olay?'), 'budget');
  assert.equal(explicitTopic('10 mln tushum bo‘ldimi?'), 'sales');
  assert.equal(explicitTopic('Reklamadan zarar qildimmi?'), 'ads');
  assert.equal(explicitTopic('Qaysi partiyam hali o‘zini oqlamadi?'), 'batch');
  assert.equal(questionPeriod('O‘tgan hafta-chi?'), 'lastWeek');
  assert.equal(questionPeriod('Kecha-chi?'), 'yesterday');
  assert.equal(explicitTopic('Сколько ушло на продвижение?'), 'ads');
  assert.equal(explicitTopic('Omborda necha kunlik zaxira bor?'), 'stock');
  assert.equal(questionPeriod('За 7 дней'), 'last7');
});
