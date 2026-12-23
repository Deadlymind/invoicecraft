/** Digits as other keyboards write them: Arabic, Persian and Urdu, Hindi, Bengali, full width. */

/** The zero of each row. The other nine follow it. */
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10];
const OTHER = "[\\u0660-\\u0669\\u06f0-\\u06f9\\u0966-\\u096f\\u09e6-\\u09ef\\uff10-\\uff19]";

function zeroOf(digit: string): number {
  const code = digit.charCodeAt(0);
  return ZEROS.find((zero) => code >= zero && code <= zero + 9) ?? 0x30;
}

/** ٤٢ and ४२ become 42. Everything else stays. */
export const toLatin = (text: string): string => text.replace(new RegExp(OTHER, "g"), (digit) => String(digit.charCodeAt(0) - zeroOf(digit)));

/** Writes 43 with the digits of `like`, so that ٤٣ follows ٤٢. */
export function inDigitsOf(like: string, text: string): string {
  const own = new RegExp(OTHER).exec(like)?.[0];
  if (!own) return text;
  return text.replace(/\d/g, (digit) => String.fromCharCode(zeroOf(own) + Number(digit)));
}
