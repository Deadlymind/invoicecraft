import { findCurrency } from "./currencies";
import { toLatin } from "./digits";

/**
 * What the headings of a table mean, in the languages of the app. The other apps translate their headings, and
 * people write their own. This is a list to look words up in, not text that anybody reads.
 */

export type Role = "title" | "text" | "date" | "quantity" | "time" | "unit" | "price" | "discount" | "tax" | "total" | "currency";

/** The first words of a list are preferred when several columns fit. */
const WORDS: Record<Role, string> = {
  title: `item, line item, service, services, product, task, work, job, activity, article, name, title, what, feature, option, project, category, group, client, customer,
    leistung, artikel, produkt, position, bezeichnung, aufgabe, tätigkeit, arbeit, titel, projekt, gruppe, kunde, prestation, produit, désignation, libellé, ligne, tâche, nom, titre, projet, groupe,
    concepto, artículo, servicio, producto, tarea, nombre, título, proyecto, grupo, cliente, voce, articolo, servizio, prodotto, attività, nome, titolo, progetto, gruppo,
    artigo, serviço, produto, tarefa, projeto, projecto, dienst, taak, regel, naam, klant, groep, pozycja, usługa, towar, zadanie, nazwa, tytuł, grupa, klient,
    kalem, ürün, hizmet, görev, ad, adı, başlık, proje, grup, müşteri, позиция, наименование, услуга, товар, задача, название, проект, группа, клиент, позиція, найменування, послуга, завдання, назва, проєкт, група, клієнт,
    بند, البند, الصنف, الخدمة, المنتج, المهمة, الاسم, اسم, عنوان, العنوان, المشروع, المجموعة, العميل, مد, آئٹم, سروس, کام, نام, پروجیکٹ, گروپ, گاہک, मद, सेवा, उत्पाद, कार्य, नाम, शीर्षक, परियोजना, समूह, ग्राहक, আইটেম, সেবা, পণ্য, কাজ, নাম, শিরোনাম, প্রকল্প, গ্রুপ, গ্রাহক,
    layanan, jasa, produk, barang, tugas, nama, judul, proyek, kelompok, klien, pelanggan, mục, hạng mục, dịch vụ, sản phẩm, công việc, tên, tiêu đề, dự án, nhóm, khách hàng,
    品名, 品目, 項目, 明細, サービス, 商品, 作業, 名前, 名称, タイトル, プロジェクト, グループ, 顧客, 항목, 품목, 서비스, 제품, 상품, 작업, 이름, 제목, 프로젝트, 그룹, 고객, 项目, 服务, 产品, 任务, 标题, 分组, 客户`,
  text: `description, details, detail, note, notes, comment, comments, remark, remarks, beschreibung, notiz, bemerkung, anmerkung, kommentar, détail, détails, remarque, commentaire, descripción, detalle, detalles, nota, notas, comentario,
    descrizione, dettagli, commento, descrição, detalhes, omschrijving, beschrijving, opmerking, opis, szczegóły, uwagi, açıklama, ayrıntılar, описание, подробности, примечание, комментарий, опис, подробиці, примітка, коментар,
    الوصف, وصف, التفاصيل, ملاحظات, تفصیل, تفصیلات, विवरण, जानकारी, টীকা, বিবরণ, বিস্তারিত, deskripsi, keterangan, rincian, mô tả, chi tiết, ghi chú, 説明, 詳細, 品名・内容, 内容, 備考, 내역, 설명, 세부 정보, 비고, 说明, 描述, 详情, 备注`,
  date: `date, day, month, period, week, datum, tag, monat, zeitraum, woche, jour, mois, période, semaine, fecha, día, mes, periodo, semana, data, giorno, mese, settimana, dia, mês, período, dag, maand, periode, dzień, miesiąc, okres, tarih, gün, ay, dönem, дата, день, месяц, период, місяць, період,
    التاريخ, اليوم, الشهر, الفترة, تاریخ, مہینہ, तारीख, दिनांक, महीना, अवधि, তারিখ, মাস, tanggal, bulan, ngày, tháng, 日付, 期間, 月, 날짜, 기간, 日期, 月份`,
  quantity: `quantity, qty, units, pieces, pcs, count, menge, anzahl, stück, stueck, stk, stückzahl, quantité, qté, nombre, cantidad, cant, unidades, quantità, qtà, pezzi, quantidade, qtd, qtde, aantal, hoeveelheid, stuks, ilość, liczba, szt, miktar, adet, количество, кол во, шт, кількість, к сть,
    الكمية, كمية, العدد, عدد, مقدار, تعداد, मात्रा, संख्या, পরিমাণ, সংখ্যা, kuantitas, jml, banyaknya, số lượng, sl, 数量, 個数, 件数, 수량, 개수`,
  time: `hours, hour, hrs, days, time, duration, hours worked, total hours, billable hours, stunden, std, tage, dauer, zeit, heures, jours, durée, horas, duración, días, ore, durata, giorni, duração, dias, uren, duur, dagen, godziny, czas, dni, saat, süre, часы, время, дни, години, час, дні, الساعات, ساعات, المدة, الأيام, گھنٹے, دورانیہ, دن, घंटे, दिन, ঘণ্টা, ঘন্টা, দিন, jam, durasi, hari, số giờ, giờ, 時間, 日数, 시간, 일수, 时长, 小时, 工时, 天数`,
  unit: `unit, einheit, unité, unidad, unità, unidade, eenheid, jedn, jednostka, birim, ед, единица, од, одиниця, الوحدة, وحدة, اکائی, इकाई, একক, satuan, đơn vị, đơn vị tính, 単位, 단위, 单位`,
  price: `price, unit price, rate, hourly rate, daily rate, day rate, cost, unit cost, each, fee, preis, einzelpreis, stückpreis, einheitspreis, nettopreis, bruttopreis, stundensatz, tagessatz, satz, kosten, ep, prix, prix unitaire, pu, p u, taux horaire, tarif, precio, precio unitario, tarifa, coste, prezzo, prezzo unitario, tariffa, costo, preço, preço unitário, valor unitário, custo,
    prijs, stukprijs, eenheidsprijs, tarief, uurtarief, cena, cena jednostkowa, stawka, stawka godzinowa, fiyat, birim fiyat, birim fiyatı, ücret, saat ücreti, цена, цена за единицу, ставка, тариф, ціна, ціна за одиницю, السعر, سعر, سعر الوحدة, الأجرة, قیمت, نرخ, कीमत, मूल्य, दर, দাম, মূল্য, দর, harga, harga satuan, đơn giá, giá, 単価, 価格, 料金, 단가, 가격, 요금, 单价, 价格, 费率`,
  discount: `discount, rebate, rabatt, remise, descuento, sconto, desconto, korting, rabat, indirim, iskonto, скидка, знижка, الخصم, خصم, رعایت, छूट, ছাড়, diskon, giảm giá, chiết khấu, 割引, 値引, 할인, 折扣`,
  tax: `vat, tax, gst, hst, vat rate, tax rate, steuer, steuersatz, mwst, ust, mehrwertsteuer, umsatzsteuer, tva, taxe, iva, impuesto, imposta, aliquota, imposto, btw, belasting, podatek, kdv, vergi, ндс, налог, пдв, податок, الضريبة, ضريبة, ٹیکس, कर, जीएसटी, কর, ভ্যাট, pajak, ppn, thuế, thuế suất, vat суми, 消費税, 税, 税率, 세금, 부가세, 부가가치세, 税费, 增值税`,
  total: `total, line total, amount, sum, subtotal, value, total price, total cost, extended price, amount for your hours, gesamt, betrag, gesamtbetrag, gesamtpreis, nettobetrag, bruttobetrag, summe, wert, gp, montant, somme, importe, monto, importo, totale, imponibile, valor, valor total, montante, bedrag, totaal, totaalprijs, kwota, wartość, razem, suma, tutar, tutarı, toplam, сумма, итого, стоимость, сума, разом, вартість,
    المبلغ, مبلغ, مبلغ ساعاتك, الإجمالي, المجموع, القيمة, رقم, کل, राशि, कुल, টাকার পরিমাণ, মোট, অর্থ, nilai, jumlah, total harga, thành tiền, tổng cộng, tổng, số tiền, 金額, 合計, 小計, 금액, 합계, 金额, 合计, 总计, 小计`,
  currency: `currency, währung, devise, monnaie, moneda, divisa, valuta, moeda, waluta, para birimi, валюта, العملة, کرنسی, मुद्रा, মুদ্রা, mata uang, tiền tệ, 通貨, 통화, 货币, 币种`,
};
/** A column that ends in one of these holds names for things, such as "Item no." or "Customer ID". */
const KEYS = "no, nr, number, id, sku, code, ref, index, phone, email, mail, zip, year, nummer, numéro, número, numero, номер, رقم الصنف";
/** Words for a length of time that are no unit, so that nobody reads "3 duration" on an invoice. */
const LENGTHS = "time, duration, dauer, zeit, durée, duración, durata, duração, duur, czas, süre, время, час, المدة, دورانیہ, durasi";
/** "Number of hours" are hours, and "Amount of units" are units. */
const COUNTED = "no, nr, number, amount, count, quantity, qty";
/** Rows that only repeat what the invoice adds up by itself. */
const SUMS = `total, subtotal, sub total, sum, grand total, net total, total net, net amount, amount due, balance due, balance, estimated total, total due, gesamt, summe, zwischensumme, gesamtsumme, gesamtbetrag, endbetrag, endsumme, sous total, total général, net à payer, somme, total a pagar, importe total, totale, subtotale, totale generale, total geral, totaal, subtotaal, eindtotaal, razem, suma, suma częściowa, do zapłaty, toplam, ara toplam, genel toplam,
  итого, всего, подытог, к оплате, сумма, разом, усього, всього, проміжний підсумок, до сплати, الإجمالي, المجموع, المجموع الفرعي, کل, میزان, ذیلی میزان, कुल, योग, उप योग, कुल योग, মোট, উপমোট, সর্বমোট, jumlah, total keseluruhan, tổng cộng, tổng, tạm tính, 合計, 小計, 総計, 합계, 소계, 총계, 合计, 小计, 总计`;
/** Where the first part of a heading ends: "Amount for your hours", "Preis pro Stück", "Montant de vos heures". */
const SMALL = "for, per, of, in, from, pro, für, je, der, des, di, de, del, delle, do, das, da, du, d, voor, van, za, за, на, untuk, cho, par, por, pour, à, a";
const TAXED = "gross, incl, including, inclusive, with, inkl, inklusive, brutto, bruttopreis, bruttobetrag, ttc, lordo, bruto, inclusief, incluido, incluida, con, avec, mit";
const UNTAXED = "net, excl, excluding, exclusive, ex, before, without, plus, exkl, exklusive, zzgl, ohne, netto, ht, hors, sans, neto, sin, senza, sem, exclusief, zonder, bez, без";
const AMOUNTS = "amount, value, betrag, montant, importe, importo, valor, bedrag, kwota, tutar, tutarı, сумма, сума, مبلغ, رقم, राशि, jumlah, nilai, tiền, 金額, 額, 금액, 金额, 额";

/** Small letters without accents and signs, so that "Qté." and "qte" are one word. */
export const plain = (text: string): string =>
  toLatin(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const listOf = (words: string): string[] => words.split(",").map(plain).filter(Boolean);
const setOf = (words: string): ReadonlySet<string> => new Set(listOf(words));

export interface Meaning {
  role: Role | "taxAmount";
  /** 3 when the heading is one of the words, 2 for its first part, 1 when it only ends in one. */
  sure: number;
  /** The place in the list of words. */
  order: number;
  /** The amounts below it include tax. */
  gross: boolean;
}

/** Whether a heading of hours or days is also what stands behind the number on the paper. */
export const isUnit = (heading: string): boolean => lists().words.get(plain(heading))?.role === "time" && !lists().lengths.has(plain(heading)) && !plain(heading).includes(" ");

let known: { words: Map<string, { role: Role; order: number }>; sums: ReadonlySet<string>; keys: ReadonlySet<string>; small: ReadonlySet<string>; taxed: ReadonlySet<string>; untaxed: ReadonlySet<string>; amounts: ReadonlySet<string>; tax: ReadonlySet<string>; lengths: ReadonlySet<string>; counted: ReadonlySet<string> } | null = null;
function lists() {
  if (known) return known;
  const words = new Map<string, { role: Role; order: number }>();
  for (const role of Object.keys(WORDS) as Role[]) {
    listOf(WORDS[role]).forEach((word, order) => {
      if (!words.has(word)) words.set(word, { role, order });
    });
  }
  known = { words, sums: setOf(SUMS), keys: setOf(KEYS), small: setOf(SMALL), taxed: setOf(TAXED), untaxed: setOf(UNTAXED), amounts: setOf(AMOUNTS), tax: setOf(WORDS.tax), lengths: setOf(LENGTHS), counted: setOf(COUNTED) };
  return known;
}

/** Chinese, Japanese and Korean headings are written without spaces, so their last letters are the word. */
const DENSE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u1100-\u11ff]/;

/** What a heading says about its column, or null when it says nothing that is known here. */
export function meaningOf(heading: string): Meaning | null {
  const { words, keys, small, taxed, untaxed, amounts, tax, counted } = lists();
  // "Price/h" is a price per hour, and "Amount EUR" is an amount.
  heading = heading
    .replace(/\//g, " per ")
    .replace(/[A-Z]{0,3}\p{Sc}/gu, " ")
    .replace(/\b[A-Z]{3}\b/g, (code) => (findCurrency(code) ? " " : code));
  // "Price (EUR)" is a price. What the brackets say about tax still counts.
  const all = plain(heading).split(" ").filter((word) => word && !/^\p{N}+$/u.test(word));
  if (!all.length) return null;
  const whole = all.join(" ");
  const gross = all.some((word) => taxed.has(word));
  const exact = words.get(whole);
  if (exact && !(gross && exact.role === "tax")) return { ...exact, role: exact.role === "price" && heading.includes("%") ? "tax" : exact.role, sure: 3, gross };

  const inside = plain(heading.replace(/[([{].*?[)\]}]/g, " ")).split(" ").filter((word) => word && !/^\p{N}+$/u.test(word));
  const about = gross || all.some((word) => untaxed.has(word));
  if (!about && (inside.length ? inside : all).some((word) => tax.has(word))) return { role: all.some((word) => amounts.has(word)) ? "taxAmount" : "tax", sure: 2, order: 0, gross: false };
  // Without the words on tax, "Total excl. VAT" is a total, and a bare "Net" is one, too.
  const rest = (inside.length ? inside : all).filter((word) => !(about && (taxed.has(word) || untaxed.has(word) || tax.has(word))));
  if (!rest.length) return about ? { role: "total", sure: 2, order: 0, gross } : null;
  if (keys.has(rest[rest.length - 1])) return null;

  const cut = rest.findIndex((word, i) => i > 0 && small.has(word));
  const head = cut > 0 ? rest.slice(0, cut) : rest;
  const of = rest[cut] === "of" && counted.has(head.join(" ")) ? words.get(rest.slice(cut + 1).join(" ")) : undefined;
  if (of?.role === "time" || of?.role === "quantity") return { ...of, sure: 3, gross };
  const first = words.get(head.join(" "));
  if (first) return { ...first, sure: 2, gross };
  // The last word of a group of words says what it is: "Item price" is a price.
  for (let i = 1; i < head.length; i += 1) {
    const end = words.get(head.slice(i).join(" "));
    if (end) return { ...end, sure: 1, gross };
  }
  const last = head[head.length - 1];
  if (DENSE.test(last)) {
    for (let i = 1; i < last.length; i += 1) {
      const end = words.get(last.slice(i));
      if (end) return { ...end, sure: 1, gross };
    }
  }
  return null;
}

/** Whether a row with this name is a sum, or the tax. "VAT 19 %" is one, "Total makeover" with a price is none. */
export function namesSum(name: string, priced: boolean): boolean {
  const { sums, tax } = lists();
  const said = plain(name).split(" ").filter((word) => word && !/^\p{N}+$/u.test(word));
  const whole = said.join(" ");
  if (!whole) return false;
  if (sums.has(whole) || tax.has(whole)) return true;
  return !priced && (sums.has(said[0]) || sums.has(said[said.length - 1]) || tax.has(said[0]));
}
