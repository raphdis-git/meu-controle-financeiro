const invalid = () => new Error('Arquivo inválido. Selecione o lote JSON preparado para esta importação.');
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(Math.round(value * 100));

export function parseImportLot(value: unknown) {
  if (!isObject(value) || !Array.isArray(value.rows) || !isObject(value.records) ||
      value.rows.length === 0 || value.rows.length > 1000 || Object.keys(value.records).length > 50000) throw invalid();
  const rows = new Map<number, { id: number; name: string; group: number }>();
  for (const row of value.rows) {
    if (!isObject(row) || typeof row.id !== 'number' || !Number.isSafeInteger(row.id) || row.id < 1 ||
        rows.has(row.id) || !text(row.name, 120) || typeof row.group !== 'number' ||
        !Number.isInteger(row.group) || row.group < 0 || row.group > 7) throw invalid();
    rows.set(row.id, { id: row.id, name: String(row.name).trim(), group: row.group });
  }

  const entries = Object.entries(value.records).map(([key, entry]) => {
    const match = /^(\d+)-(\d{4})-(0|[1-9]|1[01])$/.exec(key);
    const row = match && rows.get(Number(match[1]));
    if (!match || !row || !isObject(entry) || Number(match[2]) < 1900 || Number(match[2]) > 2200 ||
        !Array.isArray(entry.purchases) || entry.purchases.length > 2000) throw invalid();
    const card = row.group === 7;
    const value = card ? entry.manual : entry.value;
    if (!amount(value) || (!card && entry.purchases.length > 0)) throw invalid();
    const purchases = entry.purchases.map(purchase => {
      if (!isObject(purchase) || !text(purchase.title, 200) || typeof purchase.cents !== 'number' ||
          !Number.isSafeInteger(purchase.cents) || !text(purchase.group, 160)) throw invalid();
      return { title: String(purchase.title), cents: purchase.cents, group: String(purchase.group), part: 1, parts: 1 };
    });
    return {
      id: row.id, year: Number(match[2]), month: Number(match[3]),
      record: { value: card ? null : value, manual: card ? value : null,
        description: '', paid: false, actual: null, due: '', paiddate: '', purchases },
    };
  });
  return { rows: [...rows.values()], entries };
}

export type ImportLot = ReturnType<typeof parseImportLot>;
export type ImportPreview = { stamp: string; accounts: number; entries: number; skipped: number };
