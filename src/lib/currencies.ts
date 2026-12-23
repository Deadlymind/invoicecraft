import type { CurrencySettings, NumberFormat, SymbolPosition } from "./types";

export interface CurrencyDef {
  code: string;
  name: string;
  /** Symbol limited to characters our embedded PDF fonts render. */
  symbol: string;
  decimals: number;
  position: SymbolPosition;
  format: NumberFormat;
}

export const CURRENCIES: CurrencyDef[] = [
  { code: "USD", name: "US Dollar", symbol: "$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "EUR", name: "Euro", symbol: "€", decimals: 2, position: "after", format: "space-comma" },
  { code: "GBP", name: "British Pound", symbol: "£", decimals: 2, position: "before", format: "comma-dot" },
  { code: "TND", name: "Tunisian Dinar", symbol: "DT", decimals: 3, position: "after", format: "space-comma" },
  { code: "CAD", name: "Canadian Dollar", symbol: "CA$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF", decimals: 2, position: "before", format: "apostrophe-dot" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥", decimals: 0, position: "before", format: "comma-dot" },
  { code: "CNY", name: "Chinese Yuan", symbol: "CN¥", decimals: 2, position: "before", format: "comma-dot" },
  { code: "INR", name: "Indian Rupee", symbol: "₹", decimals: 2, position: "before", format: "lakh-dot" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "SEK", name: "Swedish Krona", symbol: "kr", decimals: 2, position: "after", format: "space-comma" },
  { code: "NOK", name: "Norwegian Krone", symbol: "kr", decimals: 2, position: "after", format: "space-comma" },
  { code: "DKK", name: "Danish Krone", symbol: "kr.", decimals: 2, position: "after", format: "dot-comma" },
  { code: "PLN", name: "Polish Złoty", symbol: "zł", decimals: 2, position: "after", format: "space-comma" },
  { code: "MAD", name: "Moroccan Dirham", symbol: "MAD", decimals: 2, position: "after", format: "space-comma" },
  { code: "DZD", name: "Algerian Dinar", symbol: "DA", decimals: 2, position: "after", format: "space-comma" },
  { code: "EGP", name: "Egyptian Pound", symbol: "E£", decimals: 2, position: "before", format: "comma-dot" },
  { code: "AED", name: "UAE Dirham", symbol: "AED", decimals: 2, position: "before", format: "comma-dot" },
  { code: "SAR", name: "Saudi Riyal", symbol: "SAR", decimals: 2, position: "before", format: "comma-dot" },
  { code: "ZAR", name: "South African Rand", symbol: "R", decimals: 2, position: "before", format: "space-comma" },
  { code: "NGN", name: "Nigerian Naira", symbol: "₦", decimals: 2, position: "before", format: "comma-dot" },
  { code: "KES", name: "Kenyan Shilling", symbol: "KSh", decimals: 2, position: "before", format: "comma-dot" },
  { code: "BRL", name: "Brazilian Real", symbol: "R$", decimals: 2, position: "before", format: "dot-comma" },
  { code: "MXN", name: "Mexican Peso", symbol: "MX$", decimals: 2, position: "before", format: "comma-dot" },
  { code: "TRY", name: "Turkish Lira", symbol: "₺", decimals: 2, position: "before", format: "dot-comma" },
  { code: "CZK", name: "Czech Koruna", symbol: "Kč", decimals: 2, position: "after", format: "space-comma" },
  { code: "HUF", name: "Hungarian Forint", symbol: "Ft", decimals: 0, position: "after", format: "space-comma" },
  { code: "RON", name: "Romanian Leu", symbol: "lei", decimals: 2, position: "after", format: "dot-comma" },
  { code: "UAH", name: "Ukrainian Hryvnia", symbol: "₴", decimals: 2, position: "after", format: "space-comma" },
  { code: "RUB", name: "Russian Ruble", symbol: "₽", decimals: 2, position: "after", format: "space-comma" },
  { code: "ILS", name: "Israeli New Shekel", symbol: "₪", decimals: 2, position: "before", format: "comma-dot" },
  { code: "KRW", name: "South Korean Won", symbol: "₩", decimals: 0, position: "before", format: "comma-dot" },
  { code: "IDR", name: "Indonesian Rupiah", symbol: "Rp", decimals: 0, position: "before", format: "dot-comma" },
  { code: "VND", name: "Vietnamese Dong", symbol: "₫", decimals: 0, position: "after", format: "dot-comma" },
  { code: "THB", name: "Thai Baht", symbol: "฿", decimals: 2, position: "before", format: "comma-dot" },
  { code: "MYR", name: "Malaysian Ringgit", symbol: "RM", decimals: 2, position: "before", format: "comma-dot" },
  { code: "PHP", name: "Philippine Peso", symbol: "₱", decimals: 2, position: "before", format: "comma-dot" },
  { code: "PKR", name: "Pakistani Rupee", symbol: "Rs", decimals: 2, position: "before", format: "comma-dot" },
  { code: "BDT", name: "Bangladeshi Taka", symbol: "Tk", decimals: 2, position: "before", format: "lakh-dot" },
  { code: "LKR", name: "Sri Lankan Rupee", symbol: "Rs", decimals: 2, position: "before", format: "comma-dot" },
  { code: "NPR", name: "Nepalese Rupee", symbol: "Rs", decimals: 2, position: "before", format: "lakh-dot" },
  { code: "TWD", name: "New Taiwan Dollar", symbol: "NT$", decimals: 0, position: "before", format: "comma-dot" },
  { code: "KWD", name: "Kuwaiti Dinar", symbol: "KWD", decimals: 3, position: "before", format: "comma-dot" },
  { code: "BHD", name: "Bahraini Dinar", symbol: "BHD", decimals: 3, position: "before", format: "comma-dot" },
  { code: "OMR", name: "Omani Rial", symbol: "OMR", decimals: 3, position: "before", format: "comma-dot" },
  { code: "QAR", name: "Qatari Riyal", symbol: "QAR", decimals: 2, position: "before", format: "comma-dot" },
  { code: "JOD", name: "Jordanian Dinar", symbol: "JOD", decimals: 3, position: "before", format: "comma-dot" },
  { code: "IQD", name: "Iraqi Dinar", symbol: "IQD", decimals: 0, position: "before", format: "comma-dot" },
  { code: "LYD", name: "Libyan Dinar", symbol: "LYD", decimals: 3, position: "before", format: "comma-dot" },
  { code: "ISK", name: "Icelandic Króna", symbol: "kr", decimals: 0, position: "after", format: "dot-comma" },
  { code: "RSD", name: "Serbian Dinar", symbol: "RSD", decimals: 2, position: "after", format: "dot-comma" },
  { code: "GEL", name: "Georgian Lari", symbol: "GEL", decimals: 2, position: "after", format: "space-comma" },
  { code: "KZT", name: "Kazakhstani Tenge", symbol: "KZT", decimals: 2, position: "after", format: "space-comma" },
  { code: "ARS", name: "Argentine Peso", symbol: "ARS", decimals: 2, position: "before", format: "dot-comma" },
  { code: "CLP", name: "Chilean Peso", symbol: "CLP", decimals: 0, position: "before", format: "dot-comma" },
  { code: "COP", name: "Colombian Peso", symbol: "COP", decimals: 2, position: "before", format: "dot-comma" },
  { code: "PEN", name: "Peruvian Sol", symbol: "S/", decimals: 2, position: "before", format: "comma-dot" },
  { code: "UYU", name: "Uruguayan Peso", symbol: "UYU", decimals: 2, position: "before", format: "dot-comma" },
  { code: "XOF", name: "West African CFA Franc", symbol: "F CFA", decimals: 0, position: "after", format: "space-comma" },
  { code: "XAF", name: "Central African CFA Franc", symbol: "FCFA", decimals: 0, position: "after", format: "space-comma" },
  { code: "GHS", name: "Ghanaian Cedi", symbol: "GHS", decimals: 2, position: "before", format: "comma-dot" },
  { code: "UGX", name: "Ugandan Shilling", symbol: "USh", decimals: 0, position: "before", format: "comma-dot" },
  { code: "TZS", name: "Tanzanian Shilling", symbol: "TSh", decimals: 2, position: "before", format: "comma-dot" },
];

/** Where each currency is spent, by country code. */
const COUNTRIES: Record<string, string> = {
  EUR: "AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC ME MT NL PT SI SK SM VA XK",
  USD: "US EC PA PR SV", GBP: "GB GG IM JE", TND: "TN", CAD: "CA", AUD: "AU", NZD: "NZ", CHF: "CH LI", JPY: "JP", CNY: "CN", INR: "IN",
  SGD: "SG", HKD: "HK", SEK: "SE", NOK: "NO", DKK: "DK", PLN: "PL", MAD: "MA", DZD: "DZ", EGP: "EG", AED: "AE", SAR: "SA", ZAR: "ZA",
  NGN: "NG", KES: "KE", BRL: "BR", MXN: "MX", TRY: "TR", CZK: "CZ", HUF: "HU", RON: "RO", UAH: "UA", RUB: "RU", ILS: "IL", KRW: "KR",
  IDR: "ID", VND: "VN", THB: "TH", MYR: "MY", PHP: "PH", PKR: "PK", BDT: "BD", LKR: "LK", NPR: "NP", TWD: "TW", KWD: "KW", BHD: "BH",
  OMR: "OM", QAR: "QA", JOD: "JO", IQD: "IQ", LYD: "LY", ISK: "IS", RSD: "RS", GEL: "GE", KZT: "KZ", ARS: "AR", CLP: "CL", COP: "CO",
  PEN: "PE", UYU: "UY", XOF: "BF BJ CI GW ML NE SN TG", XAF: "CF CG CM GA GQ TD", GHS: "GH", UGX: "UG", TZS: "TZ",
};

/** The currency for a browser language such as "de-AT" or "ja". Dollars when nothing fits. */
export function currencyForLanguage(tag: string): string {
  try {
    const region = new Intl.Locale(tag).maximize().region ?? "";
    return Object.keys(COUNTRIES).find((code) => COUNTRIES[code].split(" ").includes(region)) ?? "USD";
  } catch {
    return "USD";
  }
}

/** The name of a currency in the language of the reader. The browser knows them all. */
export function currencyName(code: string, lang: string): string {
  try {
    const name = new Intl.DisplayNames(lang, { type: "currency", fallback: "none" }).of(code);
    if (name) return name;
  } catch {
    // An unknown code, such as one the visitor made up.
  }
  return findCurrency(code)?.name ?? code;
}

export const NUMBER_FORMATS: { value: NumberFormat; label: string }[] = [
  { value: "comma-dot", label: "1,234.56" },
  { value: "dot-comma", label: "1.234,56" },
  { value: "space-comma", label: "1 234,56" },
  { value: "apostrophe-dot", label: "1’234.56" },
  { value: "lakh-dot", label: "1,23,456.78" },
];

export function findCurrency(code: string): CurrencyDef | undefined {
  return CURRENCIES.find((c) => c.code === code.toUpperCase());
}

/** The code for what stands beside an amount: a code itself, or a sign that only one currency of the list has. */
export function currencyBeside(sign: string): string | undefined {
  const same = CURRENCIES.filter(({ symbol }) => symbol === sign);
  if (same.length === 1) return same[0].code;
  return /^[A-Z]{3}$/.test(sign) ? findCurrency(sign)?.code : /^(US\$|\$US)$/.test(sign) ? "USD" : undefined;
}

export function currencySettingsFor(code: string): CurrencySettings {
  const def = findCurrency(code) ?? CURRENCIES[0];
  return {
    code: def.code,
    symbol: def.symbol,
    decimals: def.decimals,
    symbolPosition: def.position,
    numberFormat: def.format,
  };
}

/**
 * The way a language writes an amount: German puts the euro sign after 1.234,56 and English before 1,234.56.
 * The browser knows the customs of every language. Anything unusual falls back to those of the currency.
 */
export function currencyStyle(code: string, lang: string): CurrencySettings {
  const settings = currencySettingsFor(code);
  try {
    const parts = new Intl.NumberFormat(`${lang}-u-nu-latn`, { style: "currency", currency: settings.code }).formatToParts(12345678.9);
    const kinds = parts.map((part) => part.type);
    const group = parts.find((part) => part.type === "group")?.value ?? "";
    const decimal = parts.find((part) => part.type === "decimal")?.value ?? "";
    const symbolPosition = kinds.indexOf("currency") < kinds.indexOf("integer") ? "before" : "after";
    // 1,23,45,678 has more groups than 12,345,678.
    const lakh = kinds.filter((kind) => kind === "integer").length > 3;
    let numberFormat = settings.numberFormat;
    if (group === ",") numberFormat = lakh ? "lakh-dot" : "comma-dot";
    else if (group === "." && decimal !== ".") numberFormat = "dot-comma";
    else if (/^\s$/.test(group)) numberFormat = "space-comma";
    else if (/^['’]$/.test(group)) numberFormat = "apostrophe-dot";
    return { ...settings, symbolPosition, numberFormat };
  } catch {
    return settings;
  }
}
