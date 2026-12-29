import type { PeriodTotals } from '../routes/analytics.js';
import type { PeriodCosts } from './pnl.js';

type Sales = Pick<PeriodTotals, 'revenue' | 'netProfit' | 'commission' | 'logistics' | 'cogs' | 'otherCost'>;

// Signed contributions. Residual includes taxes and differences between the
// marketplace settlement and the nominal sale price, never a guessed cause.
function parts(s: Sales, c: PeriodCosts) {
  return {
    revenue: s.revenue,
    cogs: -s.cogs,
    commission: -s.commission - c.commission,
    logistics: -s.logistics - c.logistics,
    marketing: -c.marketing,
    storage: -c.storage,
    payoutFee: -c.payoutFee,
    other: -s.otherCost - c.other - c.salary,
    adjustments: s.netProfit - s.revenue + s.commission + s.logistics + s.cogs + s.otherCost - c.tax,
  };
}

export function profitDecline(cur: Sales, costs: PeriodCosts, prev: Sales, prevCosts: PeriodCosts) {
  const decline = Math.round(prev.netProfit - prevCosts.total - cur.netProfit + costs.total);
  if (decline <= 0) return null;
  const a = parts(cur, costs);
  const b = parts(prev, prevCosts);
  const drivers = (Object.keys(a) as (keyof typeof a)[])
    .map(key => ({ key, amount: Math.round(b[key] - a[key]) }))
    .filter(row => row.amount > 0)
    .sort((x, y) => y.amount - x.amount);
  return drivers.length ? { decline, drivers } : null;
}

export const factorNames = {
  revenue: 'Tushum kamayishi', cogs: 'Sotilgan tovarlar tannarxi', commission: 'Komissiya',
  logistics: 'Logistika', marketing: 'Reklama', storage: 'Saqlash', payoutFee: 'Pul yechish',
  other: 'Boshqa xarajatlar', adjustments: 'Soliq va hisob-kitob tafovutlari',
};
