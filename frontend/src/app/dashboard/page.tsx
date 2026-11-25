"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";

// The backend redirects here after Google login and after Slack OAuth.
export default function DashboardIndex() {
  const router = useRouter();
  const { toast } = useApp();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const slack = new URLSearchParams(window.location.search).get("slack");
    if (slack === "connected") toast("Slack connected", "success");
    if (slack === "error") toast("Slack connection failed. Please try again.", "error");
    router.replace("/dashboard/scheduled");
  }, [router, toast]);

  return null;
}