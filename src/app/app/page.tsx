import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = {
  title: "My documents",
  robots: { index: false, follow: false },
};

export default function AppPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader variant="app" />
      <Dashboard />
    </div>
  );
}
