import { appManifest } from "@/kit/manifest";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("invoicecraft", {
    description: SITE.description,
    themeColor: "#f9dccd",
    backgroundColor: "#f9dccd",
    shortcuts: [
      { name: "New invoice", url: "/editor/?new=invoice" },
      { name: "New quotation", url: "/editor/?new=quote" },
    ],
  });
}
