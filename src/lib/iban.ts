/** Checks bank account numbers of the IBAN kind: known country, right length, right check digits. */

// Length per country, from the IBAN registry.
const LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24,
  DE: 22, DJ: 27, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27,
  GT: 28, HN: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20,
  LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20, MR: 27, MT: 31, MU: 30, NI: 28, NL: 18, NO: 15, OM: 23, PK: 24,
  PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, RU: 33, SA: 24, SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25,
  SV: 28, TL: 23, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20, YE: 30,
};

const EEA = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");
/** Countries that take part in SEPA credit transfers without belonging to the European Economic Area. */
const SEPA_BESIDE = "AD AL CH GB GI MC MD ME MK RS SM VA".split(" ");

export type IbanProblem = "shape" | "country" | "length" | "checksum";
export type IbanCheck =
  | { ok: true; iban: string; country: string; sepa: boolean; eea: boolean }
  | { ok: false; problem: IbanProblem; expected?: number; found?: number };

/** Capital letters and digits only. */
export const compactIban = (input: string): string => input.replace(/^\s*IBAN[:\s]*/i, "").replace(/[\s.\-]/g, "").toUpperCase();

/** Whether a text is meant to be an IBAN at all, rather than an account number of another kind. */
export const looksLikeIban = (input: string): boolean => /^[A-Z]{2}[0-9]{2}[A-Z0-9]*$/.test(compactIban(input));

/** Remainder of dividing by 97, digit by digit, so no number grows too large. */
export function mod97(digits: string): number {
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest;
}

const asDigits = (text: string) => text.replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));

export function checkIban(input: string): IbanCheck {
  const iban = compactIban(input);
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) return { ok: false, problem: "shape" };
  const country = iban.slice(0, 2);
  const expected = LENGTHS[country];
  if (!expected) return { ok: false, problem: "country" };
  if (iban.length !== expected) return { ok: false, problem: "length", expected, found: iban.length };
  if (mod97(asDigits(iban.slice(4) + iban.slice(0, 4))) !== 1) return { ok: false, problem: "checksum" };
  const eea = EEA.includes(country);
  return { ok: true, iban, country, eea, sepa: eea || SEPA_BESIDE.includes(country) };
}

/** Groups of four, the way it is printed. */
export const spacedIban = (input: string): string => compactIban(input).replace(/(.{4})(?=.)/g, "$1 ");

/** 8 or 11 characters: bank, country, place, and maybe a branch. */
export const isBic = (input: string): boolean => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(input.replace(/\s/g, "").toUpperCase());
