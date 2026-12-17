import { renderToFile } from "@react-pdf/renderer";
import os from "node:os";
import path from "node:path";
import { DocumentPdf, registerPdfFonts } from "../src/components/document/pdf-templates";
import { sampleDocument } from "../src/lib/defaults";
import { buildDocView } from "../src/lib/view-model";

const out = process.argv[2] ?? os.tmpdir();
registerPdfFonts(path.resolve("public/fonts"));
async function main() {
for (const tpl of ["modern", "classic", "minimal"] as const) {
  const doc = sampleDocument(tpl, tpl === "classic" ? "#7c2d12" : "#4f46e5");
  const base = doc.items;
  doc.items = Array.from({ length: 45 }, (_, i) => ({ ...base[i % 3], id: `x${i}`, description: `${base[i % 3].description} #${i + 1}` }));
  doc.taxes.push({ id: "t2", name: "Łódź levy", rate: "2" });
  doc.items[2].taxIds = ["t1", "t2"];
  doc.notes = "Thank you! Zażółć gęślą jaźń — €£¥₹ — Привет.";
  const view = buildDocView(doc);
  await renderToFile(<DocumentPdf view={view} logo={null} />, path.join(out, `test-${tpl}.pdf`));
  console.log("rendered", path.join(out, `test-${tpl}.pdf`), view.total);
}
}
main();
