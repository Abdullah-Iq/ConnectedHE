"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";

type LoginResponse = { accessToken: string; user: { role: "AGENT" | "UNIVERSITY" | "SUPER_ADMIN" } };

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await api<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      localStorage.setItem("connectedhe_token", result.accessToken);
      window.location.href = result.user.role === "UNIVERSITY" ? "/university" : result.user.role === "SUPER_ADMIN" ? "/admin" : "/agent";
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth"><section className="authbox">
      <Link className="brand" href="/">Connected<span>HE</span></Link>
      <h1 style={{ fontSize: 30, letterSpacing: -1 }}>Welcome back</h1>
      <p className="muted">Sign in to your ConnectedHE workspace.</p>
      <form onSubmit={submit}>
        <div className="field"><label>Email</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
        <div className="field"><label>Password</label><input type="password" required value={password} onChange={e => setPassword(e.target.value)} /></div>
        <button className="button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {message && <p className="notice" style={{ background: "#fff1f0", color: "#9b2c2c" }}>{message}</p>}
      </form>
      <p className="muted">New here? <Link href="/register">Create an account</Link></p>
    </section></main>
  );
}
