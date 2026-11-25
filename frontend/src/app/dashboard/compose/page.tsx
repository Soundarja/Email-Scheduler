"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import {
  AlignCenter, AlignLeft, ArrowLeft, Bold, Clock, Italic, List, ListOrdered,
  Quote, Redo2, Strikethrough, Underline as UnderlineIcon, Undo2, Upload, X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { extractEmails, toLocalInput } from "@/lib/email-utils";
import type { Sender } from "@/types";

function ToolButton({
  onClick, active, label, children,
}: { onClick: () => void; active?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded p-1.5 hover:bg-gray-200 ${active ? "bg-gray-200 text-black" : "text-gray-500"}`}
    >
      {children}
    </button>
  );
}

export default function ComposePage() {
  const router = useRouter();
  const { toast, refreshCounts } = useApp();

  const [senders, setSenders] = useState<Sender[]>([]);
  const [senderId, setSenderId] = useState<number | null>(null);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [toInput, setToInput] = useState("");
  const [subject, setSubject] = useState("");
  const [delay, setDelay] = useState("");
  const [hourly, setHourly] = useState("");
  const [startAt, setStartAt] = useState<Date | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  const [laterValue, setLaterValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [StarterKit, Underline, TextAlign.configure({ types: ["paragraph", "heading"] })],
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class:
          "min-h-[280px] px-4 py-3 text-sm outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-4 [&_blockquote]:border-gray-300 [&_blockquote]:pl-3 [&_blockquote]:text-gray-500",
      },
    },
  });

  useEffect(() => {
    api
      .get<Sender[]>("/api/senders")
      .then((list) => {
        setSenders(list);
        if (list[0]) setSenderId(list[0].id);
      })
      .catch(() => toast("Could not load senders", "error"));
  }, [toast]);

  const addRecipients = (text: string) => {
    const found = extractEmails(text);
    if (found.length === 0) return 0;
    setRecipients((prev) => [...new Set([...prev, ...found])]);
    return found.length;
  };

  const commitInput = () => {
    if (!toInput.trim()) return;
    if (addRecipients(toInput) === 0) {
      toast("That doesn't look like an email address", "error");
      return;
    }
    setToInput("");
  };

  const onToKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (["Enter", ",", " ", ";"].includes(e.key)) {
      e.preventDefault();
      commitInput();
    } else if (e.key === "Backspace" && !toInput) {
      setRecipients((prev) => prev.slice(0, -1));
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const found = extractEmails(await file.text());
    if (found.length === 0) {
      toast("No email addresses found in that file", "error");
    } else {
      setRecipients((prev) => [...new Set([...prev, ...found])]);
      toast(`${found.length} email address${found.length === 1 ? "" : "es"} detected`, "success");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const quickPick = (hour?: number) => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    if (hour !== undefined) d.setHours(hour, 0, 0, 0);
    setLaterValue(toLocalInput(d));
  };

  const confirmLater = () => {
    const d = new Date(laterValue);
    if (!laterValue || Number.isNaN(d.getTime())) {
      toast("Pick a date and time", "error");
      return;
    }
    setStartAt(d);
    setLaterOpen(false);
    toast(`Will start sending ${d.toLocaleString()}`, "info");
  };

  const cancelLater = () => {
    setStartAt(null);
    setLaterValue("");
    setLaterOpen(false);
  };

  const submit = async () => {
    if (!senderId) return toast("Choose a sender", "error");
    if (recipients.length === 0) return toast("Add at least one recipient", "error");
    if (!subject.trim()) return toast("Enter a subject", "error");
    if (!editor || editor.isEmpty) return toast("Write the email body", "error");

    const delaySeconds = delay === "" ? 2 : Number(delay);
    if (Number.isNaN(delaySeconds) || delaySeconds < 0) return toast("Delay must be 0 or more seconds", "error");
    const hourlyLimit = hourly === "" ? undefined : Number(hourly);
    if (hourlyLimit !== undefined && (!Number.isInteger(hourlyLimit) || hourlyLimit < 1)) {
      return toast("Hourly limit must be a whole number of 1 or more", "error");
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ scheduled: number }>("/api/emails/schedule", {
        senderId,
        recipients,
        subject: subject.trim(),
        bodyHtml: editor.getHTML(),
        startAt: startAt?.toISOString(),
        delaySeconds,
        hourlyLimit,
      });
      toast(`Scheduled ${res.scheduled} email${res.scheduled === 1 ? "" : "s"}`, "success");
      await refreshCounts();
      router.push("/dashboard/scheduled");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not schedule emails", "error");
      setSubmitting(false);
    }
  };

  const shown = expanded ? recipients : recipients.slice(0, 3);
  const hidden = recipients.length - shown.length;

  return (
    <div className="min-h-screen bg-white">
      <div className="flex items-center gap-3 px-6 py-4">
        <Link href="/dashboard/scheduled" aria-label="Back" className="rounded-full p-1 hover:bg-gray-100">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="flex-1 text-xl">Compose New Email</h1>

        <div className="relative">
          <button
            type="button"
            aria-label="Send later"
            onClick={() => setLaterOpen((v) => !v)}
            className={`rounded-full p-2 hover:bg-gray-100 ${startAt ? "text-[#00a843]" : "text-gray-500"}`}
          >
            <Clock size={18} />
          </button>
          {laterOpen && (
            <div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-gray-200 bg-white p-4 shadow-lg">
              <p className="mb-3 text-sm font-semibold">Send Later</p>
              <input
                type="datetime-local"
                value={laterValue}
                onChange={(e) => setLaterValue(e.target.value)}
                className="mb-3 w-full border-b border-gray-200 pb-1 text-xs outline-none"
              />
              <div className="space-y-2 text-xs">
                <button type="button" onClick={() => quickPick()} className="block w-full text-left hover:text-[#00a843]">Tomorrow</button>
                <button type="button" onClick={() => quickPick(10)} className="block w-full text-left hover:text-[#00a843]">Tomorrow, 10:00 AM</button>
                <button type="button" onClick={() => quickPick(11)} className="block w-full text-left hover:text-[#00a843]">Tomorrow, 11:00 AM</button>
                <button type="button" onClick={() => quickPick(15)} className="block w-full text-left hover:text-[#00a843]">Tomorrow, 3:00 PM</button>
              </div>
              <div className="mt-4 flex items-center justify-end gap-3 text-xs">
                <button type="button" onClick={cancelLater}>Cancel</button>
                <button
                  type="button"
                  onClick={confirmLater}
                  className="rounded-full border border-[#00a843] px-4 py-1 text-[#00a843] hover:bg-green-50"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="rounded-full border border-[#00a843] px-5 py-1.5 text-xs font-medium text-[#00a843] hover:bg-green-50 disabled:opacity-60"
        >
          {submitting ? "Scheduling…" : startAt ? "Send Later" : "Send"}
        </button>
      </div>

      <div className="mx-auto max-w-4xl space-y-4 px-6 pb-12 text-sm">
        <div className="flex items-center gap-4">
          <span className="w-16 text-xs">From</span>
          <select
            value={senderId ?? ""}
            onChange={(e) => setSenderId(Number(e.target.value))}
            className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs outline-none"
          >
            {senders.map((s) => (
              <option key={s.id} value={s.id}>{s.email}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 border-b border-gray-200 pb-2">
          <span className="w-16 text-xs">To</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {shown.map((r) => (
              <span key={r} className="flex items-center gap-1 rounded-full border border-[#00a843] bg-[#e6f5ec] px-2 py-0.5 text-xs">
                {r}
                <button type="button" aria-label={`Remove ${r}`} onClick={() => setRecipients((p) => p.filter((x) => x !== r))}>
                  <X size={11} />
                </button>
              </span>
            ))}
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="rounded-full border border-[#00a843] bg-[#e6f5ec] px-2 py-0.5 text-xs"
              >
                +{hidden}
              </button>
            )}
            <input
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              onKeyDown={onToKey}
              onBlur={commitInput}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (extractEmails(text).length > 1) {
                  e.preventDefault();
                  addRecipients(text);
                }
              }}
              placeholder={recipients.length ? "" : "recipient@example.com"}
              className="min-w-[140px] flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          {recipients.length > 0 && (
            <span className="shrink-0 text-xs text-gray-500">
              {recipients.length} recipient{recipients.length === 1 ? "" : "s"}
            </span>
          )}
          <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex shrink-0 items-center gap-1 text-xs font-medium text-[#00a843]"
          >
            <Upload size={14} /> Upload List
          </button>
        </div>

        <div className="flex items-center gap-4 border-b border-gray-200 pb-2">
          <span className="w-16 text-xs">Subject</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="flex-1 bg-transparent text-xs outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <label className="flex items-center gap-2">
            Delay between 2 emails (sec)
            <input
              type="number" min={0} value={delay} onChange={(e) => setDelay(e.target.value)} placeholder="2"
              className="w-16 rounded-md border border-gray-200 px-2 py-1.5 outline-none"
            />
          </label>
          <label className="flex items-center gap-2">
            Hourly Limit
            <input
              type="number" min={1} value={hourly} onChange={(e) => setHourly(e.target.value)} placeholder="default"
              className="w-20 rounded-md border border-gray-200 px-2 py-1.5 outline-none"
            />
          </label>
        </div>

        <div className="rounded-lg bg-gray-50">
          <div className="relative">
            {editor?.isEmpty && (
              <span className="pointer-events-none absolute left-4 top-3 text-sm text-gray-400">Type Your Reply…</span>
            )}
            <EditorContent editor={editor} />
          </div>
          {editor && (
            <div className="m-2 flex flex-wrap items-center gap-0.5 rounded-full bg-white px-3 py-1">
              <ToolButton label="Undo" onClick={() => editor.chain().focus().undo().run()}><Undo2 size={15} /></ToolButton>
              <ToolButton label="Redo" onClick={() => editor.chain().focus().redo().run()}><Redo2 size={15} /></ToolButton>
              <span className="mx-1 h-4 w-px bg-gray-200" />
              <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></ToolButton>
              <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></ToolButton>
              <ToolButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={15} /></ToolButton>
              <span className="mx-1 h-4 w-px bg-gray-200" />
              <ToolButton label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}><AlignLeft size={15} /></ToolButton>
              <ToolButton label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}><AlignCenter size={15} /></ToolButton>
              <span className="mx-1 h-4 w-px bg-gray-200" />
              <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={15} /></ToolButton>
              <ToolButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={15} /></ToolButton>
              <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={15} /></ToolButton>
              <ToolButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></ToolButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}