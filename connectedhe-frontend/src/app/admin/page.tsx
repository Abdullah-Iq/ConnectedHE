import Link from "next/link";
export default function Admin() { return <main className="wrap"><nav className="nav"><Link className="brand" href="/">Connected<span>HE</span></Link><Link href="/login">Sign in</Link></nav><h1>Admin workspace</h1><p className="muted">SUPER_ADMIN accounts are provisioned by the platform operator and cannot be created through public registration.</p></main>; }
