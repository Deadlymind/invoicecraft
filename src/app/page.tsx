import { Footer } from "@/shell/Footer";
import { Header } from "@/shell/Header";
import { Home } from "@/home/Home";
import { todayIso } from "@/lib/dates";

export default function HomePage() {
  return (
    <>
      <Header />
      <main id="content">
        <Home built={todayIso()} />
      </main>
      <Footer />
    </>
  );
}
