"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { API_URL, api } from "@/lib/api";

type Mode = "login" | "signup";

function GoogleLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="red" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="blue" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="yellow" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="green" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The backend sends us back here with ?error=auth_failed if Google login fails
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "auth_failed") {
      setMessage("Google sign-in failed. Please try again.");
    }
  }, []);

  // Full page navigation (not fetch): the login flow leaves our site and comes back
  const loginWithGoogle = () => {
    window.location.href = `${API_URL}/auth/google`;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      await api.post(mode === "login" ? "/auth/login" : "/auth/register", { email, password });
      router.replace("/dashboard"); // the backend has set the login cookie
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === "login" ? "signup" : "login"));
    setMessage(null);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-[330px] rounded-xl border border-gray-200 p-8">
        <h1 className="mb-6 text-center text-2xl font-bold">
          {mode === "login" ? "Login" : "Create account"}
        </h1>

        <button
          type="button"
          onClick={loginWithGoogle}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e6f5ec] py-2.5 text-xs font-medium hover:bg-[#d7efe0]"
        >
          <GoogleLogo />
          Login with Google
        </button>

        <div className="my-4 flex items-center gap-3 text-[10px] text-gray-400">
          <span className="h-px flex-1 bg-gray-200" />
          or sign up through email
          <span className="h-px flex-1 bg-gray-200" />
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email ID"
            className="w-full rounded-lg bg-gray-100 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[#00a843]/30"
          />
          <input
            type="password"
            required
            minLength={mode === "signup" ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "signup" ? "Password (min 8 characters)" : "Password"}
            className="w-full rounded-lg bg-gray-100 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-[#00a843]/30"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#00a843] py-2.5 text-xs font-medium text-white hover:bg-[#009a3d] disabled:opacity-60"
          >
            {submitting ? "Please wait…" : mode === "login" ? "Login" : "Create account"}
          </button>
        </form>

        <button
          type="button"
          onClick={toggleMode}
          className="mt-4 w-full text-center text-xs text-gray-500 hover:text-gray-800"
        >
          {mode === "login" ? "New here? Create an account" : "Already have an account? Login"}
        </button>

        {message && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}