"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, signOut } from "@/lib/api";

type Student = { id: string; fullName: string; email: string | null; createdAt: string };
type Program = { id: string; name: string; degree: string; university: { name: string; country: string } };
type Application = { id: string; status: string; student: { fullName: string }; program: { name: string }; university: { name: string } };

export default function Agent() {
  const [students, setStudents] = useState<Student[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [studentId, setStudentId] = useState("");
  const [programId, setProgramId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const [s, p, a] = await Promise.all([
        api<{ students: Student[] }>("/students"),
        api<{ programs: Program[] }>("/programs"),
        api<{ applications: Application[] }>("/agent/applications"),
      ]);
      setStudents(s.students); setPrograms(p.programs); setApplications(a.applications);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load dashboard"); }
  }
  useEffect(() => { void load(); }, []);

  async function addStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      await api("/students", { method: "POST", body: JSON.stringify({ fullName, email }) });
      setFullName(""); setEmail(""); setMessage("Student profile saved."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save student"); }
  }

  async function submitApplication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      await api("/applications", { method: "POST", body: JSON.stringify({ studentId, programId }) });
      setMessage("Application submitted successfully."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not submit application"); }
  }

  return <main className="wrap">
    <nav className="nav"><Link className="brand" href="/">Connected<span>HE</span></Link><button className="button" onClick={signOut}>Sign out</button></nav>
    <h1 style={{ fontSize: 36, letterSpacing: -1 }}>Agent workspace</h1><p className="muted">Manage student profiles and submit applications to university programmes.</p>
    {message && <p className="notice">{message}</p>}
    <section className="card"><h3>Add a student</h3><form onSubmit={addStudent} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <input required minLength={2} placeholder="Student full name" value={fullName} onChange={e => setFullName(e.target.value)} />
      <input type="email" placeholder="Student email (optional)" value={email} onChange={e => setEmail(e.target.value)} />
      <button className="button">Save student</button>
    </form></section>
    <section className="card" style={{ marginTop: 16 }}><h3>Submit an application</h3><form onSubmit={submitApplication} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      <select required value={studentId} onChange={e => setStudentId(e.target.value)}><option value="">Select student</option>{students.map(s => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select>
      <select required value={programId} onChange={e => setProgramId(e.target.value)}><option value="">Select programme</option>{programs.map(p => <option key={p.id} value={p.id}>{p.name} — {p.university.name} ({p.university.country})</option>)}</select>
      <button className="button" disabled={!students.length || !programs.length}>Submit application</button>
    </form>{!programs.length && <p className="muted">No programmes are available yet. Universities need to add programmes first.</p>}</section>
    <h2>Your students</h2>{students.map(s => <article className="card" key={s.id}><b>{s.fullName}</b><p>{s.email || "No email added"}</p></article>)}
    <h2>Your applications</h2>{applications.map(a => <article className="card" key={a.id}><b>{a.student.fullName}</b><p>{a.program.name} · {a.university.name}</p><small>Status: {a.status.replaceAll("_", " ")}</small></article>)}
  </main>;
}
