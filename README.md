# ConnectedHE — repaired starter project

ConnectedHE is a starter admissions portal with separate Next.js frontend and Express/Prisma backend.

## Included functionality

- Public registration for admission agents and university representatives (not SUPER_ADMIN).
- Password hashing with Argon2 and JWT login.
- CORS configured for local Next.js ports 3000, 3001 and **3002**.
- University representatives can publish programmes and review applications.
- Agents can create student profiles, browse active programmes and submit applications.
- Universities can update application statuses; changes are stored in application history.
- Role checks protect private API routes.
- `/health` endpoint for backend connectivity checks.

## Requirements

- Node.js 20 LTS recommended (Node 22 LTS also suitable).
- npm.
- A PostgreSQL database, such as Supabase.

## 1. Backend setup

Open a terminal in `connectedhe-backend`:

```powershell
cd C:\Users\786\Documents\ConnectedHE\connectedhe-backend
npm install
Copy-Item .env.example .env
```

Open `connectedhe-backend/.env` and set:

- `DATABASE_URL`: your Supabase PostgreSQL connection string (Session Pooler is suitable when direct connection is unavailable).
- `DIRECT_URL`: your direct/session-pooler connection string used by Prisma migrations.
- `JWT_ACCESS_SECRET`: a new random secret of at least 32 characters.
- Keep `PORT=4000` and `FRONTEND_URLS=http://localhost:3000,http://localhost:3001,http://localhost:3002` for local development.

Do not paste your database password or JWT secret into chat, commit `.env`, or share it. If a password was previously exposed, rotate it in Supabase and update `.env`. URL-encode special characters in the database password when placing it in a PostgreSQL URL.

Then run:

```powershell
npx prisma format
npx prisma validate
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

Keep this terminal open. Expected startup message:

```text
ConnectedHE API ready at http://localhost:4000
```

Test the backend at `http://localhost:4000/health`. It should return JSON with `"status":"ok"`.

## 2. Frontend setup

Open a **second** terminal:

```powershell
cd C:\Users\786\Documents\ConnectedHE\connectedhe-frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

The frontend starts at **http://localhost:3002**. Keep this terminal open too.

`connectedhe-frontend/.env.local` should contain:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
```

If you edit `.env.local`, stop and restart the frontend development server so Next.js reloads the environment variable.

## 3. First use

1. Open `http://localhost:3002/register`.
2. Create an agent account or a university account. University registration includes a country field.
3. Sign in at `http://localhost:3002/login`.
4. A university should create at least one programme before an agent can submit an application.
5. An agent can add a student and submit an application to an active programme.

## Troubleshooting

- **`ENOENT ... ConnectedHE/package.json`**: you are in the parent folder. Run npm only inside `connectedhe-backend` or `connectedhe-frontend`.
- **`EADDRINUSE :4000`**: another process already owns port 4000. Check with `netstat -ano | findstr :4000`; don't launch a second backend. Identify the PID with `tasklist /FI "PID eq <PID>"` before stopping anything.
- **Signup `Failed to fetch`**: verify backend is running and `http://localhost:4000/health` returns `status: ok`. This project explicitly allows the frontend on port 3002 through CORS.
- **Prisma P1001**: verify the Supabase host, port, pooler mode, password URL-encoding and network access in `.env`. Never share the password.
- **Port 3002 busy**: change the frontend script in `package.json` to another port and add that exact origin to backend `FRONTEND_URLS`.

## Important

This is a repaired development starter, not a production deployment. Before production, add email verification, password reset, refresh-token rotation, audit logging, file/document uploads, stronger validation, automated tests, and deployment secrets management. The SUPER_ADMIN role is intentionally not publicly registerable; create it through a secure operator-only provisioning process.
