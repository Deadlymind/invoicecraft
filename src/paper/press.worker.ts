// Makes the PDF beside the page, so that the page never stands still meanwhile.
import { type PrintJob, print } from "./press";

export type Order = { id: number; job: PrintJob };
export type Delivery = { id: number; file: Blob } | { id: number; problem: string };

self.addEventListener("message", ({ data: { id, job } }: MessageEvent<Order>) => {
  print(job).then(
    (file) => self.postMessage({ id, file } satisfies Delivery),
    (error) => self.postMessage({ id, problem: String(error) } satisfies Delivery),
  );
});
