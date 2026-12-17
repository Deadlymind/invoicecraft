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
  { code: "INR", name: "Indian Rupee", symbol: "₹", decimals: 2, position: "before", format: "comma-dot" },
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
];

export const NUMBER_FORMATS: { value: NumberFormat; label: string }[] = [
  { value: "comma-dot", label: "1,234.56" },
  { value: "dot-comma", label: "1.234,56" },
  { value: "space-comma", label: "1 234,56" },
  { value: "apostrophe-dot", label: "1'234.56" },
];

export function findCurrency(code: string): CurrencyDef | undefined {
  return CURRENCIES.find((c) => c.code === code.toUpperCase());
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
