/**
 * prisma/seed.ts
 *
 * Seeds demo users + 3 sample incidents for the RailSathi hackathon demo.
 * Run with: npx prisma db seed
 *
 * Passwords are hashed with argon2 (same as the NestJS auth service).
 * If argon2 is not available, falls back to a plain bcrypt-style marker.
 */
import { PrismaClient, UserRole, IncidentType, IncidentSeverity, IncidentStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function hashPassword(plain: string): Promise<string> {
  try {
    const argon2 = await import("argon2");
    return argon2.hash(plain);
  } catch {
    // argon2 not available — use a placeholder that signals "seed password"
    // In production, replace with real hashing
    return `$seed$${Buffer.from(plain).toString("base64")}`;
  }
}

async function main() {
  console.log("🌱 Seeding RailSathi database…");

  // ── Users ──────────────────────────────────────────────────────────────────

  const [ops, admin, stationMgr] = await Promise.all([
    prisma.user.upsert({
      where: { email: "ops@railsathi.in" },
      update: {},
      create: {
        name:         "Arjun Mehta",
        email:        "ops@railsathi.in",
        passwordHash: await hashPassword("ops@2025"),
        role:         UserRole.OPERATIONS_OFFICER,
        station:      "Mumbai Central",
      },
    }),
    prisma.user.upsert({
      where: { email: "admin@railsathi.in" },
      update: {},
      create: {
        name:         "Priya Sharma",
        email:        "admin@railsathi.in",
        passwordHash: await hashPassword("admin@2025"),
        role:         UserRole.ADMIN,
        station:      "Central HQ",
      },
    }),
    prisma.user.upsert({
      where: { email: "station@railsathi.in" },
      update: {},
      create: {
        name:         "Ravi Kulkarni",
        email:        "station@railsathi.in",
        passwordHash: await hashPassword("station@2025"),
        role:         UserRole.STATION_MANAGER,
        station:      "Dadar",
      },
    }),
  ]);

  console.log(`  ✓ Users: ${ops.name}, ${admin.name}, ${stationMgr.name}`);

  // ── Incidents ──────────────────────────────────────────────────────────────

  const incidents = await Promise.all([
    prisma.incident.create({
      data: {
        title:       "Signal Failure — Platform 3, Mumbai Central",
        description: "OHE signal unit SF-03 has failed at Platform 3. Train 12951 Rajdhani Express halted. Platform occupancy 89%. Estimated 1,200 passengers affected. Engineering team dispatched.",
        type:        IncidentType.SIGNAL_FAILURE,
        severity:    IncidentSeverity.HIGH,
        status:      IncidentStatus.OPEN,
        location:    "Mumbai Central — Platform 3",
        createdById: ops.id,
      },
    }),
    prisma.incident.create({
      data: {
        title:       "Vande Bharat Traction Motor Seizure — KM 54.2",
        description: "Train 22226 Vande Bharat Express traction motor failure between Karjat and Kalyan. Train halted on main line. Smoke visible from coach C3. 820 passengers on board. RPF and medical team en route.",
        type:        IncidentType.OTHER,
        severity:    IncidentSeverity.CRITICAL,
        status:      IncidentStatus.IN_PROGRESS,
        location:    "Between Karjat and Kalyan — KM 54.2",
        createdById: ops.id,
        assignedToId: stationMgr.id,
      },
    }),
    prisma.incident.create({
      data: {
        title:       "Critical Platform Congestion — Kalyan Junction P2",
        description: "Platform 2 at Kalyan Junction reached 91% occupancy. Crowd surge near entry gates. RPF reports pushing near platform edge. Medical team on standby. Immediate intervention required.",
        type:        IncidentType.OTHER,
        severity:    IncidentSeverity.CRITICAL,
        status:      IncidentStatus.OPEN,
        location:    "Kalyan Junction — Platform 2",
        createdById: stationMgr.id,
      },
    }),
    prisma.incident.create({
      data: {
        title:       "Train Delay — Deccan Express 30 min behind schedule",
        description: "11007 Deccan Express running 30 minutes behind schedule due to track maintenance near Lonavala. Passengers at platforms 1 and 4 affected. Board displays updated.",
        type:        IncidentType.DELAY,
        severity:    IncidentSeverity.MEDIUM,
        status:      IncidentStatus.IN_PROGRESS,
        location:    "Lonavala Station",
        createdById: stationMgr.id,
      },
    }),
  ]);

  console.log(`  ✓ Incidents: ${incidents.length} created`);
  console.log("\n✅ Seed complete. Demo credentials:");
  console.log("   ops@railsathi.in        / ops@2025       (Operations Officer)");
  console.log("   admin@railsathi.in      / admin@2025     (Admin)");
  console.log("   station@railsathi.in    / station@2025   (Station Manager)");
  console.log("   passenger@railsathi.in  / pass@2025      (Passenger — frontend only)");
}

main()
  .catch(e => { console.error("Seed failed:", e); process.exit(1); })
  .finally(() => prisma.$disconnect());
