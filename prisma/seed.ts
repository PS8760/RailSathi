import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding RailSathi database...");

  // ── Users ────────────────────────────────────
  const passwordHash = await argon2.hash("Admin@123");

  const admin = await prisma.user.upsert({
    where: { email: "admin@railsathi.in" },
    update: {},
    create: {
      name: "Rajesh Kumar",
      email: "admin@railsathi.in",
      passwordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  const stationManager = await prisma.user.upsert({
    where: { email: "manager.ndls@railsathi.in" },
    update: {},
    create: {
      name: "Priya Sharma",
      email: "manager.ndls@railsathi.in",
      passwordHash,
      role: "STATION_MANAGER",
      isActive: true,
    },
  });

  const officer = await prisma.user.upsert({
    where: { email: "officer.cstm@railsathi.in" },
    update: {},
    create: {
      name: "Amit Verma",
      email: "officer.cstm@railsathi.in",
      passwordHash,
      role: "OPERATIONS_OFFICER",
      isActive: true,
    },
  });

  const passenger = await prisma.user.upsert({
    where: { email: "suresh.patil@example.com" },
    update: {},
    create: {
      name: "Suresh Patil",
      email: "suresh.patil@example.com",
      passwordHash: await argon2.hash("Passenger@123"),
      role: "PASSENGER",
      isActive: true,
    },
  });

  const users = [admin, stationManager, officer, passenger];
  console.log(`✅ Created ${users.length} users`);

  // ── Stations ─────────────────────────────────
  const stationsData = [
    { name: "New Delhi Railway Station", stationCode: "NDLS", city: "Delhi", state: "Delhi", latitude: 28.6422, longitude: 77.2211 },
    { name: "Chhatrapati Shivaji Maharaj Terminus", stationCode: "CSMT", city: "Mumbai", state: "Maharashtra", latitude: 18.9402, longitude: 72.8354 },
    { name: "Howrah Junction", stationCode: "HWH", city: "Kolkata", state: "West Bengal", latitude: 22.5833, longitude: 88.3333 },
    { name: "Chennai Central", stationCode: "MAS", city: "Chennai", state: "Tamil Nadu", latitude: 13.0827, longitude: 80.2757 },
    { name: "Bengaluru City Junction", stationCode: "SBC", city: "Bengaluru", state: "Karnataka", latitude: 12.9789, longitude: 77.5712 },
    { name: "Secunderabad Junction", stationCode: "SC", city: "Hyderabad", state: "Telangana", latitude: 17.4333, longitude: 78.5000 },
    { name: "Ahmedabad Junction", stationCode: "ADI", city: "Ahmedabad", state: "Gujarat", latitude: 23.0333, longitude: 72.6167 },
    { name: "Patna Junction", stationCode: "PNBE", city: "Patna", state: "Bihar", latitude: 25.6180, longitude: 85.1400 },
    { name: "Lucknow Charbagh", stationCode: "LKO", city: "Lucknow", state: "Uttar Pradesh", latitude: 26.8310, longitude: 80.9230 },
    { name: "Jaipur Junction", stationCode: "JP", city: "Jaipur", state: "Rajasthan", latitude: 26.9167, longitude: 75.8167 },
  ];

  const stations = await Promise.all(
    stationsData.map((s) =>
      prisma.station.upsert({
        where: { stationCode: s.stationCode },
        update: {},
        create: s,
      })
    )
  );
  console.log(`✅ Created ${stations.length} stations`);

  // ── Incidents ────────────────────────────────
  const incidentsData = [
    {
      title: "Signal failure at Platform 3",
      description: "Ongoing signal malfunction causing train delays on the main line. Trains held at outer signal.",
      incidentType: "SIGNAL_FAILURE" as const,
      status: "IN_PROGRESS" as const,
      severity: 7,
      riskCategory: "HIGH" as const,
      urgency: "HIGH" as const,
      locationDescription: "Platform 3, Main Line Signal Post SP-12",
      affectedPassengers: 4500,
      stationId: stations[0].id,
      reportedById: admin.id,
    },
    {
      title: "Platform overcrowding during peak hours",
      description: "Platform 1 and 2 are experiencing severe congestion due to a cancelled express train. Passengers spilling onto tracks.",
      incidentType: "PLATFORM_CONGESTION" as const,
      status: "ANALYZING" as const,
      severity: 6,
      riskCategory: "MEDIUM" as const,
      urgency: "MODERATE" as const,
      locationDescription: "Platform 1 & 2, Main Concourse",
      affectedPassengers: 12000,
      stationId: stations[2].id,
      reportedById: officer.id,
    },
    {
      title: "Track damage detected near yard",
      description: "Routine inspection revealed a fracture on the main line track near the railway yard. Freight movement affected.",
      incidentType: "TRACK_DAMAGE" as const,
      status: "REPORTED" as const,
      severity: 9,
      riskCategory: "CRITICAL" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Rail Yard, Section A, Km 1245/3",
      affectedPassengers: 800,
      stationId: stations[3].id,
      reportedById: stationManager.id,
    },
    {
      title: "Medical emergency on platform",
      description: "Passenger suffered cardiac arrest near the ticket counter. Medical team has been notified.",
      incidentType: "MEDICAL_EMERGENCY" as const,
      status: "IN_PROGRESS" as const,
      severity: 8,
      riskCategory: "HIGH" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Main Ticket Counter Area",
      affectedPassengers: 200,
      stationId: stations[1].id,
      reportedById: officer.id,
    },
    {
      title: "Unauthorized access to operational area",
      description: "Individual breached security fence and entered the locomotive shed. Security personnel dispatched.",
      incidentType: "UNAUTHORIZED_ACCESS" as const,
      status: "UNDER_REVIEW" as const,
      severity: 7,
      riskCategory: "HIGH" as const,
      urgency: "HIGH" as const,
      locationDescription: "Locomotive Shed, Eastern Perimeter",
      affectedPassengers: 0,
      stationId: stations[4].id,
      reportedById: stationManager.id,
    },
    {
      title: "Power failure affecting signalling",
      description: "Complete power outage in the control room. Backup generators activated but signalling system on UPS.",
      incidentType: "POWER_FAILURE" as const,
      status: "ACTION_GENERATED" as const,
      severity: 8,
      riskCategory: "CRITICAL" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Control Room & Signal Bunker",
      affectedPassengers: 6500,
      stationId: stations[5].id,
      reportedById: admin.id,
    },
    {
      title: "Train delay due to fog",
      description: "Poor visibility due to dense fog causing cascading delays on the Delhi-Kolkata route.",
      incidentType: "TRAIN_DELAY" as const,
      status: "ANALYZING" as const,
      severity: 4,
      riskCategory: "LOW" as const,
      urgency: "LOW" as const,
      locationDescription: "Main Line between NDLS and CNB",
      affectedPassengers: 8500,
      stationId: stations[0].id,
      reportedById: officer.id,
    },
    {
      title: "Fire near parcel office",
      description: "Small fire detected near the parcel loading bay. Fire brigade has been called. Evacuation underway.",
      incidentType: "FIRE_INCIDENT" as const,
      status: "UNDER_REVIEW" as const,
      severity: 9,
      riskCategory: "CRITICAL" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Parcel Office, Western End",
      affectedPassengers: 1200,
      stationId: stations[6].id,
      reportedById: stationManager.id,
    },
    {
      title: "Security threat at main entrance",
      description: "Suspicious unattended bag found near the main entrance. Bomb squad notified. Area cordoned off.",
      incidentType: "SECURITY_THREAT" as const,
      status: "REPORTED" as const,
      severity: 10,
      riskCategory: "CRITICAL" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Main Entrance, Gate 1",
      affectedPassengers: 3000,
      stationId: stations[6].id,
      reportedById: admin.id,
    },
    {
      title: "Staircase overcrowding risk",
      description: "Footbridge connecting platforms 4-5 is at maximum capacity. Risk of stampede.",
      incidentType: "PLATFORM_CONGESTION" as const,
      status: "ANALYZING" as const,
      severity: 8,
      riskCategory: "HIGH" as const,
      urgency: "IMMEDIATE" as const,
      locationDescription: "Footbridge connecting Platform 4 & 5",
      affectedPassengers: 2500,
      stationId: stations[7].id,
      reportedById: officer.id,
    },
  ];

  for (const inc of incidentsData) {
    await prisma.incident.create({
      data: {
        ...inc,
        reportedAt: new Date(Date.now() - Math.random() * 86400000 * 3),
      },
    });
  }
  console.log(`✅ Created ${incidentsData.length} incidents`);

  // ── Safety Analyses ──────────────────────────
  const allIncidents = await prisma.incident.findMany();
  for (const incident of allIncidents.slice(0, 5)) {
    await prisma.safetyAnalysis.create({
      data: {
        incidentId: incident.id,
        incidentType: incident.incidentType,
        severity: incident.severity,
        riskCategory: incident.riskCategory ?? "MEDIUM",
        impact: `Impact assessment for ${incident.title}: ${incident.severity >= 7 ? "Major operational disruption expected" : "Moderate impact with localized effects"}`,
        urgency: incident.urgency ?? "MODERATE",
        confidence: 0.85 + Math.random() * 0.14,
        escalationRequired: incident.severity >= 8,
        requiresHumanReview: incident.severity >= 9,
        agentVersion: "safety-agent-v2.1.0",
        analysisReasoning: {
          factors: ["passenger_safety", "operational_disruption", "infrastructure_impact"],
          riskScore: incident.severity,
          recommendation: incident.severity >= 7 ? "Escalate to control room" : "Handle at station level",
          safetyMargin: Math.max(0, 10 - incident.severity),
        },
      },
    });
  }
  console.log(`✅ Created safety analyses`);

  // ── Crowd Analyses ───────────────────────────
  for (const incident of allIncidents.slice(2, 6)) {
    await prisma.crowdAnalysis.create({
      data: {
        incidentId: incident.id,
        predictedOccupancy: Math.floor(Math.random() * 8000) + 1000,
        crowdRisk: incident.severity >= 7 ? "HIGH" : "MODERATE",
        affectedPlatforms: ["1", "2", "3"],
        predictedPassengerIncrease: Math.floor(Math.random() * 2000) + 200,
        confidence: 0.82 + Math.random() * 0.17,
      },
    });
  }
  console.log(`✅ Created crowd analyses`);

  // ── Route Analyses ───────────────────────────
  for (const incident of allIncidents.slice(1, 4)) {
    await prisma.routeAnalysis.create({
      data: {
        incidentId: incident.id,
        recommendedPlatform: (Math.floor(Math.random() * 8) + 1).toString(),
        alternativeRoute: `Route diversion via platform ${(Math.floor(Math.random() * 8) + 5).toString()}`,
        reroutingReason: `Ongoing ${incident.incidentType.toLowerCase().replace("_", " ")} at primary platform`,
        confidence: 0.78 + Math.random() * 0.2,
      },
    });
  }
  console.log(`✅ Created route analyses`);

  // ── Resource Analyses ────────────────────────
  for (const incident of allIncidents.slice(0, 4)) {
    await prisma.resourceAnalysis.create({
      data: {
        incidentId: incident.id,
        requiredSecurity: incident.incidentType === "SECURITY_THREAT" || incident.incidentType === "UNAUTHORIZED_ACCESS" ? 8 : 2,
        requiredMedical: incident.incidentType === "MEDICAL_EMERGENCY" ? 4 : 1,
        requiredOperationalStaff: Math.max(2, Math.floor(incident.severity * 1.5)),
        estimatedResponseTime: Math.max(5, 30 - incident.severity * 3),
        confidence: 0.8 + Math.random() * 0.19,
      },
    });
  }
  console.log(`✅ Created resource analyses`);

  // ── Response Plans ───────────────────────────
  for (const incident of allIncidents.slice(0, 4)) {
    await prisma.responsePlan.create({
      data: {
        incidentId: incident.id,
        priority: incident.severity >= 8 ? "CRITICAL" : incident.severity >= 5 ? "HIGH" : "MEDIUM",
        actionPlan: [
          `Dispatch ${incident.urgency === "IMMEDIATE" ? "immediate" : "scheduled"} response team to ${incident.locationDescription}`,
          incident.severity >= 7 ? "Notify divisional control room" : "Handle at station level",
          incident.affectedPassengers > 1000 ? "Make passenger announcement every 5 minutes" : "Issue station-wide advisory",
          "Update incident status in RailSathi dashboard",
        ],
        recommendedAnnouncements: [
          `Attention passengers: ${incident.title} at ${incident.locationDescription}. Please follow staff instructions.`,
          `Platform changes may occur. Listen for further announcements.`,
        ],
        estimatedResolutionTime: Math.max(15, incident.severity * 15 + Math.floor(Math.random() * 30)),
      },
    });
  }
  console.log(`✅ Created response plans`);

  // ── Agent Executions ─────────────────────────
  const agents = ["safety", "crowd", "route", "resource", "response"];
  for (const incident of allIncidents.slice(0, 6)) {
    for (const agent of agents) {
      const completedAt = new Date();
      const startedAt = new Date(completedAt.getTime() - Math.random() * 5000);
      await prisma.agentExecution.create({
        data: {
          incidentId: incident.id,
          agentName: `${agent}-agent`,
          executionStatus: "COMPLETED",
          startedAt,
          completedAt,
          latencyMs: completedAt.getTime() - startedAt.getTime(),
          tokenUsage: Math.floor(Math.random() * 1500) + 300,
          modelUsed: "llama-3.3-70b-versatile",
          confidence: 0.75 + Math.random() * 0.24,
        },
      });
    }
  }
  console.log(`✅ Created agent executions`);

  // ── Simulations ──────────────────────────────
  const simulationScenarios = [
    { name: "Peak Hour Congestion - Platform 1", delay: 30, volume: 15000, platform: "1" },
    { name: "Signal Failure Cascade Effect", delay: 90, volume: 8000, platform: "3" },
    { name: "Emergency Evacuation - Main Concourse", delay: 15, volume: 20000, platform: "ALL" },
    { name: "Fog-Induced Delay Recovery", delay: 120, volume: 12000, platform: "2" },
  ];
  for (const scenario of simulationScenarios) {
    await prisma.simulation.create({
      data: {
        scenarioName: scenario.name,
        delayDuration: scenario.delay,
        passengerVolume: scenario.volume,
        affectedPlatform: scenario.platform,
        createdById: admin.id,
        incidentId: allIncidents[Math.floor(Math.random() * allIncidents.length)].id,
        simulationResult: {
          predictedDelays: [15, 25, 45, 60],
          affectedTrains: Math.floor(Math.random() * 10) + 5,
          recoveryTime: `${scenario.delay + Math.floor(Math.random() * 30)} minutes`,
          recommendations: ["Deploy additional staff", "Activate emergency protocols", "Coordinate with neighboring stations"],
        },
        riskPrediction: {
          overallRisk: scenario.delay > 60 ? "HIGH" : "MEDIUM",
          passengerImpact: scenario.volume > 10000 ? "SEVERE" : "MODERATE",
          infrastructureStress: scenario.delay > 60 ? "ELEVATED" : "NORMAL",
        },
      },
    });
  }
  console.log(`✅ Created ${simulationScenarios.length} simulations`);

  // ── Notifications ────────────────────────────
  for (const user of users) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        title: "Welcome to RailSathi AI",
        message: "Your account has been provisioned. Please review the dashboard for active incidents.",
        isRead: true,
      },
    });
  }
  for (const incident of allIncidents.slice(0, 3)) {
    await prisma.notification.create({
      data: {
        userId: admin.id,
        title: `New Incident: ${incident.title}`,
        message: `Incident "${incident.title}" has been reported with ${incident.riskCategory ?? "MEDIUM"} risk. Review required.`,
        isRead: false,
      },
    });
  }
  console.log(`✅ Created notifications`);

  // ── Audit Logs ───────────────────────────────
  await prisma.auditLog.create({
    data: {
      entityType: "SYSTEM",
      entityId: "seed",
      action: "DATABASE_SEEDED",
      performedById: admin.id,
      previousState: {},
      newState: {
        users: users.length,
        stations: stations.length,
        incidents: incidentsData.length,
      },
    },
  });
  for (const incident of allIncidents) {
    await prisma.auditLog.create({
      data: {
        entityType: "INCIDENT",
        entityId: incident.id,
        action: "INCIDENT_CREATED",
        performedById: incident.reportedById,
        previousState: {},
        newState: {
          title: incident.title,
          type: incident.incidentType,
          severity: incident.severity,
        },
      },
    });
  }
  console.log(`✅ Created audit logs`);

  console.log("🎉 RailSathi database seeding complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
