// Runs before `next dev` and `next build`: copies the fonts that go into the PDF from their npm packages
// to public/fonts. The PDF library reads WOFF files with one group of letters each. The pages themselves
// use the same families through next/font.
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "public/fonts");
const families = [
  { name: "besley", weights: [700], subsets: ["latin", "latin-ext"] },
  { name: "be-vietnam-pro", weights: [400, 500, 600], subsets: ["latin", "latin-ext", "vietnamese"] },
];

await mkdir(target, { recursive: true });
for (const { name, weights, subsets } of families) {
  const source = path.join(root, "node_modules/@fontsource", name);
  for (const weight of weights) {
    for (const subset of subsets) {
      const file = `${name}-${subset}-${weight}-normal.woff`;
      await copyFile(path.join(source, "files", file), path.join(target, file));
    }
  }
  // The licence travels with the files.
  await copyFile(path.join(source, "LICENSE"), path.join(target, `${name}-LICENSE.txt`));
}
