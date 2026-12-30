import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markNewsSeen, newsSeen, NEWS_RELEASE_ID } from './release';

test('Yangiliklar har bir foydalanuvchiga yangi relizda yana bir marta chiqadi', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });

  const saved = new Map([['sq-news-seen:owner', '2026-12-29']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });

  assert.equal(newsSeen('owner'), false);
  markNewsSeen('owner');
  assert.equal(saved.get('sq-news-seen:owner'), NEWS_RELEASE_ID);
  assert.equal(newsSeen('owner'), true);
  assert.equal(newsSeen('member'), false);
  markNewsSeen('member');
  assert.equal(newsSeen('member'), true);
  assert.equal(newsSeen('owner'), true);
});
