import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaultReviewYear,
  isRecordDay,
  isYearReviewSeason,
  liveDeltaPct,
  mondayIndex,
  summarizeYearDays,
  type YearReviewDayInput,
} from '@savdoiq/shared';

/** `from` dan boshlab `n` kun, har kuni `orders(i)` buyurtma */
function series(from: string, n: number, orders: (i: number) => number, revenue = 1000): YearReviewDayInput[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const o = orders(i);
    return { date, orders: o, revenue: o * revenue };
  });
}

test('mondayIndex: dushanba 0, yakshanba 6', () => {
  assert.equal(mondayIndex('2026-12-14'), 0); // dushanba
  assert.equal(mondayIndex('2026-12-19'), 5); // shanba
  assert.equal(mondayIndex('2026-12-20'), 6); // yakshanba
});

test('summarizeYearDays: oylar, eng yaxshi kun va oy, hafta kunlari', () => {
  const days: YearReviewDayInput[] = [
    { date: '2026-03-02', orders: 3, revenue: 300 },
    { date: '2026-03-03', orders: 5, revenue: 400 },
    { date: '2026-07-10', orders: 5, revenue: 900 }, // teng buyurtma — tushum ko'pi yutadi
    { date: '2026-07-11', orders: 0, revenue: 0 },
    { date: '2025-12-31', orders: 9, revenue: 9000 }, // boshqa yil — oylarga kirmaydi
  ];
  const s = summarizeYearDays(days, 2026);

  assert.equal(s.months.length, 12);
  assert.deepEqual(s.months[2], { month: '2026-03', orders: 8, revenue: 700 });
  assert.deepEqual(s.months[6], { month: '2026-07', orders: 5, revenue: 900 });
  assert.equal(s.months[0]?.orders, 0);

  // Oy tushum bo'yicha: iyul (900) mart (700) dan oldin
  assert.equal(s.bestMonth?.month, '2026-07');
  // Kun buyurtma bo'yicha, tengida tushum: boshqa yildagi 9 ta ham kun sifatida hisobga kiradi
  assert.deepEqual(s.bestDay, { date: '2025-12-31', orders: 9, revenue: 9000 });

  // 2026-03-02 dushanba, 03-03 seshanba, 07-10 juma, 2025-12-31 chorshanba
  assert.deepEqual(s.weekdays, [3, 5, 9, 0, 5, 0, 0]);
  assert.equal(s.activeDays, 4);
  assert.equal(s.dataFrom, '2025-12-31');
});

test('summarizeYearDays: eng yaxshi kun — tengida tushum ko‘pi', () => {
  const s = summarizeYearDays(
    [
      { date: '2026-05-01', orders: 4, revenue: 100 },
      { date: '2026-05-02', orders: 4, revenue: 500 },
    ],
    2026,
  );
  assert.equal(s.bestDay?.date, '2026-05-02');
});

test('summarizeYearDays: ketma-ket sotuv — bo‘sh kun zanjirni uzadi', () => {
  // 1–3 may sotuv, 4-may 0, 5–9 may sotuv (5 kun), 11-may yana
  const days = [
    ...series('2026-05-01', 3, () => 1),
    { date: '2026-05-04', orders: 0, revenue: 0 },
    ...series('2026-05-05', 5, () => 2),
    { date: '2026-05-11', orders: 1, revenue: 10 },
  ];
  const s = summarizeYearDays(days, 2026);
  assert.deepEqual(s.longestStreak, { days: 5, from: '2026-05-05', to: '2026-05-09' });
  assert.equal(s.activeDays, 9);
});

test('summarizeYearDays: o‘sish faqat 60+ kunlik ma’lumotda', () => {
  // 59 kun — solishtirilmaydi
  assert.equal(summarizeYearDays(series('2026-01-01', 59, () => 1), 2026).growth, null);

  // 90 kun: birinchi 30 kun kuniga 2, oxirgi 30 kun kuniga 3 → +50%
  const s = summarizeYearDays(
    series('2026-01-01', 90, (i) => (i < 30 ? 2 : i >= 60 ? 3 : 1)),
    2026,
  );
  assert.deepEqual(s.growth, { firstAvg: 2, lastAvg: 3, pct: 50 });
});

test('summarizeYearDays: sotuv yo‘q — hammasi bo‘sh', () => {
  const s = summarizeYearDays(series('2026-02-01', 10, () => 0), 2026);
  assert.equal(s.bestDay, null);
  assert.equal(s.bestMonth, null);
  assert.equal(s.longestStreak, null);
  assert.equal(s.growth, null);
  assert.equal(s.dataFrom, null);
  assert.equal(s.activeDays, 0);
});

test('defaultReviewYear va isYearReviewSeason: yanvarda o‘tgan yil', () => {
  assert.equal(defaultReviewYear('2026-12-20'), 2026);
  assert.equal(defaultReviewYear('2027-01-15'), 2026);
  assert.equal(defaultReviewYear('2027-02-01'), 2027);
  assert.equal(isYearReviewSeason('2026-12-01'), true);
  assert.equal(isYearReviewSeason('2027-01-31'), true);
  assert.equal(isYearReviewSeason('2027-02-01'), false);
  assert.equal(isYearReviewSeason('2026-11-30'), false);
});

test('jonli sotuv: rekord kun va kechaga nisbatan foiz', () => {
  assert.equal(isRecordDay(0, null), false);
  assert.equal(isRecordDay(3, null), true); // tarixda sotuv yo'q — birinchi sotuvlar
  assert.equal(isRecordDay(51, { date: '2026-12-12', orders: 51 }), true); // rekordni takrorlash ham
  assert.equal(isRecordDay(50, { date: '2026-12-12', orders: 51 }), false);

  assert.equal(liveDeltaPct(8, 19), -58);
  assert.equal(liveDeltaPct(12, 8), 50);
  assert.equal(liveDeltaPct(5, 0), null);
});
