import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayMonth, monthName, monthYear, relativeTime, tashkentDate, timeHM, weekdayName } from './humanDate';

test('dayMonth: uch tilda kun va oy', () => {
  assert.equal(dayMonth('2026-12-12', 'uz'), '12-dekabr');
  assert.equal(dayMonth('2026-12-12', 'ru'), '12 декабря');
  assert.equal(dayMonth('2026-12-12', 'en'), 'December 12');
  assert.equal(dayMonth('2026-03-01', 'uz'), '1-mart');
});

test('monthName va monthYear: bosh harf bilan', () => {
  assert.equal(monthName(9, 'uz'), 'Oktabr');
  assert.equal(monthName(9, 'ru'), 'Октябрь');
  assert.equal(monthYear('2026-10', 'en'), 'October 2026');
});

test('weekdayName: dushanbadan', () => {
  assert.equal(weekdayName(0, 'uz'), 'Dushanba');
  assert.equal(weekdayName(5, 'uz', true), 'Sh');
  assert.equal(weekdayName(6, 'en'), 'Sunday');
});

test('timeHM va tashkentDate: Toshkent vaqti (UTC+5)', () => {
  assert.equal(timeHM('2026-12-20T09:02:00.000Z'), '14:02');
  // UTC bo'yicha kechqurun — Toshkentda ertasi kun
  assert.equal(timeHM('2026-12-19T19:30:00.000Z'), '00:30');
  assert.equal(tashkentDate('2026-12-19T19:30:00.000Z'), '2026-12-20');
  assert.equal(timeHM('not-a-date'), '—');
});

test('relativeTime: hozirgina, daqiqa, bugun, kecha, eski', () => {
  const now = new Date('2026-12-20T09:00:00.000Z'); // Toshkentda 14:00
  assert.equal(relativeTime('2026-12-20T08:59:40.000Z', now, 'uz'), 'hozirgina');
  assert.equal(relativeTime('2026-12-20T08:28:00.000Z', now, 'uz'), '32 daqiqa oldin');
  assert.equal(relativeTime('2026-12-20T08:28:00.000Z', now, 'ru'), '32 мин назад');
  assert.equal(relativeTime('2026-12-20T02:15:00.000Z', now, 'uz'), '07:15');
  assert.equal(relativeTime('2026-12-19T13:40:00.000Z', now, 'uz'), 'kecha, 18:40');
  assert.equal(relativeTime('2026-12-12T13:40:00.000Z', now, 'uz'), '12-dekabr, 18:40');
  assert.equal(relativeTime('2026-12-12T13:40:00.000Z', now, 'en'), 'December 12, 18:40');
});
