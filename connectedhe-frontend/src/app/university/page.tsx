"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, signOut } from "@/lib/api";

type Application = { id: string; status: string; student: { fullName: string; email: string | null; nationality: string | null }; program: { name: string; degree: string }; submittedBy: { name: string; email: string } };

export default function University() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [programName, setProgramName] = useState("");
  const [degree, setDegree] = useState("");
  const [tuitionFee, setTuitionFee] = useState("");
  const [intake, setIntake] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try { setApplications((await api<{ applications: Application[] }>("/university/applications")).applications); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load applications"); }
  }
  useEffect(() => { void load(); }, []);

  async function addProgram(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      await api("/programs", { method: "POST", body: JSON.stringify({ name: programName, degree, ...(tuitionFee ? { tuitionFee: Number(tuitionFee) } : {}), ...(intake ? { intake } : {}) }) });
      setProgramName(""); setDegree(""); setTuitionFee(""); setIntake(""); setMessage("Programme created and published.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create programme"); }
  }

  async function updateStatus(id: string, status: string) {
    try { await api(`/applications/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update application"); }
  }

  return <main className="wrap">
    <nav className="nav"><Link className="brand" href="/">Connected<span>HE</span></Link><button className="button" onClick={signOut}>Sign out</button></nav>
    <h1 style={{ fontSize: 36, letterSpacing: -1 }}>University workspace</h1><p className="muted">Publish programmes and review applications submitted by agents.</p>
    {message && <p className="notice">{message}</p>}
    <section className="card"><h3>Add a programme</h3><form onSubmit={addProgram} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <input required minLength={2} placeholder="Programme name" value={programName} onChange={e => setProgramName(e.target.value)} />
      <input required minLength={2} placeholder="Degree (e.g. MSc)" value={degree} onChange={e => setDegree(e.target.value)} />
      <input type="number" min="0" placeholder="Tuition fee (optional)" value={tuitionFee} onChange={e => setTuitionFee(e.target.value)} />
      <input placeholder="Intake (optional)" value={intake} onChange={e => setIntake(e.target.value)} />
      <button className="button">Publish programme</button>
    </form></section>
    <h2>Incoming applications</h2>
    {applications.map(application => <article className="card" key={application.id}>
      <b>{application.student.fullName}</b><p>{application.student.email || "No email"} · {application.program.name} ({application.program.degree})</p>
      <small>Submitted by: {application.submittedBy.name} · Current status: {application.status.replaceAll("_", " ")}</small>
      <p>{["UNDER_REVIEW", "DOCUMENTS_REQUIRED", "ACCEPTED", "REJECTED"].map(status => <button key={status} className="button" style={{ margin: 5 }} onClick={() => updateStatus(application.id, status)}>{status.replaceAll("_", " ")}</button>)}</p>
    </article>)}
    {!applications.length && <p className="muted">No applications have been submitted yet.</p>}
  </main>;
}
