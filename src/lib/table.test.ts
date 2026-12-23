import { describe, expect, test } from "vitest";
import { editFields } from "./builtins";
import { currencySettingsFor } from "./currencies";
import { createDocument, defaultProfile } from "./defaults";
import { meaningOf } from "./headings";
import { computeTotals, exactly } from "./money";
import { currencyFrom, withRows } from "./rows";
import { openInvoice } from "./sample";
import { MOST_LINES, decodeTable, priceFrom, readTable } from "./table";
import type { InvoiceDocument, NumberFormat } from "./types";

const read = (text: string, format: NumberFormat = "comma-dot") => {
  const table = readTable(text, format);
  if (!table) throw new Error("refused");
  return table;
};
/** Description, details, quantity, unit, price, discount and tax of every line. */
const linesOf = (text: string, format?: NumberFormat) => read(text, format).lines.map((line) => [line.description, line.details, line.quantity.toFixed(), line.unit, line.price?.toFixed() ?? "", line.discount?.toFixed() ?? "", line.tax?.toFixed() ?? ""].join("|"));

describe("tables of other apps", () => {
  // 135 / 3 = 45 and 213.75 / 4.75 = 45. Neither the minutes nor the number of events is a quantity.
  test("TimeMirror: hours for each client, with the amount but without the price of an hour", () => {
    const text = "\ufeffGroup,Date,Hours,Minutes,Event count,Amount for your hours,Currency\r\nClients,Week 12,3,180,3,135,EUR\r\nTeam,2026-03-16,4.75,285,7,213.75,EUR\r\n";
    expect(linesOf(text)).toEqual(["Clients|Week 12|3|hours|45||", "Team|2026-03-16|4.75|hours|45||"]);
    expect(read(text).currencies).toEqual(["EUR"]);
  });
  test("TimeMirror without a price: the hours come, and the price is still to be filled in", () => {
    expect(linesOf("Group,Date,Hours,Minutes,Event count\r\nClients,Week 12,3,180,3\r\n")).toEqual(["Clients|Week 12|3|hours|||"]);
  });
  test.each([
    ["German", "Gruppe,Datum,Stunden,Minuten,Anzahl der Termine,Betrag für deine Stunden,Währung", "Stunden"],
    ["French", "Groupe,Date,Heures,Minutes,Nombre d’événements,Montant de vos heures,Devise", "Heures"],
    ["Spanish", "Grupo,Fecha,Horas,Minutos,Número de eventos,Importe de tus horas,Moneda", "Horas"],
    ["Italian", "Gruppo,Data,Ore,Minuti,Numero di eventi,Importo delle tue ore,Valuta", "Ore"],
    ["Portuguese", "Grupo,Data,Horas,Minutos,Número de eventos,Valor das suas horas,Moeda", "Horas"],
    ["Dutch", "Groep,Datum,Uren,Minuten,Aantal afspraken,Bedrag voor jouw uren,Valuta", "Uren"],
    ["Polish", "Grupa,Data,Godziny,Minuty,Liczba wydarzeń,Kwota za Twoje godziny,Waluta", "Godziny"],
    ["Turkish", "Grup,Tarih,Saat,Dakika,Etkinlik sayısı,Saatlerinizin tutarı,Para birimi", "Saat"],
    ["Russian", "Группа,Дата,Часы,Минуты,Количество событий,Сумма за ваши часы,Валюта", "Часы"],
    ["Ukrainian", "Група,Дата,Години,Хвилини,Кількість подій,Сума за ваші години,Валюта", "Години"],
    ["Arabic", "المجموعة,التاريخ,الساعات,الدقائق,عدد الأحداث,مبلغ ساعاتك,العملة", "الساعات"],
    ["Urdu", "گروپ,تاریخ,گھنٹے,منٹ,پروگراموں کی تعداد,آپ کے گھنٹوں کی رقم,کرنسی", "گھنٹے"],
    ["Hindi", "समूह,तारीख,घंटे,मिनट,कार्यक्रमों की संख्या,आपके घंटों की राशि,मुद्रा", "घंटे"],
    ["Bengali", "গ্রুপ,তারিখ,ঘণ্টা,মিনিট,ইভেন্টের সংখ্যা,আপনার ঘণ্টার অর্থ,মুদ্রা", "ঘণ্টা"],
    ["Indonesian", "Grup,Tanggal,Jam,Menit,Jumlah acara,Jumlah untuk jam Anda,Mata uang", "Jam"],
    ["Vietnamese", "Nhóm,Ngày,Số giờ,Số phút,Số sự kiện,Số tiền cho giờ của bạn,Tiền tệ", ""],
    ["Japanese", "グループ,日付,時間,分,予定件数,自分の時間分の金額,通貨", "時間"],
    ["Korean", "그룹,날짜,시간,분,일정 수,내 시간 금액,통화", "시간"],
    ["Chinese", "分组,日期,时长,分钟,日程数量,本人工时金额,货币", "时长"],
  ])("TimeMirror in %s", (_, headings, unit) => {
    expect(linesOf(`${headings}\r\nAnna,2026-03,4.75,285,7,213.75,EUR\r\n`)).toEqual([`Anna|2026-03|4.75|${unit}|45||`]);
    // Without a price nothing may be taken for one.
    expect(linesOf(`${headings.split(",").slice(0, 5).join(",")}\r\nAnna,2026-03,4.75,285,7\r\n`)).toEqual([`Anna|2026-03|4.75|${unit}|||`]);
  });
  test("an estimate with its discount, its tax and its sum", () => {
    // The invoice adds up by itself, so the last three rows would count twice.
    const table = read("Website for the clock shop\n\nItem,Quantity,Unit price,Amount\nPages,5,120,600\nDiscount,,,-60\nSubtotal,,,540\nVAT 20 %,,,108\nEstimated total,,,648\n");
    expect(table.lines.map(({ description, quantity, price }) => [description, quantity.toFixed(), price?.toFixed()])).toEqual([["Pages", "5", "120"], ["Discount", "1", "-60"]]);
    expect(table.sums).toBe(3);
  });
  test("tracked time as a clock, in minutes, and with a name for every line", () => {
    // 01:30:00 are 1.5 hours, and 135 / 1.5 = 90. Three quarters of an hour at 90 are 67.50.
    expect(linesOf("Client,Project,Task,Duration,Amount (USD)\nHotel,Clocks,,01:30:00,135.00\nHotel,Clocks,Cuckoo,45 min,67.50\n")).toEqual(["Clocks||1.5||90||", "Cuckoo||0.75||90||"]);
  });
});

describe("ways of writing", () => {
  test("semicolons, decimal commas and points between thousands", () => {
    expect(linesOf('Beschreibung;Menge;Einzelpreis;MwSt. %;Gesamtpreis\r\nUhr reinigen;1.200;1,50 €;19;1.800,00 €\r\n"Zeiger; gebogen";2;64,50 €;7;129,00 €\r\n')).toEqual(["Uhr reinigen||1200||1.5||19", "Zeiger; gebogen||2||64.5||7"]);
  });
  test("commas, decimal points, dollar signs and quoted cells", () => {
    expect(linesOf('Description,Qty,Rate,VAT %\n"Cleaning, two ""old"" clocks",3,"$1,234.50",20%\nWinding,2.5,$18.00,20%\n')).toEqual(['Cleaning, two "old" clocks||3||1234.5||20', "Winding||2.5||18||20"]);
  });
  test("a number that could be read in two ways follows the rest of the file, then the kind of file, then the document", () => {
    // 2,50 settles it: the point stands between thousands.
    expect(linesOf("Artikel;Preis\nA;1.234\nB;2,50\n")).toEqual(["A||1||1234||", "B||1||2.5||"]);
    expect(linesOf("Artikel;Preis\nA;1.234\n")).toEqual(["A||1||1234||"]);
    expect(linesOf("Item,Price\nA,1.234\n")).toEqual(["A||1||1.234||"]);
    expect(linesOf("Item\tPrice\nA\t1.234\n", "dot-comma")).toEqual(["A||1||1234||"]);
    expect(linesOf("Item\tPrice\nA\t1.234\n", "comma-dot")).toEqual(["A||1||1.234||"]);
  });
  test.each([
    ["1 234,50 zł", "1234.5"],
    ["CHF 1’234.50", "1234.5"],
    ["₹12,34,567.50", "1234567.5"],
    ["(40.00)", "-40"],
    ["40,00-", "-40"],
    ["−12.50", "-12.5"],
    ["40.-", "40"],
    ["٤٥٫٥٠", "45.5"],
    ["45 / h", "45"],
  ])("the price %s", (cell, price) => {
    expect(read(`Item\tQty\tPrice\nA\t1\t${cell}\n`).lines[0].price?.toFixed()).toBe(price);
  });
  test.each(["2026-03-16", "tbd", "INV-42", "1,23,4", "12 34"])("%s is no price, and is not made one", (cell) => {
    expect(read(`Item\tQty\tPrice\nA\t1\t${cell}\nB\t1\t2.50\n`).lines[0].price).toBeNull();
  });
  test("inches are no quotes, and a formula guard is no text", () => {
    expect(linesOf('Item,Qty,Price\n5" pipe,2,50.00\n"Rod, long",1,3.00\n\'-minus,1,1\n')).toEqual(['5" pipe||2||50||', "Rod, long||1||3||", "-minus||1||1||"]);
  });
  test("files that Excel saves in the letters of Windows", () => {
    // Zähler, with ä as E4. Then the same start in UTF-16, and in UTF-8 with the mark that Excel puts in front.
    expect(decodeTable(new Uint8Array([0x5a, 0xe4, 0x68, 0x6c, 0x65, 0x72]), "de")).toBe("Zähler");
    expect(decodeTable(new Uint8Array([0xff, 0xfe, 0x5a, 0x00, 0xe4, 0x00]), "de")).toBe("Zä");
    expect(decodeTable(new TextEncoder().encode("\ufeffZähler €"), "de")).toBe("Zähler €");
    // Złoty € on a Polish computer and Часы on a Russian one.
    expect(decodeTable(new Uint8Array([0x5a, 0xb3, 0x6f, 0x74, 0x79, 0x20, 0x80]), "pl")).toBe("Złoty €");
    expect(decodeTable(new Uint8Array([0xd7, 0xe0, 0xf1, 0xfb]), "ru")).toBe("Часы");
  });
});

describe("what the columns mean", () => {
  test.each([
    ["Unit Price ($)", "price"],
    ["Einzelpreis EUR", "price"],
    ["Preis/Std.", "price"],
    ["Price excl. VAT", "price"],
    ["Item price", "price"],
    ["Total hours", "time"],
    ["Number of hours", "time"],
    ["Amount of units", "quantity"],
    ["Qté.", "quantity"],
    ["VAT %", "tax"],
    ["Rate %", "tax"],
    ["VAT amount", "taxAmount"],
    ["Line total", "total"],
    ["Amount for your hours", "total"],
    ["Montant HT", "total"],
    ["Service date", "date"],
    ["数量", "quantity"],
  ])("%s", (heading, role) => {
    expect(meaningOf(heading)?.role).toBe(role);
  });
  test.each(["Item no.", "Customer ID", "Minutes", "Event count of the week", "%", "2026"])("%s says nothing", (heading) => {
    expect(["quantity", "price", "total", "title"]).not.toContain(meaningOf(heading)?.sure === 1 ? "" : meaningOf(heading)?.role);
  });
  test("a price that is missing follows from the total, exactly", () => {
    // 100 / 3 is 33.333…, and 3 × 33.33 would be 99.99. With 33.333 it is 99.999, which is 100.00.
    expect(linesOf("Item,Quantity,Total\nWinding,3,100\nHand,4,258\n")).toEqual(["Winding||3||33.333||", "Hand||4||64.5||"]);
    expect(priceFrom(exactly("100"), exactly("7")).toFixed()).toBe("14.286");
    expect(priceFrom(exactly("0.01"), exactly("1000")).toFixed()).toBe("0.00001");
  });
  test("a quantity that is missing follows from price and total, or it is one", () => {
    // 213.75 / 45 = 4.75. 100 / 45 never ends, so that line is one piece for 100.
    expect(linesOf("Item,Rate,Amount\nA,45,213.75\nB,45,100\nC,20,\n")).toEqual(["A||4.75||45||", "B||1||100||", "C||1||20||"]);
  });
  test("an amount beside a price is a quantity when it counts pieces", () => {
    expect(linesOf("Item,Amount,Price,Total\nA,2,50.00,100.00\n")).toEqual(["A||2||50||"]);
    expect(linesOf("Item,Amount,Price\nA,2,50\nB,3,12.50\n")).toEqual(["A||2||50||", "B||3||12.5||"]);
  });
  test("without headings the numbers tell", () => {
    expect(linesOf("Cleaning\t3\t52\t156\nWinding\t13\t18\t234\n")).toEqual(["Cleaning||3||52||", "Winding||13||18||"]);
    expect(linesOf("1\tCleaning\t3\t52\n2\tWinding\t13\t18\n")).toEqual(["Cleaning||3||52||", "Winding||13||18||"]);
    expect(linesOf("Cleaning\t52\n")).toEqual(["Cleaning||1||52||"]);
  });
  test("discounts in percent", () => {
    // 2 × 50 − 10 % = 90, which is what the total says.
    const text = "Item;Qty;Price;Discount %;Total\nA;2;50,00;10;90,00\n";
    expect(linesOf(text)).toEqual(["A||2||50|10|"]);
    expect(read(text).odd).toBe(0);
  });
  test("taxes as a share, in percent, and as amounts, which are not taken for percent", () => {
    expect(linesOf("Item,Price,Tax rate\nA,20,0.19\nB,25,0.07\n")).toEqual(["A||1||20||19", "B||1||25||7"]);
    expect(linesOf("Item,Qty,Price,Tax\nA,1,20,19\nB,2,25,7\n")).toEqual(["A||1||20||19", "B||2||25||7"]);
    // 3.80 on 20 and 9.50 on 50 are both 19 percent, and 20 + 3.80 = 23.80.
    const amounts = read("Item,Qty,Price,Tax,Total\nA,1,20,3.80,23.80\nB,2,25,9.50,59.50\n");
    expect([amounts.taxAmounts, amounts.odd, amounts.lines[0].tax]).toEqual([true, 0, null]);
  });
});

describe("what is left out, and what to look at", () => {
  test("sums, rows without a number and rows beyond the most", () => {
    const table = read("Item,Qty,Price,Total\nA,1,20,20\nB,2,tbd,\nOnly words,,,\n,,,20\nTotal,,,20\n");
    expect([table.lines.length, table.sums, table.blank, table.over]).toEqual([2, 2, 1, 0]);
    const long = read(`Item,Price\n${"A,1\n".repeat(MOST_LINES + 7)}`);
    expect([long.lines.length, long.over]).toEqual([500, 7]);
  });
  test("a total that is neither quantity times price nor that with tax", () => {
    expect(read("Item,Qty,Price,Total\nA,2,50.00,90.00\nB,1,3,3\n").odd).toBe(1);
    // 20 + 19 % = 23.80
    expect(read("Item,Qty,Price,VAT %,Total incl. VAT\nA,1,20,19,23.80\n").odd).toBe(0);
  });
  test("prices that include tax, and more than one currency", () => {
    expect(read("Item,Price incl. VAT\nA,23.80\n").gross).toBe(true);
    expect(read("Item,Price,Currency\nA,1,EUR\nB,2,GBP\n").currencies).toEqual(["EUR", "GBP"]);
    // Without a code, the signs beside the amounts say it. What stands beside a quantity is a unit.
    expect(read("Artikel;Menge;Preis;Gesamt\nA;2 Ft;1.250,00 €;2.500,00 €\n").currencies).toEqual(["€"]);
    expect(read("Item;Price\nA;$1.50/hr\nB;CHF 2.50\n").currencies).toEqual(["$", "CHF"]);
    expect(read("Item,Price (€)\nA,1.50\n").currencies).toEqual(["€"]);
    expect(read("Item,Price,Currency\nA,€1.50,EUR\n").currencies).toEqual(["EUR"]);
    // Three countries of the list write "kr" beside their amounts.
    expect(read("Item;Price\nA;12,00 kr\n").currencies).toEqual([]);
  });
  test.each([
    ["words only", "Name,City\nAnna,Berlin\n"],
    ["postcodes", "Name,Email,Zip\nAnna,a@x.example,12345\nBob,b@x.example,54321\n"],
    ["minutes for each day", "Date,Event count,Booked minutes\r\n2026-03-16,3,180\r\n"],
    ["nothing", " \n"],
  ])("a table with %s is refused", (_, text) => {
    expect(readTable(text, "comma-dot")).toBeNull();
  });
});

describe("rows become lines", () => {
  const empty = (part: Partial<InvoiceDocument> = {}): InvoiceDocument => ({ ...createDocument("invoice", { ...defaultProfile(), taxes: [] }, []), ...part });
  /** The invoice of the workshop, but written by somebody: 13 × 18 + 140 + 64.50 = 438.50. */
  const written = (doc = openInvoice("2026-12-22")): InvoiceDocument => ({ ...doc, items: doc.items.map((item) => editFields(item, { description: item.description })) });
  const names = (doc: InvoiceDocument) => doc.items.map((item) => item.description);

  test("on an empty invoice they take the place of its empty line, and the currency of the table with them", () => {
    const next = withRows(empty(), read("Group,Hours,Amount for your hours,Currency\nClients,3,135,GBP\nTeam,4.75,213.75,GBP\n"), "en");
    expect(next.items.map(({ description, quantity, unit, unitPrice }) => [description, quantity, unit, unitPrice])).toEqual([["Clients", "3", "hours", "45"], ["Team", "4.75", "hours", "45"]]);
    expect(next.currency.code).toBe("GBP");
    // 135 + 213.75
    expect(computeTotals(next).total.toFixed(2)).toBe("348.75");
  });
  test("on the example they replace its lines, on every other document they come below", () => {
    const table = read("Item,Qty,Price\nOiling,2,10.50\n");
    const sample = openInvoice("2026-12-22");
    expect(names(withRows(sample, table, "en"))).toEqual(["Oiling"]);
    // Somebody who has written a line below the example keeps all of them.
    const own = written();
    expect(names(withRows({ ...sample, items: [...sample.items, own.items[0]] }, table, "en"))).toHaveLength(5);
    const more = withRows({ ...own, items: [...own.items, { ...own.items[0], id: "blank", description: "", details: "", unit: "", unitPrice: "" }] }, table, "en");
    expect(names(more)).toEqual([...names(own), "Oiling"]);
    // 438.50 + 21.00 = 459.50, and 23 % VAT as on the line before: 105.685, which is 105.69.
    expect(computeTotals(more).total.toFixed(2)).toBe("565.19");
    expect(new Set(more.items.map((item) => item.id)).size).toBe(4);
  });
  test("numbers are written the way the document writes them", () => {
    const sample = openInvoice("2026-12-22");
    const german = { ...sample, currency: { ...sample.currency, numberFormat: "dot-comma" as const } };
    const next = withRows(german, read("Item,Qty,Price\nA,1.125,1234.567\n"), "de");
    expect([next.items[0].quantity, next.items[0].unitPrice]).toEqual(["1,125", "1234,567"]);
    // 1.125 × 1234.567 = 1388.887875, and 23 % on 1388.89 are 319.4447.
    expect(computeTotals(next).total.toFixed(2)).toBe("1708.33");
  });
  test("a tax rate that is there already is used, another one is added, and none stays none", () => {
    const doc = empty({ taxes: [{ id: "a", name: "MwSt.", rate: "19" }] });
    const next = withRows(doc, read("Artikel;Preis;MwSt. %\nA;100,00;19\nB;100,00;7\nC;100,00;0\n"), "de");
    expect(next.taxes.map(({ name, rate }) => `${name} ${rate}`)).toEqual(["MwSt. 19", "MwSt. 7"]);
    expect(next.items.map((item) => item.taxIds.length)).toEqual([1, 1, 0]);
    // 300 + 19 + 7
    expect(computeTotals(next).total.toFixed(2)).toBe("326.00");
  });
  test("a document with prices keeps its currency", () => {
    const table = read("Item,Price,Currency\nA,1,USD\n");
    expect(currencyFrom(written(), table)).toEqual({ code: "USD", taken: false });
    expect(withRows(written(), table, "en").currency.code).toBe("EUR");
    expect(currencyFrom(openInvoice("2026-12-22"), table)).toEqual({ code: "USD", taken: true });
    expect(currencyFrom(written(), read("Item,Price,Currency\nA,1,EUR\n"))).toBeNull();
    expect(currencyFrom(empty(), read("Item,Price,Currency\nA,1,EUR\nB,1,USD\n"))).toEqual({ code: "", taken: false });
  });
  test("a sign beside the amounts is as good as a code, and a dollar may be that of the document", () => {
    const signed = (sign: string) => read(`Item,Price\nA,${sign}1.50\n`);
    const canadian = empty({ currency: currencySettingsFor("CAD") });
    expect(currencyFrom(canadian, signed("€"))).toEqual({ code: "EUR", taken: true });
    expect(currencyFrom(canadian, signed("$"))).toBeNull();
    expect(currencyFrom(canadian, signed("US$"))).toEqual({ code: "USD", taken: true });
    expect(currencyFrom(written(), signed("$"))).toEqual({ code: "USD", taken: false });
    expect(currencyFrom(written(), signed("€"))).toBeNull();
    expect(currencyFrom(empty(), read("Item,Price\nA,€1.50\nB,£2.50\n"))).toEqual({ code: "", taken: false });
  });
});
