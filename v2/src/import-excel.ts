import { read, utils, type CellObject, type WorkBook, type WorkSheet } from 'xlsx';
import { parseImportLot } from './import-lot';

const groups = [[70, 7], [57, 6], [50, 5], [33, 4], [26, 3], [22, 2], [9, 1], [3, 0]] as const;
const references = /^'([^']+)'!\$?([A-Z]+)\$?(\d+)$/i;
const sum = /^SUM\((\$?[A-Z]+\$?\d+)(?::(\$?[A-Z]+\$?\d+))?\)$/i;
const getCell = (sheet: WorkSheet, row: number, column: number): CellObject | undefined =>
  sheet[utils.encode_cell({ r: row - 1, c: column - 1 })];

function cents(cell: CellObject | undefined): number | undefined {
  if (cell?.t !== 'n' || typeof cell.v !== 'number' || !Number.isFinite(cell.v)) return;
  const [coefficient, exponent = '0'] = Math.abs(cell.v).toString().split('e');
  const [whole, fraction = ''] = coefficient.split('.');
  const digits = whole + fraction;
  const boundary = whole.length + Number(exponent) + 2;
  if (boundary < 0) return 0;
  const scaled = Number(digits.slice(0, boundary).padEnd(boundary, '0'));
  return Math.sign(cell.v) * (scaled + Number((digits[boundary] ?? '0') >= '5'));
}

function period(cell: CellObject | undefined) {
  if (cell?.t !== 'd' || !(cell.v instanceof Date)) return;
  return { year: cell.v.getUTCFullYear(), month: cell.v.getUTCMonth() };
}

function itemAmounts(sheet: WorkSheet, key: string, visited = new Set<string>()):
  { coordinate: string; cents: number }[] | undefined {
  if (visited.has(key) || visited.size > 10) return;
  visited.add(key);
  const match = sum.exec(sheet[key]?.f ?? '');
  if (!match) return;
  if (!match[2]) return itemAmounts(sheet, match[1].replaceAll('$', ''), visited);
  const { s, e } = utils.decode_range(`${match[1]}:${match[2]}`.replaceAll('$', ''));
  if ((s.r !== e.r && s.c !== e.c) || e.r - s.r + e.c - s.c > 2000) return;
  const items = [];
  for (let row = s.r; row <= e.r; row++) {
    for (let column = s.c; column <= e.c; column++) {
      const coordinate = utils.encode_cell({ r: row, c: column });
      const cell = sheet[coordinate];
      if (cell?.t === 'e') return;
      const amount = cents(cell);
      if (amount) items.push({ coordinate, cents: amount });
    }
  }
  return items;
}

function invoiceDetails(book: WorkBook, reference: RegExpExecArray, value: number, key: string) {
  const [, sheet, column, row] = reference;
  if (!/^cart[aã]o/i.test(sheet) || !book.Sheets[sheet]) return;
  const items = itemAmounts(book.Sheets[sheet], column + row);
  if (!items || items.reduce((total, item) => total + item.cents, 0) !== value) return;
  return items.map(item => ({ title: `Compra Excel · ${item.coordinate}`, cents: item.cents,
    group: `excel-${key}-${item.coordinate}` }));
}

export function parseExcel(buffer: ArrayBuffer) {
  const book = read(buffer, { cellDates: true, cellFormula: true, cellText: false, cellHTML: false });
  const main = book.Sheets['Orçamento Raphael & Aira'];
  if (!main?.['!ref'] || main.B3?.v !== 'RENDA FAMILIAR' || !period(main.D2)) {
    throw Error('Selecione a planilha Controle Financeiro com a aba Orçamento Raphael & Aira.');
  }
  const rows: { id: number; name: string; group: number }[] = [];
  const records: Record<string, { value: number | null; manual: number | null; purchases: unknown[] }> = {};
  const months = [];
  const maxColumn = Math.min(200, utils.decode_range(main['!ref']).e.c + 1);
  const referenceCounts = new Map<string, number>();
  let invalidInvoices = 0;

  for (let column = 4; column <= maxColumn; column++) {
    const month = period(getCell(main, 2, column));
    if (month) months.push({ ...month, column });
  }
  for (let row = 71; row <= 87; row++) {
    for (const { column } of months) {
      const reference = references.exec(getCell(main, row, column)?.f ?? '');
      if (!reference) continue;
      const key = reference.slice(1).join('!');
      referenceCounts.set(key, (referenceCounts.get(key) ?? 0) + 1);
    }
  }
  for (let id = 4; id <= 87; id++) {
    const name = String(getCell(main, id, 3)?.v ?? '').split(/\r?\n/)[0].trim();
    if (!name) continue;
    const group = groups.find(([start]) => id > start)![1];
    rows.push({ id, name: /\b(senha|credencial|cpf|chave pix)\b/i.test(name) ? `Conta da linha ${id}` : name, group });
    for (const { year, month, column } of months) {
      const cell = getCell(main, id, column);
      const amount = cents(cell);
      if (amount === undefined) {
        if (group === 7 && cell?.t === 'e') invalidInvoices++;
        continue;
      }
      const key = `${id}-${year}-${month}`;
      const reference = group === 7 && references.exec(cell?.f ?? '');
      const purchases = reference && referenceCounts.get(reference.slice(1).join('!')) === 1
        ? invoiceDetails(book, reference, amount, key) : undefined;
      records[key] = { value: group === 7 ? null : amount / 100,
        manual: group === 7 ? amount / 100 : null, purchases: purchases ?? [] };
    }
  }

  const debt = book.Sheets['Dívida Divórcio'];
  if (debt?.['!ref']) {
    const maxDebtColumn = Math.min(200, utils.decode_range(debt['!ref']).e.c + 1);
    for (const [id, line, name] of [[108, 3, 'Divórcio · Casa'], [109, 4, 'Divórcio · Empréstimo']] as const) {
      if (!getCell(debt, line, 1)?.v) continue;
      rows.push({ id, name, group: 6 });
      for (let column = 2; column <= maxDebtColumn; column++) {
        const when = period(getCell(debt, 2, column));
        const amount = cents(getCell(debt, line, column));
        if (when && amount !== undefined) records[`${id}-${when.year}-${when.month}`] = {
          value: amount / 100, manual: null, purchases: [],
        };
      }
    }
  }

  return { lot: parseImportLot({ rows, records }), invalidInvoices };
}
