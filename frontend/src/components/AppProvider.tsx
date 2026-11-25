"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Counts, User } from "@/types";

type ToastType = "info" | "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface AppContextValue {
  user: User;
  counts: Counts;
  refreshCounts: () => Promise<void>;
  toast: (message: string, type?: ToastType) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

const TOAST_STYLES: Record<ToastType, string> = {
  info: "bg-gray-900 text-white",
  success: "bg-[#00a843] text-white",
  error: "bg-red-600 text-white",
};

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [counts, setCounts] = useState<Counts>({ scheduled: 0, sent: 0 });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list, { id, message, type }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4000);
  }, []);

  const refreshCounts = useCallback(async () => {
    try {
      setCounts(await api.get<Counts>("/api/emails/counts"));
    } catch {}
  }, []);

  // Auth guard
  useEffect(() => {
    api
      .get<User>("/auth/me")
      .then((u) => {
        setUser(u);
        refreshCounts();
      })
      .catch(() => router.replace("/login"));
  }, [router, refreshCounts]);

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-gray-500">
        Loading…
      </div>
    );
  }

  return (
    <AppContext.Provider value={{ user, counts, refreshCounts, toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2" role="status">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-lg px-4 py-2.5 text-sm shadow-lg ${TOAST_STYLES[t.type]}`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}