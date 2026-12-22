import Link from "next/link";
import { FAQ } from "@/lib/faq";

const ASKED = ["free", "payment-code", "e-invoice", "phone"];

/** Where the data stays, the questions people ask first, and the way in. */
export function Closing() {
  return (
    <section id="privacy" className="closing" aria-labelledby="closing-title">
      <div className="wrap">
        <div className="closing-words">
          <h2 id="closing-title">Your numbers stay yours</h2>
          <p className="lead">There is no account and no server that could read along. Clients, prices and your logo are kept by this browser, on this device, and work without a connection too.</p>
          <p>What is only in one place can get lost, so the ledger reminds you to download a backup. It is one file, and it opens on any other computer.</p>
          <Link href="/editor/?new=invoice" className="btn btn-main">
            Write your first invoice
          </Link>
        </div>
        <div id="faq" className="closing-questions">
          {FAQ.filter(({ id }) => ASKED.includes(id)).map(({ id, q, a }) => (
            <details key={id}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <Link href="/faq/">All questions and answers</Link>
        </div>
      </div>
    </section>
  );
}
