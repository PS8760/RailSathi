# RailSathi AI

Autonomous Railway Incident Intelligence platform.  
**Frontend** — Next.js 16 (React 19, Tailwind CSS v4, PWA)  
**Backend** — NestJS 10 on Fastify (PostgreSQL · Redis · Gemini AI)

---

## Prerequisites

Install these before anything else.

| Tool | Version | Download |
|---|---|---|
| Node.js | 20 LTS or higher | https://nodejs.org |
| npm | 10+ (comes with Node) | — |
| PostgreSQL | 15+ | https://www.postgresql.org/download |
| Redis | 7+ | https://redis.io/download (or use Docker below) |
| Git | any | https://git-scm.com |

### Quick Redis via Docker (if you don't have Redis installed)
```bash
docker run -d --name railsathi-redis -p 6379:6379 redis:7-alpine
```

### Quick PostgreSQL via Docker (if you don't have PostgreSQL installed)
```bash
docker run -d --name railsathi-pg \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=railsathi \
  -p 5432:5432 \
  postgres:15-alpine
```

---

## 1. Clone & Install

```bash
git clone <repo-url>
cd RailSathi
npm install
```

---

## 2. Environment Variables

```bash
# Windows (cmd)
copy .env.example .env

# Windows (PowerShell) / macOS / Linux
cp .env.example .env
```

Open `.env` and fill in:

```env
# Minimum required values
DATABASE_URL="postgresql://postgres:password@localhost:5432/railsathi"
JWT_SECRET="any_random_string_at_least_32_characters_long"
GEMINI_API_KEY="your_key_from_aistudio.google.com"   # optional but needed for /ai-analyze
```

Everything else has safe defaults for local development.

---

## 3. Database Setup

Run once after setting `DATABASE_URL` in `.env`:

```bash
# Generate the Prisma client
npm run prisma:generate

# Create tables (runs migrations, safe to re-run)
npm run prisma:migrate
```

---

## 4. Run — Development

Open **two separate terminals** — frontend and backend run as independent processes.

### Terminal 1 — Backend (NestJS, port 4000)
```bash
npm run backend:dev
```

You should see:
```
[Bootstrap] Application is running on: http://0.0.0.0:4000/api
```

### Terminal 2 — Frontend (Next.js, port 3000)
```bash
npm run dev
```

You should see:
```
▲ Next.js 16.x.x
- Local: http://localhost:3000
```

**That's it.** Open http://localhost:3000 in your browser.

---

## 5. Run — Production

```bash
# Build both frontend and backend
npm run build           # Next.js production build
npm run backend:build   # TypeScript compile → dist/

# Start both (again, two terminals)
npm run start           # Next.js on port 3000
npm run backend:start   # NestJS from dist/ on port 4000
```

---

## 6. Demo Login Credentials

The frontend uses client-side demo auth — no backend call required to log in.

| Role | Email | Password |
|---|---|---|
| Operations Officer | `ops@railsathi.in` | `ops@2025` |
| Admin | `admin@railsathi.in` | `admin@2025` |
| Station Manager | `station@railsathi.in` | `station@2025` |
| Passenger | `passenger@railsathi.in` | `pass@2025` |

Passenger accounts have no dashboard access.

---

## 7. API Reference

### Swagger UI
```
http://localhost:4000/api/docs
```

### Key endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | None | Liveness check |
| `POST` | `/api/auth/login` | None | Get JWT tokens |
| `POST` | `/api/auth/refresh` | None | Rotate access token |
| `GET` | `/api/incidents` | JWT | List all incidents |
| `POST` | `/api/incidents` | JWT · OPS/ADMIN | Create incident |
| `POST` | `/api/agents/response/process` | JWT | Full response plan from all 4 agents |
| `POST` | `/api/agents/response/recommend` | JWT | Rule-based action recommendations |
| `POST` | `/api/agents/response/communicate` | JWT | Generate passenger message |
| `POST` | `/api/agents/response/authority-report` | JWT · OPS/ADMIN | 5-section authority report |
| `POST` | `/api/agents/response/ai-analyze` | JWT · OPS/ADMIN | **Gemini AI analysis** |

### Quick login test
```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ops@railsathi.in","password":"ops@2025"}'
```

Copy the `accessToken` from the response and pass it as:
```
Authorization: Bearer <accessToken>
```

---

## 8. Project Structure

```
RailSathi/
├── app/                        # Next.js frontend
│   ├── components/             # UI components
│   ├── context/AuthContext.tsx # Client-side demo auth
│   ├── dashboard/page.tsx      # Dashboard (role-gated)
│   ├── login/page.tsx
│   └── signup/page.tsx
│
├── services/                   # NestJS backend entry + modules
│   ├── main.ts                 # Bootstrap (Fastify, port 4000)
│   ├── app.module.ts           # Root module
│   ├── auth/                   # JWT auth
│   ├── incidents/              # Incident CRUD
│   ├── analytics/              # Analytics
│   ├── simulation/             # Scenario simulation
│   └── health/                 # Health check
│
├── agents/
│   ├── agents.*                # Base agent (LangGraph stub)
│   └── response/               # Response Agent module
│       ├── priority-engine.ts              # Weighted scoring (0–100)
│       ├── action-recommendation/          # Rule-based action engine
│       ├── passenger-communication/        # Message template generator
│       ├── authority-communication/        # 5-section report generator
│       └── gemini/                         # Gemini AI integration
│           ├── gemini.service.ts
│           ├── gemini.module.ts
│           └── gemini-response.types.ts
│
├── actions/                    # Action Plans module
├── lib/                        # Shared NestJS infrastructure
│   ├── common/                 # Guards, pipes, filters, interceptors
│   ├── config/                 # AppConfigService + Zod env validation
│   └── database/               # PrismaService
│
├── prisma/
│   └── schema.prisma           # PostgreSQL schema
│
├── public/                     # Static assets + PWA manifest
├── .env.example                # Environment variable template
├── package.json                # Shared scripts for both apps
└── next.config.ts              # Next.js config (Turbopack + PWA)
```

---

## 9. Troubleshooting

**Backend won't start — "DATABASE_URL invalid"**
→ Check `.env` has a valid PostgreSQL URL and the DB is running.

**Backend won't start — "JWT_SECRET must be at least 32 chars"**
→ Your `JWT_SECRET` is too short. Use `openssl rand -hex 32` to generate one.

**Backend won't start — Redis connection refused**
→ Start Redis: `redis-server` or use the Docker command in Prerequisites.

**`npm run prisma:migrate` fails**
→ Make sure PostgreSQL is running and `DATABASE_URL` credentials are correct.

**`/ai-analyze` returns 503**
→ `GEMINI_API_KEY` is missing or invalid in `.env`. Get a free key at https://aistudio.google.com/app/apikey.

**Frontend shows blank page**
→ Make sure `npm run dev` is running in a separate terminal (not the same one as the backend).

**Port already in use**
→ Change `PORT` in `.env` for the backend, or kill the process using the port:
```bash
# Windows
netstat -ano | findstr :4000
taskkill /PID <PID> /F
```

---

## 10. Scripts Reference

| Script | What it does |
|---|---|
| `npm run dev` | Start Next.js frontend in dev mode (port 3000) |
| `npm run build` | Build Next.js for production |
| `npm run start` | Start Next.js production server |
| `npm run backend:dev` | Start NestJS backend in watch mode (port 4000) |
| `npm run backend:build` | Compile NestJS TypeScript → `dist/` |
| `npm run backend:start` | Start compiled NestJS from `dist/` |
| `npm run prisma:generate` | Regenerate Prisma client after schema changes |
| `npm run prisma:migrate` | Apply database migrations |
| `npm run lint` | Run ESLint across all `.ts` and `.tsx` files |
