import { parseUnits } from 'viem';

export const USDC_DECIMALS = 6;

/**
 * Sanitize a free-text money field as the user types.
 *
 * Keeps digits and a single decimal point and clamps the fractional part to
 * `maxDecimals`. Crucially it preserves in-progress values like "0." and ".5",
 * which a controlled `<input type="number">` cannot: that element reports an
 * empty `value` whenever the text is not yet a valid number, so React wipes the
 * decimal point the instant it is typed. Pair this with `type="text"
 * inputMode="decimal"` for a money input that actually accepts decimals.
 */
export function sanitizeAmountInput(raw: string, maxDecimals = USDC_DECIMALS): string {
  let s = raw.replace(/[^0-9.]/g, '');
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    const intPart = s.slice(0, firstDot);
    const fracPart = s
      .slice(firstDot + 1)
      .replace(/\./g, '')
      .slice(0, maxDecimals);
    s = `${intPart}.${fracPart}`;
  }
  return s;
}

/**
 * Convert a user-facing USDC amount (string or number) into 6-decimal base units.
 * Tolerates blank/partial input (returns 0n) and clamps to 6 decimals so
 * `parseUnits` never throws on over-precise input.
 */
export function usdcToUnits(amount: string | number): bigint {
  let s = sanitizeAmountInput(typeof amount === 'number' ? amount.toString() : amount);
  if (s.startsWith('.')) s = `0${s}`;
  if (s.endsWith('.')) s = s.slice(0, -1);
  if (s === '' || Number(s) === 0) return 0n;
  return parseUnits(s, USDC_DECIMALS);
}
