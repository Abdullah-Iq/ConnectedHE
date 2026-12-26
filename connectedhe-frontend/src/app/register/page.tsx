"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";

type Role = "AGENT" | "UNIVERSITY";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [country, setCountry] = useState("");
  const [role, setRole] = useState<Role>("AGENT");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setSuccess(false);
    try {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role, organizationName, ...(role === "UNIVERSITY" ? { country } : {}) }),
      });
      setSuccess(true);
      setMessage("Your account has been created. You can now sign in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="authbox">
        <Link className="brand" href="/">Connected<span>HE</span></Link>
        <h1 style={{ fontSize: 30, letterSpacing: -1 }}>Create account</h1>
        <p className="muted">Register as an admission agent or university representative.</p>
        <form onSubmit={submit}>
          <div className="field"><label>Full name</label><input required minLength={2} value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="field"><label>Work email</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          <div className="field"><label>Organization name</label><input required minLength={2} value={organizationName} onChange={e => setOrganizationName(e.target.value)} /></div>
          <div className="field"><label>Account type</label><select value={role} onChange={e => setRole(e.target.value as Role)}><option value="AGENT">Admission agent</option><option value="UNIVERSITY">University</option></select></div>
          {role === "UNIVERSITY" && <div className="field"><label>University country</label><input required minLength={2} value={country} onChange={e => setCountry(e.target.value)} placeholder="e.g. Italy" /></div>}
          <div className="field"><label>Password (at least 8 characters)</label><input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></div>
          <button className="button" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
          {message && <p className="notice" style={success ? undefined : { background: "#fff1f0", color: "#9b2c2c" }}>{message}</p>}
        </form>
        <p className="muted">Already registered? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
