import type { Period } from '@savdoiq/shared';

export const trafficColumns = 'from,to,shop,impressions,opens,cart,ad_spend,ad_revenue';
export function readTraffic(text: string, period: Period, shop: string) {
  const lines = text.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r?\n/);
  const header = lines[0] ?? '';
  const delimiter = header.includes('\t') ? '\t' : header.includes(';') ? ';' : ',';
  const split = (s: string) => s.split(delimiter).map(value => value.trim().replace(/^"([^"]*)"$/, '$1'));
  if (text.length > 250000 || split(header).join(',').toLowerCase() !== trafficColumns) throw Error('file');
  const selected = lines.slice(1).map(split).filter(([from, to, id]) =>
    from === period.from && to === period.to && id === shop);
  if (selected.length !== 1) throw Error('scope');
  const values = selected[0]!.slice(3);
  if (values.length !== 5 || values.some((v, i) => !(i > 2 && v === '') && !/^\d{1,12}$/.test(v))) throw Error('values');
  return values;
}

export function adReturn(spend: string, revenue: string) {
  if (!/^\d{1,12}$/.test(revenue) || !/^\d{1,12}$/.test(spend) || !Number(spend)) return null;
  return Number(revenue) / Number(spend);
}
