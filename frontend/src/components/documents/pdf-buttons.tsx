"use client";

import { Download, Eye } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage, openFile } from "@/lib/api";

export function PdfButtons({ url, filename, label = "PDF" }: { url: string; filename: string; label?: string }) {
  const [busy, setBusy] = useState<"view" | "download" | null>(null);
  const run = async (mode: "view" | "download") => {
    setBusy(mode);
    try {
      await openFile(url, mode === "download" ? { download: true, filename, params: { download: 1 } } : {});
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => run("view")} loading={busy === "view"}><Eye /> Preview {label}</Button>
      <Button variant="outline" size="sm" onClick={() => run("download")} loading={busy === "download"} aria-label={`Download ${label}`}><Download /></Button>
    </>
  );
}
