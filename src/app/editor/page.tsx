import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorRoute, EditorSkeleton } from "./editor-route";

export const metadata: Metadata = {
  title: "Editor",
  robots: { index: false, follow: false },
};

export default function EditorPage() {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <EditorRoute />
    </Suspense>
  );
}
