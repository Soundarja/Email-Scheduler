"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Star, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { formatFull } from "@/lib/email-utils";
import type { Email } from "@/types";

export default function EmailDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast, refreshCounts } = useApp();
  const [email, setEmail] = useState<Email | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Email>(`/api/emails/${id}`)
      .then(setEmail)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load email"));
  }, [id]);

  const toggleStar = async () => {
    if (!email) return;
    const next = !email.starred;
    setEmail({ ...email, starred: next });
    try {
      await api.patch(`/api/emails/${email.id}/star`, { starred: next });
    } catch {
      setEmail({ ...email, starred: !next });
      toast("Could not update star", "error");
    }
  };

  const remove = async () => {
    if (!email || !window.confirm("Delete this email? A scheduled email will not be sent.")) return;
    try {
      await api.del(`/api/emails/${email.id}`);
      await refreshCounts();
      toast("Email deleted", "success");
      router.back();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete", "error");
    }
  };

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (!email) return <p className="p-8 text-sm text-gray-500">Loading…</p>;

  const isScheduled = email.status === "scheduled" || email.status === "processing";

  return (
    <div className="min-h-screen bg-white">
      <div className="flex items-center gap-3 px-6 py-4">
        <button onClick={() => router.back()} aria-label="Back" className="rounded-full p-1 hover:bg-gray-100">
          <ArrowLeft size={20} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{email.subject}</h1>
        <button onClick={toggleStar} aria-label="Star">
          <Star size={18} className={email.starred ? "fill-amber-400 text-amber-400" : "text-gray-400"} />
        </button>
        <button onClick={remove} aria-label="Delete" className="text-gray-400 hover:text-red-600">
          <Trash2 size={18} />
        </button>
      </div>

      <div className="mx-auto max-w-3xl px-6 pb-12">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#00a843] text-sm font-medium text-white">
            {(email.sender_email ?? "?").charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate">
              <span className="font-semibold">From:</span> {email.sender_email}
            </p>
            <p className="truncate text-xs text-gray-500">to {email.to_email}</p>
          </div>
          <div className="text-right text-xs text-gray-500">
            {isScheduled
              ? `Scheduled for ${formatFull(email.scheduled_at)}`
              : email.sent_at
                ? `Sent ${formatFull(email.sent_at)}`
                : ""}
            <p
              className={`mt-1 font-medium capitalize ${
                email.status === "failed" ? "text-red-600" : "text-gray-700"
              }`}
            >
              {email.status}
            </p>
          </div>
        </div>

        {email.error && (
          <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Error: {email.error}</p>
        )}

        {/* sandboxed iframe: the email's HTML can't run scripts or touch the app */}
        <iframe
          title="Email body"
          sandbox=""
          srcDoc={email.body_html}
          className="min-h-[420px] w-full rounded-lg border border-gray-100"
        />

        {email.preview_url && (
          <a
            href={email.preview_url}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1 text-xs text-[#00a843] hover:underline"
          >
            <ExternalLink size={12} /> View on Ethereal
          </a>
        )}
      </div>
    </div>
  );
}