const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Splits what Fresh2GO kept into net and 24% VAT. `included`: the amount already contains the VAT. */
export function splitVat(amount: number, included: boolean, rate = 0.24) {
  if (included) {
    const net = cents(amount / (1 + rate));
    return { net, vat: cents(amount - net), total: cents(amount) };
  }
  const net = cents(amount);
  const vat = cents(net * rate);
  return { net, vat, total: cents(net + vat) };
}
