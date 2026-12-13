"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiDelete, apiGet, errorMessage, http, openFile } from "@/lib/api";
import { datetime } from "@/lib/format";
import type { Attachment } from "@/lib/types";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt";

function size(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Files are stored privately on the server and streamed only to authorised users. */
export function AttachmentsCard({ type, id, canManage }: { type: string; id: string; canManage: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const key = ["attachments", type, id];
  const { data } = useQuery({ queryKey: key, queryFn: () => apiGet<{ data: Attachment[] }>(`/attachments/${type}/${id}`).then((r) => r.data) });

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return http.post(`/attachments/${type}/${id}`, form, { headers: { "Content-Type": "multipart/form-data" } });
    },
    onSuccess: () => { toast.success("File uploaded."); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (attachmentId: string) => apiDelete(`/attachments/${attachmentId}`),
    onSuccess: () => { toast.success("File removed."); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Paperclip className="size-4 text-slate-400" /> Attachments</CardTitle>
        {canManage && (
          <>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  if (f.size > 10 * 1024 * 1024) toast.error("Files must be 10 MB or smaller.");
                  else upload.mutate(f);
                }
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="outline" onClick={() => input.current?.click()} loading={upload.isPending}><Upload /> Upload</Button>
          </>
        )}
      </CardHeader>
      <CardContent className="py-2">
        {(data ?? []).length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">No files attached{canManage ? " (PDF, images, Office documents up to 10 MB)" : ""}.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data?.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <FileText className="size-4 shrink-0 text-slate-400" />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => openFile(`/attachments/${a.id}/download`, { download: true, filename: a.original_name }).catch((e) => toast.error(errorMessage(e)))}
                >
                  <span className="block truncate text-sm text-teal-800 hover:underline">{a.original_name}</span>
                  <span className="text-xs text-slate-500">{size(a.size)} · {a.uploader?.name ?? "—"} · {datetime(a.created_at)}</span>
                </button>
                {canManage && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${a.original_name}`}
                    onClick={() => { if (window.confirm(`Remove ${a.original_name}?`)) remove.mutate(a.id); }}
                  >
                    <Trash2 className="text-slate-400" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
