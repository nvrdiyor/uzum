import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewAllowsPage } from '@savdoiq/shared';
import { asksForLeaders, purchaseFollowUp, purchaseMoney, chatGreeting, explicitTopic, matchedProducts, needsPeriodChoice, productReference, questionBudget, questionPeriod, questionTopic } from './shop-questions';

test('local assistant recognizes supported questions and rejects weak matches', () => {
  const cases = [
    ['Pul oqimi', 'cash'], ['salom', null], ['???', null], ['Nega foyda kamaydi?', 'profit'], ['Reklama xarajati', 'ads'],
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
  assert.equal(explicitTopic('30 kunlik pul oqimi'), 'cash');
  assert.equal(explicitTopic('Будет кассовый разрыв?'), 'cash');
  assert.equal(explicitTopic('Cash flow forecast'), 'cash');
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

test('assistant page follows financial views and understands help in all three languages', () => {
  for (const view of [null, 'accountant'] as const) assert.equal(viewAllowsPage(view, '/ai'), true);
  for (const view of ['warehouse', 'marketer'] as const) assert.equal(viewAllowsPage(view, '/ai'), false);
  for (const question of ['Assalomu alaykum!', 'Nima qila olasan?', 'Что ты умеешь?', 'Hello!']) {
    assert.ok(chatGreeting(question));
  }
  assert.equal(chatGreeting('Salom, kecha qancha sotdim?'), false);
});

test('report keywords override local model mistakes and dates are not silently substituted', () => {
  assert.equal(explicitTopic('How much was spent on ads?'), 'ads');
  assert.equal(explicitTopic('Pul oqimi qanday bo‘ladi?'), 'cash');
  assert.equal(explicitTopic('Что по обороту магазина?'), 'sales');
  assert.equal(explicitTopic('Бюджет рекламы 2 млн'), 'ads');
  assert.equal(explicitTopic('Bugun qancha sotuv bo‘ldi?'), 'sales');
  assert.equal(explicitTopic('headsets'), null);
  for (const q of ['17 kunlik savdo', 'Kecha va bugun', '25-dekabr foydasi', 'Продажи позавчера', 'Profit on 2026-12-25']) {
    assert.ok(needsPeriodChoice(q), q);
  }
  for (const q of ['30 kunlik pul oqimi', 'Kecha-chi?', 'O‘tgan hafta', 'May I see sales?', '10 mln budjet']) {
    assert.equal(needsPeriodChoice(q), false, q);
  }
  assert.equal(questionPeriod('17 kun'), null);
});

test('product questions prefer an exact SKU, handle duplicated IDs and keep ambiguous names unselected', () => {
  const rows = [
    { title: 'Simsiz o‘yin sichqonchasi qora', uzumProductId: '250', variants: [{ sku: 'MS-WL-001' }] },
    { title: 'Simsiz o‘yin sichqonchasi oq', uzumProductId: '250', variants: [{ sku: 'MS-WL-002' }] },
  ];
  assert.equal(matchedProducts('O‘yin sichqonchasi foydasi', rows).length, 2);
  assert.equal(matchedProducts('ID 250 savdosi', rows).length, 2);
  assert.deepEqual(matchedProducts('SKU MS-WL-002 foydasi', rows), [rows[1]]);
  assert.deepEqual(matchedProducts('Kecha sichqonchasi qora', rows), [rows[0]]);
  assert.deepEqual(matchedProducts('SKU ZZ-404', rows), []);
  assert.ok(productReference('SKU ZZ-404'));
});

test('sales leaders, profitability and restock quantities are separate reports', () => {
  const combined = 'qaysi tovarim yaxshi sotilyapti qaysi tovardan olay yana';
  assert.equal(explicitTopic(combined), 'restock');
  assert.equal(asksForLeaders(combined), true);
  assert.equal(explicitTopic('maslahat ber qaysini qancha olay'), 'restock');
  assert.equal(explicitTopic('Eng ko‘p sotilgan mahsulotlar'), 'popular');
  assert.equal(explicitTopic('Eng foydali mahsulot'), 'best');
  assert.equal(explicitTopic('Qaysi tovar menga eng ko‘p pul olib keldi?'), 'best');
  assert.equal(explicitTopic('Какой товар принёс больше всего денег?'), 'best');
  assert.equal(explicitTopic('Qaysi tovardan olib kelsam yaxshi?'), 'restock');
  assert.equal(explicitTopic('Что докупить?'), 'restock');
  assert.equal(explicitTopic('What should I restock?'), 'restock');
  assert.equal(purchaseFollowUp('nechta?', 'popular'), 'restock');
  assert.equal(purchaseFollowUp('5 mln', 'restock'), 'budget');
  assert.equal(purchaseMoney('SKU M-123456 dan qancha olay?'), false);
  assert.equal(questionBudget('SKU M-123456 uchun 2,5 mln'), 2500000);
  assert.equal(explicitTopic('3 mln ga nimalarni zakaz qilay'), 'budget');
  assert.equal(explicitTopic('Qaysi tovarim omborda oz qoldi?'), 'stock');
  assert.equal(explicitTopic('Qo‘limda xarajatlardan keyin necha pul qoladi?'), 'profit');
});
