// Mahalliy tasniflash. Har bir savolga eng yaqin namunani so‘z bo‘laklaridan
// topamiz, sonlarni esa doim aniq hisobotdan olamiz. Sinov rejimida noaniq savollar mahalliy Qwen modeliga ham beriladi.
const examples = {
  cash: ['pul oqimi', '30 kunlik pul oqimi', 'pul yetadimi', 'денежный поток', 'cash flow'],
  batch: ['partiya', 'partiyam ozini oqladimi', 'qaysi partiyam hali ozini oqlamadi', 'партия', 'окупилась ли партия', 'batch payback'],
  profit: ['foyda', 'qancha foyda qildim', 'sof foydam nega kamaydi', 'nega foyda tushdi', 'marja qancha', 'qancha daromad oldim', 'почему упала прибыль', 'маржа', 'чистая прибыль', 'net profit', 'profit margin', 'why did profit fall'],
  sales: ['sotuv', 'nechta sotildi', 'nechta buyurtma keldi', 'tushum qancha', 'продажи', 'сколько заказов', 'выручка', 'orders', 'revenue', 'sales'],
  ads: ['reklama', 'reklama qancha ketdi', 'reklama xarajati', 'reklama qaysi tovarda zarar', 'сколько потратили на рекламу', 'реклама', 'ad spend', 'advertising'],
  loss: ['zarar', 'qaysi mahsulot zarar keltiryapti', 'zararga sotilgan tovar', 'убыточные товары', 'убытки', 'losses', 'losing products'],
  best: ['eng foydali mahsulot', 'qaysi tovar yaxshi sotilyapti', 'top tovarlar', 'лучшие товары', 'самый прибыльный товар', 'best sellers', 'top products'],
  stock: ['qoldiq', 'nima tugayapti', 'necha kunga yetadi', 'omborda qancha qoldi', 'какие товары заканчиваются', 'остатки', 'stock', 'running out'],
  budget: ['xarid', 'budjet', 'qaysi tovardan nechta olay', 'nima sotib olsam', 'pulim bor nima olsam bo‘ladi', 'что закупить', 'бюджет', 'budget', 'what should I buy'],
  daily: ['bugun', 'bugungi hisobot', 'bugun qancha foyda', 'bugun qancha sotildi', 'kunlik tahlil', 'вчера', 'сегодня', 'today', 'daily report', 'kecha', 'yesterday'],
};
export type Topic = keyof typeof examples;
export function clean(text: string) {
  return text.toLowerCase().replace(/['’‘ʻʼ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export function chatGreeting(text: string) {
  return /^(salom|assalomu alaykum|assalom|nima qila olasan|yordam|hello|hi|help|what can you do|привет|здравствуйте|что ты умеешь|помощь)$/.test(clean(text));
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

// Only explicit keywords override the model. Amounts are always parsed from the original question.
export function explicitTopic(text: string): Topic | null {
  const s = clean(text);
  if (/pul oqimi|pul yetadimi|pul yetishmasligi|kassa uzilishi|денежн.*поток|кассов.*разрыв|cash ?flow|cash shortage/.test(s)) return 'cash';
  if (/partiya|partia|парти[яиюй]|batch/.test(s)) return 'batch';
  if (/reklam|targibot|реклам|продвижен|\bads?\b|advertis/.test(s)) return 'ads';
  if (/budjet|byudjet|бюджет|budget|zakup|закуп|пополнить ассортимент|xarid qilsam|sotib olay/.test(s) ||
      (/\d/.test(s) && /pulim|olay|sotib ol|xarid|tovar ol|что купить|потратить|what to buy/.test(s))) return 'budget';
  if (/zarar|minusga|убыт|убыточ|losing product|losses/.test(s)) return 'loss';
  if (/qoldi[qg]|tugay|tugab|necha kunga yetadi|zaxira|остат|закончат|stock|run out of goods/.test(s)) return 'stock';
  if (/eng (kop )?foyda(li| bergan)|eng kop pul keltir|самые прибыльные|best sell|most profitable/.test(s)) return 'best';
  if (/foyda|marja|прибыл|марж|profit|margin/.test(s)) return 'profit';
  if (/tushum|buyurtma|sotuv|sotildi|sotdim|продаж|заказ|выручк|оборот|revenue|orders|turnover|\bsales\b/.test(s)) return 'sales';
  if (/bugungi hisobot|kunlik hisobot|сводка|daily report/.test(s)) return 'daily';
  return null;
}

const periods = [
  ['yesterday', /kecha|вчера|yesterday/],
  ['today', /bugun|сегодня|today/],
  ['lastWeek', /otgan hafta|прошлую неделю|last week/],
  ['thisWeek', /shu hafta|эту неделю|this week/],
  ['lastMonth', /otgan oy|прошлый месяц|last month/],
  ['thisMonth', /shu oy|этот месяц|this month/],
  ['last7', /\b7 (?:kun|дн|day)|за неделю/],
  ['last30', /\b30 (?:kun|дн|day)/],
] as const;

export function questionPeriod(text: string) {
  const s = clean(text);
  return periods.find(([, pattern]) => pattern.test(s))?.[0] ?? null;
}

// Ask the seller to choose a range instead of silently using another reporting period.
export function needsPeriodChoice(text: string): boolean {
  const s = clean(text).replace(/^may (i|we) /, '');
  return periods.filter(([, pattern]) => pattern.test(s)).length > 1
    || /\b(?!7 |30 )\d+ (?:kun|дн|days?)/.test(s)
    || /avvalgi kun|oldingi kun|kechadan oldin|позавчера|day before yesterday|ertaga|tomorrow|завтра/.test(s)
    || /\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})\b/.test(text)
    || /(?:^| )(?:yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|sentyabr|oktabr|oktyabr|noyabr|dekabr)(?:da|dan|gacha|dagi|ning)?(?: |$)/.test(s)
    || /январ|феврал|март[ае]|апрел|ма[яе] |июн|июл|август|сентябр|октябр|ноябр|декабр/.test(s)
    || /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b/.test(s);
}

export function productReference(text: string) {
  return /(?:^| )(?:sku|id|артикул)(?: |$)/.test(clean(text));
}

type ReportProduct = { title: string; uzumProductId?: string | null; variants: { sku: string }[] };

// Only compare rows from the current authorized report. Do not select a fuzzy match silently.
export function matchedProducts<T extends ReportProduct>(text: string, rows: T[]): T[] {
  const s = clean(text);
  const id = /(?:^| )id (\d+)(?: |$)/.exec(s)?.[1];
  if (id) return rows.filter(row => row.uzumProductId === id);
  const needle = ' ' + s + ' ';
  const token = (raw: string) => {
    const value = clean(raw);
    return value.length >= 3 && needle.includes(' ' + value + ' ');
  };
  const sku = rows.filter(row => row.variants.some(v => token(v.sku)));
  if (sku.length || productReference(s)) return sku;
  const exact = rows.filter(row => token(row.title));
  if (exact.length) return exact;
  // Require at least two consecutive words from the title for a partial name.
  return rows.filter(row => {
    const words = clean(row.title).split(' ');
    return words.some((word, i) => i > 0 && word.length >= 3 && words[i - 1]!.length >= 3
      && needle.includes(' ' + words[i - 1] + ' ' + word + ' '));
  });
}
