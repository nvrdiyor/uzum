import { dayDiff, type BudgetCandidate } from '@savdoiq/shared';

export function allocateBudget(budget: number, candidates: BudgetCandidate[]) {
  const sorted = candidates.filter(r => r.unitCost > 0 && r.maxQty > 0 && r.unitProfit > 0)
    .sort((a, b) => Number(b.critical) - Number(a.critical)
      || b.unitProfit / b.unitCost - a.unitProfit / a.unitCost
      || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.skuId.localeCompare(b.skuId));
  let left = Math.max(0, Math.floor(budget));
  let profit = 0;
  const rows = sorted.flatMap(item => {
    const qty = Math.min(item.maxQty, Math.floor(left / item.unitCost));
    if (!qty) return [];
    const cost = qty * item.unitCost;
    left -= cost;
    profit += qty * item.unitProfit;
    return [{ ...item, qty, cost }];
  });
  return { rows, left, profit, spent: budget - left };
}

export function cashForecast(today: string, opening: number, payouts: { date: string; net: number }[],
  debts: { date: string; amount: number }[], plans: { date: string; amount: number }[]) {
  const days = new Map<string, { date: string; incoming: number; debts: number; planned: number }>();
  function add(date: string, field: 'incoming' | 'debts' | 'planned', n: number) {
    if (date < today || dayDiff(today, date) >= 30 || n <= 0) return;
    const day = days.get(date) ?? { date, incoming: 0, debts: 0, planned: 0 };
    day[field] += n;
    days.set(date, day);
  }
  for (const p of payouts) add(p.date, 'incoming', p.net);
  for (const p of debts) add(p.date < today ? today : p.date, 'debts', p.amount);
  for (const p of plans) add(p.date, 'planned', p.amount);
  let balance = opening;
  const rows = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(d => {
    balance += d.incoming - d.debts - d.planned;
    return { ...d, balance };
  });
  return { rows, balance, shortage: rows.find(r => r.balance < 0), low: Math.min(opening, ...rows.map(r => r.balance)) };
}
