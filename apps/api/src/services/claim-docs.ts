import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { ClaimRequisites } from '@savdoiq/shared';

export interface ClaimLine {
  name: string;
  sku: string;
  barcode: string;
  reason: 'loss' | 'damage';
  unitPrice: number;
  qty: number;
}

export interface ClaimPackageInput {
  number: number;
  date: string;
  requisites: ClaimRequisites;
  lines: ClaimLine[];
}

const reason = { loss: 'утеря', damage: 'повреждение' };
const escapeXml = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const lineTotal = (line: ClaimLine) => Math.round(line.unitPrice) * line.qty;

export function mergeClaimLines(lines: ClaimLine[]): ClaimLine[] {
  const merged = new Map<string, ClaimLine>();
  for (const line of lines) {
    if (line.qty <= 0) continue;
    const unitPrice = Math.round(line.unitPrice);
    const key = JSON.stringify([line.sku, line.barcode, line.name, line.reason, unitPrice]);
    const row = merged.get(key);
    if (row) row.qty += line.qty;
    else merged.set(key, { ...line, unitPrice });
  }
  return [...merged.values()].sort((a, b) => a.sku.localeCompare(b.sku, 'ru', { numeric: true }) ||
    a.barcode.localeCompare(b.barcode));
}

export const packageName = (date: string, number: number) =>
  'poteryanie_tovari_' + date.slice(2).replace(/-/g, '') + '-' + String(number).padStart(3, '0') + '.zip';

// tsup bundles the service into dist/index.js. The unbundled source sits one directory deeper.
async function template(name: string) {
  const root = new URL(import.meta.url.endsWith('/dist/index.js') ? '../templates/claims/' : '../../templates/claims/', import.meta.url);
  return JSZip.loadAsync(await readFile(new URL(name, root)));
}

function totals(lines: ClaimLine[]) {
  return { qtySum: lines.reduce((n, l) => n + l.qty, 0), total: lines.reduce((n, l) => n + lineTotal(l), 0) };
}

function fill(xml: string, values: Record<string, string | number>) {
  // Never interpret the seller's text as markup, another placeholder or a replacement pattern.
  return xml.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw Error('Missing claim field ' + key);
    return escapeXml(String(values[key]).trim() || '______');
  });
}

async function word(input: ClaimPackageInput, claim: boolean) {
  const doc = await template(claim ? 'claim.docx' : 'agreement.docx');
  const part = 'word/document.xml';
  const xml = await doc.file(part)!.async('string');
  const values = { ...input.requisites, ...totals(input.lines), date: input.date.split('-').reverse().join('.') };
  if (!claim) {
    doc.file(part, fill(xml, values));
  } else {
    const row = xml.match(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g)?.find(tr => tr.includes('{{subtotal}}'));
    if (!row) throw Error('Missing claim table');
    const [before, after] = xml.split(row);
    const body = input.lines.map(l => fill(row, {
      name: l.name, barcode: l.barcode, reason: reason[l.reason], price: l.unitPrice, qty: l.qty, subtotal: lineTotal(l),
    })).join('');
    doc.file(part, fill(before, values) + body + fill(after, values));
  }
  return doc.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export const buildClaimDocx = (input: ClaimPackageInput) => word(input, true);
export const buildAgreementDocx = (input: ClaimPackageInput) => word(input, false);

export async function buildLostGoodsXlsx(input: ClaimPackageInput) {
  const book = await template('losses.xlsx');
  const part = 'xl/worksheets/sheet1.xml';
  const xml = await book.file(part)!.async('string');
  const { qtySum, total } = totals(input.lines);
  const last = input.lines.length + 2;
  const rows = input.lines.map(l => [l.name, l.sku, l.barcode, reason[l.reason], l.unitPrice, l.qty, lineTotal(l)]);
  rows.push(['Итого', '', '', '', '', qtySum, total]);
  const content = rows.map((cells, i) => {
    const n = i + 2;
    const values = cells.map((value, j) => {
      const ref = String.fromCharCode(65 + j) + n;
      // Identifiers, leading zeros and formula-looking product names must stay literal.
      const formula = n === last ? 'SUM(' + (j === 5 ? 'F' : 'G') + '2:' + (j === 5 ? 'F' : 'G') + (last - 1) + ')'
        : j === 6 ? 'E' + n + '*F' + n : '';
      return typeof value === 'string'
        ? '<c r="' + ref + '" t="inlineStr"><is><t>' + escapeXml(value) + '</t></is></c>'
        : '<c r="' + ref + '">' + (formula ? '<f>' + formula + '</f>' : '') + '<v>' + value + '</v></c>';
    }).join('');
    return '<row r="' + n + '">' + values + '</row>';
  }).join('');
  book.file(part, xml.replace('A1:G3', 'A1:G' + last)
    .replace(/<row r="2"[\s\S]*?<\/sheetData>/, () => content + '</sheetData>'));
  return book.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function buildClaimPackage(input: ClaimPackageInput) {
  if (!input.lines.length) throw Error('Empty claim');
  const [claim, agreement, xlsx] = await Promise.all([
    buildClaimDocx(input), buildAgreementDocx(input), buildLostGoodsXlsx(input),
  ]);
  return new JSZip().file('Претензия.docx', claim).file('Доп_соглашение.docx', agreement)
    .file('Потери.xlsx', xlsx).generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
