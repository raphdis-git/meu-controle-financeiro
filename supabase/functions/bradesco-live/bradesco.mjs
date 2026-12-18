// Preview only. No access to the budget or database.
export class InputError extends Error {}
const fail = () => { throw new InputError('invalid_purchase_message'); };
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
export function parseBradesco(text) {
  if (typeof text !== 'string' || text.length > 1600) fail();
  const body = fold(text.trim().replace(/\s+/g, ' '));
  const m = body.match(/^BRADESCO CARTOES:\s*COMPRA APROVADA NO CARTAO FINAL (\d{4}) EM (\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?:\.?\s+(?:NO )?VALOR DE R\$\s*)(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\s+(.+)$/);
  if (!m) fail();
  const [, cardLast4, day, month, year, hour, minute, whole, fraction, tail] = m;
  const date = new Date(Date.UTC(+year, +month - 1, +day));
  if (+year < 2000 || date.getUTCFullYear() !== +year || date.getUTCMonth() !== +month - 1 ||
      date.getUTCDate() !== +day || +hour > 23 || +minute > 59) fail();
  const totalCents = Number(whole.replaceAll('.', '')) * 100 + Number(fraction);
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) fail();
  const split = tail.match(/^EM (\d{1,2})\s*X\s+(.+)$/);
  if (!split && /^EM\s+\d/.test(tail)) fail();
  const count = split ? Number(split[1]) : 1;
  if (count < 1 || count > 99 || count > totalCents) fail();
  const description = (split ? split[2] : tail).replace(/\.$/, '').trim();
  if (!description) fail();
  const base = Math.floor(totalCents / count);
  const installments = Array.from({ length: count }, (_, i) => ({
    number: i + 1, amountCents: base + (i < totalCents % count ? 1 : 0),
  }));
  return {
    cardLast4, purchaseLocalDateTime: `${year}-${month}-${day}T${hour}:${minute}:00`,
    description, totalCents, installmentCount: count,
    installmentBasis: split ? 'explicit_count_total_assumed' : 'single_payment_assumed',
    installments, status: 'pending_reconciliation',
  };
}
