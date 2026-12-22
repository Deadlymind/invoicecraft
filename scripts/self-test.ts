import { computeTotals, formatMoney, parseDecimal } from "../src/lib/money";
import { sampleDocument } from "../src/lib/defaults";
import { currencySettingsFor } from "../src/lib/currencies";
import assert from "node:assert/strict";

// Float traps: 0.1 + 0.2, 1.005 rounding
const doc = sampleDocument();
doc.items = [
  { id: "a", description: "", details: "", quantity: "3", unit: "", unitPrice: "0.1", discount: "", taxIds: [] },
  { id: "b", description: "", details: "", quantity: "1", unit: "", unitPrice: "1.005", discount: "", taxIds: ["t1"] },
];
let t = computeTotals(doc);
assert.equal(t.lines[0].gross.toFixed(2), "0.30");
assert.equal(t.lines[1].gross.toFixed(2), "1.01");
assert.equal(t.subtotal.toFixed(2), "1.31");

// Sample doc: 2400 + 38*95*0.9 (=3249) + 12*29.9 (=358.80) = 6007.80 ; tax 8.25% = 495.64 ; total 6503.44 ; paid 1000
t = computeTotals(sampleDocument());
assert.equal(t.subtotal.toFixed(2), "6007.80");
assert.equal(t.taxTotal.toFixed(2), "495.64");
assert.equal(t.total.toFixed(2), "6503.44");
assert.equal(t.balanceDue.toFixed(2), "5503.44");

// Doc discount 10% with two tax rates, TND 3 decimals
const d2 = sampleDocument();
d2.currency = currencySettingsFor("TND");
d2.taxes = [{ id: "v", name: "TVA", rate: "19" }, { id: "f", name: "FODEC", rate: "1" }];
d2.items = [
  { id: "a", description: "", details: "", quantity: "2.5", unit: "", unitPrice: "100.125", discount: "", taxIds: ["v", "f"] },
  { id: "b", description: "", details: "", quantity: "1", unit: "", unitPrice: "50", discount: "", taxIds: [] },
];
d2.discount = { type: "percent", value: "10" };
d2.amountPaid = "";
t = computeTotals(d2);
// gross a = 250.3125 -> 250.313 ; b = 50 ; subtotal 300.313 ; disc 30.031 ; taxable 270.282
assert.equal(t.subtotal.toFixed(3), "300.313");
assert.equal(t.documentDiscount.toFixed(3), "30.031");
// base v = 250.313 * 270.282/300.313 = 225.28...
console.log(t.taxes.map((x) => [x.name, x.base.toFixed(3), x.amount.toFixed(3)]));
console.log("total", formatMoney(t.total, d2.currency));
assert.equal(formatMoney(parseDecimal("1234567.5")!, currencySettingsFor("EUR")), "1 234 567,50 €");
assert.equal(formatMoney(parseDecimal("-1234.5")!, currencySettingsFor("USD")), "-$1,234.50");
assert.equal(formatMoney(parseDecimal("1234.5")!, currencySettingsFor("JPY")), "¥1,235");
assert.equal(parseDecimal("1.234,56")!.toString(), "1234.56");
assert.equal(parseDecimal("12,5")!.toString(), "12.5");
assert.equal(parseDecimal("abc"), null);
console.log("money checks passed");

// JSON import/export round trip
import { buildExport, parseImport } from "../src/lib/json-io";
const exported = JSON.stringify(buildExport([sampleDocument(), d2]));
const back = parseImport(exported);
assert.equal(back.documents.length, 2);
assert.equal(computeTotals(back.documents[1]).total.toFixed(3), "315.339");
assert.equal(parseImport(JSON.stringify(sampleDocument())).documents.length, 1);
const junk = parseImport(JSON.stringify([sampleDocument(), { hello: 1 }, 42]));
assert.equal(junk.documents.length, 1);
assert.equal(junk.skipped, 2);
assert.throws(() => parseImport("not json"));
// Malicious/odd values are neutralised
const odd = parseImport(JSON.stringify({ items: [{ quantity: 2, unitPrice: "x" }], business: { logo: "javascript:alert(1)" }, accentColor: "red" })).documents[0];
assert.equal(odd.business.logo, "");
assert.equal(odd.accentColor, "#4f46e5");
assert.equal(odd.items[0].quantity, "2");
console.log("json checks passed");
