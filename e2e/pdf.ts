// Reads PDFs and payment codes the way other people's programs do, in a page of its own.
import { readFileSync } from "node:fs";
import type { BrowserContext, Page } from "@playwright/test";

const HOME = "http://reader.test/";
const FILES: Record<string, string> = {
  "pdf.min.mjs": "node_modules/pdfjs-dist/build/pdf.min.mjs",
  "pdf.worker.min.mjs": "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "jsQR.js": "node_modules/jsqr/dist/jsQR.js",
};

interface Reader {
  read: (data: string) => Promise<{ pages: string[]; codes: string[]; title: string; links: string[] }>;
  code: (picture: string) => Promise<string>;
}

export async function openReader(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.route(`${HOME}**`, (route) => {
    const file = FILES[new URL(route.request().url()).pathname.slice(1)];
    return file ? route.fulfill({ contentType: "text/javascript", body: readFileSync(file) }) : route.fulfill({ contentType: "text/html", body: '<body style="margin:0;background:#8a8f98"></body>' });
  });
  await page.goto(HOME);
  await page.addScriptTag({ url: "/jsQR.js" });
  await page.addScriptTag({
    type: "module",
    content: `
      import * as pdfjs from "/pdf.min.mjs";
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const find = (canvas) => {
        const { data, width, height } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
        return window.jsQR(data, width, height)?.data ?? "";
      };
      /* Pieces in different fonts that touch each other are one word, the way every reader copies them. */
      const words = (items) => {
        let text = "";
        let last = null;
        for (const { str, transform, width } of items) {
          const [, , , , x, y] = transform;
          const touching = last && Math.abs(y - last.y) < 1 && Math.abs(x - last.end) < 0.8;
          text += (touching ? "" : " ") + str;
          if (width) last = { y, end: x + width };
        }
        return text.replace(/\\s+/g, " ").trim();
      };
      window.reader = {
        async read(data) {
          document.body.replaceChildren();
          const file = await pdfjs.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
          const result = { pages: [], codes: [], links: [], title: (await file.getMetadata()).info.Title ?? "" };
          for (let n = 1; n <= file.numPages; n += 1) {
            const page = await file.getPage(n);
            const viewport = page.getViewport({ scale: 1.6 });
            const canvas = document.createElement("canvas");
            Object.assign(canvas, { width: Math.round(viewport.width), height: Math.round(viewport.height) });
            canvas.style.cssText = "display:block;margin:0 0 12px";
            document.body.append(canvas);
            await page.render({ canvasContext: canvas.getContext("2d"), canvas, viewport }).promise;
            result.pages.push(words((await page.getTextContent()).items));
            result.codes.push(find(canvas));
            result.links.push(...(await page.getAnnotations()).flatMap((note) => note.url ?? []));
          }
          return result;
        },
        async code(picture) {
          const image = new Image();
          image.src = "data:image/png;base64," + picture;
          await image.decode();
          const canvas = document.createElement("canvas");
          Object.assign(canvas, { width: image.width + 80, height: image.height + 80 });
          const pen = canvas.getContext("2d");
          pen.fillStyle = "#fff";
          pen.fillRect(0, 0, canvas.width, canvas.height);
          pen.drawImage(image, 40, 40);
          return find(canvas);
        },
      };`,
  });
  await page.waitForFunction(() => "reader" in window);
  await page.setViewportSize({ width: 952, height: 1347 });
  return page;
}

/** The texts of each page, the payment codes, the title and the links of a PDF. Its pages stay on screen for a picture. */
export const readPdf = (reader: Page, bytes: Buffer) => reader.evaluate((data) => (window as unknown as { reader: Reader }).reader.read(data), bytes.toString("base64"));

/** What a banking app reads in a picture of a payment code. */
export const readCode = (reader: Page, picture: Buffer) => reader.evaluate((data) => (window as unknown as { reader: Reader }).reader.code(data), picture.toString("base64"));
