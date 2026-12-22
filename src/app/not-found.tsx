import { LanguageMenu } from "./language";
import Link from "next/link";
export const metadata = {
  title: { absolute: "Page not found · InvoiceCraft" },
  robots: { index: false },
};
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center gap-5 px-5 py-20 text-center">
      <strong className="text-sm tracking-widest">404 · InvoiceCraft</strong>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <Link href="/" className="underline underline-offset-4">
        Home
      </Link>
      <div className="ld-missing">
        <LanguageMenu />
      </div>
    </main>
  );
}
