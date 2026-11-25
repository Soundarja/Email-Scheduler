"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Filter, RefreshCw, Search, Star, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { formatPill, stripHtml } from "@/lib/email-utils";
import type { Email } from "@/types";

type Kind = "scheduled" | "sent";
type FilterValue = "all" | "starred" | "failed";

function StatusPill({ email }: { email: Email }) {
  if (email.status === "scheduled" || email.status === "processing") {
    return (
      <span
        title={new Date(email.scheduled_at).toLocaleString()}
        className="flex shrink-0 items-center gap-1 rounded-full bg-[#fde8d4] px-2 py-0.5 text-[11px] font-medium text-[#c2410c]"
      >
        <Clock size={11} />
        {email.status === "processing" ? "Sending…" : formatPill(email.scheduled_at)}
      </span>
    );
  }
  if (email.status === "failed") {
    return (
      <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
        Failed
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
      Sent
    </span>
  );
}

export default function EmailList({ kind }: { kind: Kind }) {
  const router = useRouter();
  const { toast, refreshCounts } = useApp();
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const qRef = useRef("");

  const load = useCallback(
    async (query: string, silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ status: kind });
        if (query) params.set("q", query);
        setEmails(await api.get<Email[]>(`/api/emails?${params}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load emails");
      } finally {
        setLoading(false);
      }
    },
    [kind]
  );

  // Load on mount and when the search text changes (debounced)
  useEffect(() => {
    qRef.current = q;
    const t = setTimeout(() => load(q.trim()), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q, load]);

  // Light polling so statuses update without a manual refresh
  useEffect(() => {
    const t = setInterval(() => {
      load(qRef.current.trim(), true);
      refreshCounts();
    }, 10000);
    return () => clearInterval(t);
  }, [load, refreshCounts]);

  const filters: { value: FilterValue; label: string }[] = [
    { value: "all", label: "All" },
    { value: "starred", label: "Starred" },
    ...(kind === "sent" ? [{ value: "failed" as const, label: "Failed only" }] : []),
  ];

  const visible = useMemo(
    () =>
      emails.filter((e) =>
        filter === "starred" ? e.starred : filter === "failed" ? e.status === "failed" : true
      ),
    [emails, filter]
  );

  const toggleStar = async (email: Email) => {
    const next = !email.starred;
    setEmails((list) => list.map((x) => (x.id === email.id ? { ...x, starred: next } : x)));
    try {
      await api.patch(`/api/emails/${email.id}/star`, { starred: next });
    } catch {
      setEmails((list) => list.map((x) => (x.id === email.id ? { ...x, starred: !next } : x)));
      toast("Could not update star", "error");
    }
  };

  const remove = async (email: Email) => {
    if (!window.confirm("Delete this email? A scheduled email will not be sent.")) return;
    try {
      await api.del(`/api/emails/${email.id}`);
      setEmails((list) => list.filter((x) => x.id !== email.id));
      refreshCounts();
      toast("Email deleted", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete", "error");
    }
  };

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-3">
        <label className="flex flex-1 items-center gap-2 rounded-full bg-gray-100 px-4 py-2 text-sm">
          <Search size={16} className="text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent outline-none"
          />
        </label>

        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-label="Filter"
            className={`rounded-full p-2 hover:bg-gray-100 ${filter !== "all" ? "text-[#00a843]" : "text-gray-500"}`}
          >
            <Filter size={18} />
          </button>
          {filterOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setFilterOpen(false)} />
              <div className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                {filters.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => {
                      setFilter(f.value);
                      setFilterOpen(false);
                    }}
                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 ${
                      filter === f.value ? "font-semibold text-[#00a843]" : ""
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            load(q.trim());
            refreshCounts();
          }}
          aria-label="Refresh"
          className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
        >
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {error ? (
        <div className="py-16 text-center text-sm">
          <p className="text-red-600">{error}</p>
          <button onClick={() => load(q.trim())} className="mt-2 text-[#00a843] hover:underline">
            Try again
          </button>
        </div>
      ) : loading && emails.length === 0 ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-gray-100" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="py-20 text-center text-sm text-gray-400">
          {q || filter !== "all"
            ? "No emails match your search or filter."
            : kind === "scheduled"
              ? "No scheduled emails. Click Compose to schedule one."
              : "No sent emails yet."}
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {visible.map((email) => (
            <li
              key={email.id}
              onClick={() => router.push(`/dashboard/email/${email.id}`)}
              className="group flex cursor-pointer items-center gap-3 px-2 py-3 text-sm hover:bg-gray-50"
            >
              <span className="w-44 shrink-0 truncate">To: {email.to_email}</span>
              <StatusPill email={email} />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{email.subject}</span>
                <span className="text-gray-400"> - {stripHtml(email.body_html)}</span>
              </span>
              <button
                type="button"
                aria-label="Delete"
                onClick={(ev) => {
                  ev.stopPropagation();
                  remove(email);
                }}
                className="text-gray-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
              >
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                aria-label="Star"
                onClick={(ev) => {
                  ev.stopPropagation();
                  toggleStar(email);
                }}
              >
                <Star
                  size={16}
                  className={email.starred ? "fill-amber-400 text-amber-400" : "text-gray-300 hover:text-gray-500"}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}