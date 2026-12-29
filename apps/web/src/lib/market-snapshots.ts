import { toBusinessDate } from '@savdoiq/shared';

export const marketColumns = ['date', 'id', 'product', 'category', 'price', 'sales', 'keyword', 'position'];
export const marketLimit = 2_000_000;

type Snapshot = {
  date: string; id: string; product: string; category: string;
  price: number; sales: number | null; keyword: string; position: number | null;
};

// Bir kuzatuv bir qatorda. Qo‘shtirnoqdagi ajratgichlar va "" ni ham qabul qilamiz.
function cells(line: string, separator: string) {
  const result: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === separator) {
      result.push(value.trim());
      value = '';
    } else value += c;
  }
  if (quoted) throw new Error();
  result.push(value.trim());
  return result;
}

export function readMarket(text: string) {
  // Oxirgi bo‘sh TSV ustunlari tab bilan tugaydi. trim() ularni yo‘qotadi.
  const lines = text.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r?\n/);
  const head = lines.shift() ?? '';
  const delimiter = head.includes('\t') ? '\t' : head.includes(';') ? ';' : ',';
  if (text.length > marketLimit || !lines.length || lines.length > 15000 ||
      cells(head, delimiter).join(',').toLowerCase() !== marketColumns.join(',')) throw new Error('1');
  const today = toBusinessDate(new Date());
  const keys = new Set<string>();
  return lines.map((line, i): Snapshot => {
    try {
      const values = cells(line, delimiter);
      const [date, id, product, category, price, sales, keyword, position] = values;
      const integer = (n: string) => {
        if (!/^\d{1,12}$/.test(n)) throw new Error();
        return Number(n);
      };
      if (values.length !== marketColumns.length || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(date).toISOString().slice(0, 10) !== date || date > today ||
        !id || !product || !category || !price || !integer(price) ||
        Boolean(keyword) !== Boolean(position) || values.some(v => v.length > 250) ||
        (position && !integer(position))) throw new Error();
      const key = JSON.stringify([date, id]);
      // Takroriy satrlar kategoriya sotuvini ikki marta sanab qo‘ymasligi kerak.
      if (keys.has(key)) throw new Error();
      keys.add(key);
      return { date, id, product, category, price: integer(price),
        sales: sales ? integer(sales) : null, keyword: keyword ?? '', position: position ? integer(position) : null };
    } catch { throw new Error(String(i + 2)); }
  });
}

export function marketSummary(input: Snapshot[]) {
  const byId = new Map<string, Snapshot[]>();
  for (const row of input) {
    const group = byId.get(row.id) ?? [];
    group.push(row);
    byId.set(row.id, group);
  }
  const latest = input.reduce((last, row) => row.date > last ? row.date : last, '');
  const before = input.reduce((last, row) => row.date < latest && row.date > last ? row.date : last, '');
  const categories = new Map<string, { sales: number; change: number; matched: number }>();
  const products = [...byId.values()].map(history => {
    history.sort((a, b) => b.date.localeCompare(a.date));
    const now = history[0]!;
    const prev = history[1];
    const movement = now.position && prev?.position && now.keyword === prev.keyword ? prev.position - now.position : null;
    const growth = now.sales !== null && prev && prev.sales !== null ? now.sales - prev.sales : null;
    if (now.date === latest && now.sales !== null) {
      const category = categories.get(now.category) ?? { sales: 0, change: 0, matched: 0 };
      category.sales += now.sales;
      if (prev?.date === before && prev.category === now.category && growth !== null) {
        category.change += growth;
        category.matched++;
      }
      categories.set(now.category, category);
    }
    return { now, history, movement, growth, priceChange: prev ? now.price - prev.price : null };
  }).sort((a, b) => (b.growth ?? -Infinity) - (a.growth ?? -Infinity) || a.now.product.localeCompare(b.now.product));
  const trends = [...categories].map(([name, stats]) => ({ name, ...stats })).sort((a,b) => b.change - a.change || b.sales - a.sales);
  return { products, trends, latest, before };
}
