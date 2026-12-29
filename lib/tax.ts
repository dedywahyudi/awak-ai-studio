/**
 * PPN for non-luxury services: 12% of a tax base of 11/12 of the price, so 11% in effect (PMK 131/2024).
 * Each amount is rounded to whole rupiah, half up (PER-11/PJ/2025), the tax base first. Approved invoices keep the
 * rule they were made with, so changing it here never alters an old invoice.
 */
export const ppnRule = { rate: 12, num: 11, den: 12 } as const;

/** Rounds a / b half up, in whole numbers only. */
const divide = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b));

export function addPpn(subtotal: number): { dpp: number; ppn: number; total: number } {
  const dpp = divide(subtotal * ppnRule.num, ppnRule.den);
  const ppn = divide(dpp * ppnRule.rate, 100);
  return { dpp, ppn, total: subtotal + ppn };
}
