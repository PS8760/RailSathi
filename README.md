# RailSathi AI Backend

Enterprise-ready NestJS backend for the RailSathi Autonomous Railway Incident Intelligence platform.

## Features
- NestJS modular architecture
- PostgreSQL via Prisma
- Redis caching for agent state, simulation cache, and session cache
- JWT with refresh tokens
- Role-based access control (ADMIN, OPERATIONS_OFFICER, STATION_MANAGER)
- LangGraph-style agent workflow engine
- Swagger OpenAPI documentation
- Global exception handling, request correlation IDs, rate limiting, and security middleware
- Zod validation for request payloads

## Run
1. Copy `.env.example` to `.env`
2. Install dependencies: `npm install`
3. Generate Prisma client: `npm run prisma:generate`
4. Start dev server: `npm run start:dev`

## API
- Swagger docs available at `/api/docs`
- Health check: `/api/health`
