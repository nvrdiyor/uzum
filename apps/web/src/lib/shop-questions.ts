// Mahalliy tasniflash. Har bir savolga eng yaqin namunani so‘z bo‘laklaridan
// topamiz, sonlarni esa doim aniq hisobotdan olamiz. Savol serverga ketmaydi.
const examples = {
  profit: ['foyda', 'qancha foyda qildim', 'sof foydam nega kamaydi', 'nega foyda tushdi', 'marja qancha', 'qancha daromad oldim', 'почему упала прибыль', 'маржа', 'чистая прибыль', 'net profit', 'profit margin', 'why did profit fall'],
  sales: ['sotuv', 'nechta sotildi', 'nechta buyurtma keldi', 'tushum qancha', 'продажи', 'сколько заказов', 'выручка', 'orders', 'revenue', 'sales'],
  ads: ['reklama', 'reklama qancha ketdi', 'reklama xarajati', 'reklama qaysi tovarda zarar', 'сколько потратили на рекламу', 'реклама', 'ad spend', 'advertising'],
  loss: ['zarar', 'qaysi mahsulot zarar keltiryapti', 'zararga sotilgan tovar', 'убыточные товары', 'убытки', 'losses', 'losing products'],
  best: ['eng foydali mahsulot', 'qaysi tovar yaxshi sotilyapti', 'top tovarlar', 'лучшие товары', 'самый прибыльный товар', 'best sellers', 'top products'],
  stock: ['qoldiq', 'nima tugayapti', 'necha kunga yetadi', 'omborda qancha qoldi', 'какие товары заканчиваются', 'остатки', 'stock', 'running out'],
  budget: ['xarid', 'budjet', 'qaysi tovardan nechta olay', 'nima sotib olsam', 'pulim bor nima olsam bo‘ladi', 'что закупить', 'бюджет', 'budget', 'what should I buy'],
  daily: ['bugun', 'bugungi hisobot', 'bugun qancha foyda', 'bugun qancha sotildi', 'kunlik tahlil', 'вчера', 'сегодня', 'today', 'daily report', 'kecha', 'yesterday'],
};
type Topic = keyof typeof examples;
export function clean(text: string) {
  return text.toLowerCase().replace(/['’‘ʻʼ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function vector(text: string) {
  const v = new Set<string>();
  for (const word of clean(text).split(' ')) {
    if (word.length < 2 || /^\d+$/.test(word)) continue;
    const w = '^' + word + '$';
    for (let i = 0; i <= w.length - 3; i++) v.add(w.slice(i, i + 3));
  }
  return v;
}
const samples = (Object.keys(examples) as Topic[]).flatMap(topic => examples[topic].map(text => ({ topic, v: vector(text) })));

export function questionTopic(text: string): Topic | null {
  const q = vector(text);
  if (/\b(?:mln|million|ming|budjet|byudjet|budget)\b|млн|миллион|бюджет/i.test(text) ||
      (/\d/.test(text) && /\b(?:som|pulim|olay|xarid)\b/i.test(clean(text)))) return 'budget';
  let score = 0.42;
  let match: Topic | null = null;
  for (const sample of samples) {
    let n = 0;
    for (const feature of sample.v) if (q.has(feature)) n++;
    const similarity = n / Math.sqrt(q.size * sample.v.size);
    if (n >= 3 && similarity > score) {
      score = similarity;
      match = sample.topic;
    }
  }
  return match;
}

export function questionBudget(text: string): number | null {
  const m = /(\d[\d ]*(?:[.,]\d+)?)\s*(mln|million|млн|миллион|ming|тыс|k)?/i.exec(text);
  if (!m) return null;
  const unit = m[2] ?? '';
  const value = Number(m[1]!.replace(/ /g, '').replace(',', '.')) * (!unit ? 1 : /^(ming|тыс|k)$/i.test(unit) ? 1000 : 1e6);
  return value > 0 && value < 1e13 ? Math.floor(value) : null;
}
