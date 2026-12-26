import "dotenv/config";
import express, { NextFunction, Request, Response, RequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { PrismaClient, Role, ApplicationStatus } from "@prisma/client";
import argon2 from "argon2";
import jwt, { JwtPayload } from "jsonwebtoken";
import { z } from "zod";

const app = express();
const db = new PrismaClient();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_ACCESS_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_ACCESS_SECRET must be set and contain at least 32 characters.");
}

const allowedOrigins = [
  ...(process.env.FRONTEND_URLS || "").split(","),
  process.env.FRONTEND_URL || "",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
].map((origin) => origin.trim()).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    // Requests without an Origin header (for example curl/Postman) are allowed.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "1mb" }));
app.use("/api/v1/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

type TokenUser = { id: string; role: Role; email: string };
type AuthRequest = Request & { user?: TokenUser };
type AsyncHandler = (req: AuthRequest, res: Response) => Promise<unknown>;

const wrap = (handler: AsyncHandler): RequestHandler => (req, res, next) => {
  void handler(req as AuthRequest, res).catch(next);
};

function auth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authentication required" });
  }
  try {
    const decoded = jwt.verify(header.slice(7), JWT_SECRET!) as JwtPayload & TokenUser;
    if (!decoded.id || !decoded.role || !decoded.email) throw new Error("Invalid token");
    req.user = { id: decoded.id, role: decoded.role, email: decoded.email };
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired access token" });
  }
}

function allow(...roles: Role[]): RequestHandler {
  return (req, res, next) => {
    const user = (req as AuthRequest).user;
    if (!user || !roles.includes(user.role)) return res.status(403).json({ message: "Forbidden" });
    return next();
  };
}

app.get("/health", (_req, res) => res.json({ status: "ok", service: "ConnectedHE API" }));
app.get("/api/v1/health", (_req, res) => res.json({ status: "ok", service: "ConnectedHE API" }));

// Public registration: agents and university representatives only.
app.post("/api/v1/auth/register", wrap(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    role: z.nativeEnum(Role).refine((role) => role !== Role.SUPER_ADMIN, "Public registration is limited to agents and universities."),
    organizationName: z.string().trim().min(2).max(150),
    country: z.string().trim().min(2).max(100).optional(),
  }).parse(req.body);

  const email = input.email.toLowerCase();
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return res.status(409).json({ message: "This email is already registered. Please sign in." });

  const password = await argon2.hash(input.password);
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { name: input.name, email, password, role: input.role },
      select: { id: true, name: true, email: true, role: true },
    });
    if (input.role === Role.UNIVERSITY) {
      await tx.university.create({
        data: { userId: created.id, name: input.organizationName, country: input.country || "Not specified" },
      });
    }
    return created;
  });

  return res.status(201).json({ message: "Account created successfully", user });
}));

app.post("/api/v1/auth/login", wrap(async (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const user = await db.user.findUnique({ where: { email: input.email.toLowerCase() } });
  if (!user || !user.isActive || !(await argon2.verify(user.password, input.password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  const accessToken = jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    JWT_SECRET!,
    { expiresIn: "8h" },
  );
  return res.json({ accessToken, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}));

// Public program catalogue.
app.get("/api/v1/programs", wrap(async (_req, res) => {
  const programs = await db.program.findMany({
    where: { isActive: true },
    include: { university: { select: { id: true, name: true, country: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return res.json({ programs });
}));

app.post("/api/v1/programs", auth, allow(Role.UNIVERSITY), wrap(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2),
    degree: z.string().trim().min(2),
    description: z.string().max(2000).optional(),
    tuitionFee: z.number().nonnegative().optional(),
    intake: z.string().max(100).optional(),
  }).parse(req.body);
  const university = await db.university.findUnique({ where: { userId: req.user!.id } });
  if (!university) return res.status(404).json({ message: "University profile not found" });
  const program = await db.program.create({ data: { ...input, universityId: university.id } });
  return res.status(201).json({ program });
}));

app.post("/api/v1/students", auth, allow(Role.AGENT), wrap(async (req, res) => {
  const input = z.object({
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().optional().or(z.literal("")),
    phone: z.string().trim().max(40).optional(),
    nationality: z.string().trim().max(100).optional(),
  }).parse(req.body);
  const student = await db.student.create({
    data: {
      fullName: input.fullName,
      email: input.email ? input.email.toLowerCase() : null,
      phone: input.phone || null,
      nationality: input.nationality || null,
      agentId: req.user!.id,
    },
  });
  return res.status(201).json({ student });
}));

app.get("/api/v1/students", auth, allow(Role.AGENT), wrap(async (req, res) => {
  const students = await db.student.findMany({
    where: { agentId: req.user!.id },
    select: { id: true, fullName: true, email: true, phone: true, nationality: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json({ students });
}));

app.post("/api/v1/applications", auth, allow(Role.AGENT), wrap(async (req, res) => {
  const input = z.object({ studentId: z.string().uuid(), programId: z.string().uuid() }).parse(req.body);
  const [student, program] = await Promise.all([
    db.student.findFirst({ where: { id: input.studentId, agentId: req.user!.id } }),
    db.program.findFirst({ where: { id: input.programId, isActive: true } }),
  ]);
  if (!student) return res.status(404).json({ message: "Student not found or not owned by this agent" });
  if (!program) return res.status(404).json({ message: "Active program not found" });

  const application = await db.$transaction(async (tx) => {
    const created = await tx.application.create({
      data: {
        studentId: student.id,
        programId: program.id,
        universityId: program.universityId,
        agentId: req.user!.id,
      },
    });
    await tx.applicationHistory.create({
      data: { applicationId: created.id, status: ApplicationStatus.SUBMITTED, note: "Application submitted", updatedById: req.user!.id },
    });
    return created;
  });
  return res.status(201).json({ application });
}));

app.get("/api/v1/agent/applications", auth, allow(Role.AGENT), wrap(async (req, res) => {
  const applications = await db.application.findMany({
    where: { agentId: req.user!.id },
    include: {
      student: true,
      program: true,
      university: { select: { name: true, country: true } },
      history: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { submittedAt: "desc" },
  });
  return res.json({ applications });
}));

app.get("/api/v1/university/applications", auth, allow(Role.UNIVERSITY), wrap(async (req, res) => {
  const university = await db.university.findUnique({ where: { userId: req.user!.id } });
  if (!university) return res.status(404).json({ message: "University profile not found" });
  const applications = await db.application.findMany({
    where: { universityId: university.id },
    include: {
      student: { select: { fullName: true, email: true, nationality: true } },
      program: { select: { name: true, degree: true } },
      submittedBy: { select: { name: true, email: true } },
    },
    orderBy: { submittedAt: "desc" },
  });
  return res.json({ applications });
}));

app.patch("/api/v1/applications/:id/status", auth, allow(Role.UNIVERSITY), wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const input = z.object({ status: z.nativeEnum(ApplicationStatus), note: z.string().max(1000).optional() }).parse(req.body);
  const university = await db.university.findUnique({ where: { userId: req.user!.id } });
  if (!university) return res.status(404).json({ message: "University profile not found" });
  const existing = await db.application.findFirst({ where: { id, universityId: university.id } });
  if (!existing) return res.status(404).json({ message: "Application not found" });

  const application = await db.$transaction(async (tx) => {
    const updated = await tx.application.update({ where: { id }, data: { status: input.status } });
    await tx.applicationHistory.create({
      data: { applicationId: id, status: input.status, note: input.note || null, updatedById: req.user!.id },
    });
    return updated;
  });
  return res.json({ application });
}));

app.get("/api/v1/applications/:id/history", auth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const where: { id: string; agentId?: string; universityId?: string } = { id };
  if (req.user!.role === Role.AGENT) where.agentId = req.user!.id;
  else if (req.user!.role === Role.UNIVERSITY) {
    const university = await db.university.findUnique({ where: { userId: req.user!.id } });
    if (!university) return res.status(404).json({ message: "University profile not found" });
    where.universityId = university.id;
  } else if (req.user!.role !== Role.SUPER_ADMIN) {
    return res.status(403).json({ message: "Forbidden" });
  }
  const application = await db.application.findFirst({ where });
  if (!application) return res.status(404).json({ message: "Application not found" });
  const history = await db.applicationHistory.findMany({
    where: { applicationId: id },
    include: { updatedBy: { select: { id: true, name: true, email: true, role: true } } },
    orderBy: { createdAt: "asc" },
  });
  return res.json({ history });
}));

app.use((req, res) => res.status(404).json({ message: "API route not found", code: "ROUTE_NOT_FOUND", path: req.path }));
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) {
    return res.status(400).json({ message: "Invalid request", issues: error.issues });
  }
  if (error instanceof Error && error.message.startsWith("CORS blocked origin:")) {
    return res.status(403).json({ message: error.message });
  }
  console.error("ConnectedHE API error:", error);
  return res.status(500).json({ message: "Internal server error" });
});

const server = app.listen(PORT, () => {
  console.log(`ConnectedHE API ready at http://localhost:${PORT}`);
  console.log(`Allowed frontend origins: ${allowedOrigins.join(", ")}`);
});

async function shutdown() {
  server.close();
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
