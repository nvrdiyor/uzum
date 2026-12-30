import { dayDiff, type BudgetCandidate, type PurchaseCandidate } from '@savdoiq/shared';

// Already limited by the API to urgent, profitable purchases after current and incoming stock.
export function replenishments(candidates: PurchaseCandidate[]) {
  return candidates.filter(r => r.unitCost > 0 && r.maxQty > 0 && r.unitProfit > 0 && r.sold30 > 0)
    .sort((a, b) => Number(b.critical) - Number(a.critical)
      || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity)
      || b.sold30 - a.sold30 || b.unitProfit - a.unitProfit || a.skuId.localeCompare(b.skuId))
    .map(r => ({ ...r, qty: r.maxQty, cost: r.maxQty * r.unitCost }));
}

export function allocateBudget<T extends BudgetCandidate>(budget: number, candidates: T[]) {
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
