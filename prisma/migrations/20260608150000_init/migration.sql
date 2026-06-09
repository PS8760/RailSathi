-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATIONS_OFFICER', 'STATION_MANAGER');

-- CreateEnum
CREATE TYPE "IncidentType" AS ENUM ('TRAIN_DELAY', 'PLATFORM_CONGESTION', 'SIGNAL_FAILURE', 'TRACK_DAMAGE', 'FIRE_INCIDENT', 'MEDICAL_EMERGENCY', 'SECURITY_THREAT', 'POWER_FAILURE', 'UNAUTHORIZED_ACCESS');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('REPORTED', 'UNDER_REVIEW', 'ANALYZING', 'ACTION_GENERATED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "RiskCategory" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "UrgencyLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'IMMEDIATE');

-- CreateEnum
CREATE TYPE "ExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMEOUT');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLogin" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stationCode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "incidentType" "IncidentType" NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'REPORTED',
    "severity" INTEGER NOT NULL,
    "riskCategory" "RiskCategory",
    "urgency" "UrgencyLevel",
    "locationDescription" TEXT NOT NULL,
    "affectedPassengers" INTEGER NOT NULL DEFAULT 0,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "reportedById" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyAnalysis" (
    "id" TEXT NOT NULL,
    "incidentType" "IncidentType" NOT NULL,
    "severity" INTEGER NOT NULL,
    "riskCategory" "RiskCategory" NOT NULL,
    "impact" TEXT NOT NULL,
    "urgency" "UrgencyLevel" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "escalationRequired" BOOLEAN NOT NULL DEFAULT false,
    "requiresHumanReview" BOOLEAN NOT NULL DEFAULT false,
    "agentVersion" TEXT NOT NULL,
    "analysisReasoning" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "SafetyAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrowdAnalysis" (
    "id" TEXT NOT NULL,
    "predictedOccupancy" INTEGER NOT NULL,
    "crowdRisk" TEXT NOT NULL,
    "affectedPlatforms" TEXT[],
    "predictedPassengerIncrease" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "CrowdAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteAnalysis" (
    "id" TEXT NOT NULL,
    "recommendedPlatform" TEXT NOT NULL,
    "alternativeRoute" TEXT NOT NULL,
    "reroutingReason" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "RouteAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceAnalysis" (
    "id" TEXT NOT NULL,
    "requiredSecurity" INTEGER NOT NULL,
    "requiredMedical" INTEGER NOT NULL,
    "requiredOperationalStaff" INTEGER NOT NULL,
    "estimatedResponseTime" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "ResourceAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResponsePlan" (
    "id" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "actionPlan" TEXT[],
    "recommendedAnnouncements" TEXT[],
    "estimatedResolutionTime" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "ResponsePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentExecution" (
    "id" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "executionStatus" "ExecutionStatus" NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "latencyMs" INTEGER,
    "tokenUsage" INTEGER,
    "modelUsed" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "incidentId" TEXT NOT NULL,

    CONSTRAINT "AgentExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Simulation" (
    "id" TEXT NOT NULL,
    "scenarioName" TEXT NOT NULL,
    "delayDuration" INTEGER NOT NULL,
    "passengerVolume" INTEGER NOT NULL,
    "affectedPlatform" TEXT NOT NULL,
    "simulationResult" JSONB NOT NULL,
    "riskPrediction" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "incidentId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "Simulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "incidentId" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "previousState" JSONB,
    "newState" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "performedById" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateIndex
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Station_stationCode_key" ON "Station"("stationCode");

-- CreateIndex
CREATE INDEX "Station_stationCode_idx" ON "Station"("stationCode");

-- CreateIndex
CREATE INDEX "Station_city_idx" ON "Station"("city");

-- CreateIndex
CREATE INDEX "Station_isActive_idx" ON "Station"("isActive");

-- CreateIndex
CREATE INDEX "Incident_incidentType_idx" ON "Incident"("incidentType");

-- CreateIndex
CREATE INDEX "Incident_status_idx" ON "Incident"("status");

-- CreateIndex
CREATE INDEX "Incident_riskCategory_idx" ON "Incident"("riskCategory");

-- CreateIndex
CREATE INDEX "Incident_reportedAt_idx" ON "Incident"("reportedAt");

-- CreateIndex
CREATE INDEX "Incident_stationId_idx" ON "Incident"("stationId");

-- CreateIndex
CREATE INDEX "Incident_reportedById_idx" ON "Incident"("reportedById");

-- CreateIndex
CREATE INDEX "Incident_severity_idx" ON "Incident"("severity");

-- CreateIndex
CREATE INDEX "Incident_deletedAt_idx" ON "Incident"("deletedAt");

-- CreateIndex
CREATE INDEX "SafetyAnalysis_incidentId_idx" ON "SafetyAnalysis"("incidentId");

-- CreateIndex
CREATE INDEX "SafetyAnalysis_riskCategory_idx" ON "SafetyAnalysis"("riskCategory");

-- CreateIndex
CREATE INDEX "SafetyAnalysis_urgency_idx" ON "SafetyAnalysis"("urgency");

-- CreateIndex
CREATE INDEX "SafetyAnalysis_createdAt_idx" ON "SafetyAnalysis"("createdAt");

-- CreateIndex
CREATE INDEX "SafetyAnalysis_deletedAt_idx" ON "SafetyAnalysis"("deletedAt");

-- CreateIndex
CREATE INDEX "CrowdAnalysis_incidentId_idx" ON "CrowdAnalysis"("incidentId");

-- CreateIndex
CREATE INDEX "CrowdAnalysis_createdAt_idx" ON "CrowdAnalysis"("createdAt");

-- CreateIndex
CREATE INDEX "CrowdAnalysis_deletedAt_idx" ON "CrowdAnalysis"("deletedAt");

-- CreateIndex
CREATE INDEX "RouteAnalysis_incidentId_idx" ON "RouteAnalysis"("incidentId");

-- CreateIndex
CREATE INDEX "RouteAnalysis_createdAt_idx" ON "RouteAnalysis"("createdAt");

-- CreateIndex
CREATE INDEX "RouteAnalysis_deletedAt_idx" ON "RouteAnalysis"("deletedAt");

-- CreateIndex
CREATE INDEX "ResourceAnalysis_incidentId_idx" ON "ResourceAnalysis"("incidentId");

-- CreateIndex
CREATE INDEX "ResourceAnalysis_createdAt_idx" ON "ResourceAnalysis"("createdAt");

-- CreateIndex
CREATE INDEX "ResourceAnalysis_deletedAt_idx" ON "ResourceAnalysis"("deletedAt");

-- CreateIndex
CREATE INDEX "ResponsePlan_incidentId_idx" ON "ResponsePlan"("incidentId");

-- CreateIndex
CREATE INDEX "ResponsePlan_createdAt_idx" ON "ResponsePlan"("createdAt");

-- CreateIndex
CREATE INDEX "ResponsePlan_deletedAt_idx" ON "ResponsePlan"("deletedAt");

-- CreateIndex
CREATE INDEX "AgentExecution_incidentId_idx" ON "AgentExecution"("incidentId");

-- CreateIndex
CREATE INDEX "AgentExecution_agentName_idx" ON "AgentExecution"("agentName");

-- CreateIndex
CREATE INDEX "AgentExecution_executionStatus_idx" ON "AgentExecution"("executionStatus");

-- CreateIndex
CREATE INDEX "AgentExecution_createdAt_idx" ON "AgentExecution"("createdAt");

-- CreateIndex
CREATE INDEX "Simulation_incidentId_idx" ON "Simulation"("incidentId");

-- CreateIndex
CREATE INDEX "Simulation_createdById_idx" ON "Simulation"("createdById");

-- CreateIndex
CREATE INDEX "Simulation_createdAt_idx" ON "Simulation"("createdAt");

-- CreateIndex
CREATE INDEX "Attachment_incidentId_idx" ON "Attachment"("incidentId");

-- CreateIndex
CREATE INDEX "Attachment_uploadedBy_idx" ON "Attachment"("uploadedBy");

-- CreateIndex
CREATE INDEX "Notification_userId_idx" ON "Notification"("userId");

-- CreateIndex
CREATE INDEX "Notification_isRead_idx" ON "Notification"("isRead");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_idx" ON "AuditLog"("entityType");

-- CreateIndex
CREATE INDEX "AuditLog_entityId_idx" ON "AuditLog"("entityId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_performedById_idx" ON "AuditLog"("performedById");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAnalysis" ADD CONSTRAINT "SafetyAnalysis_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrowdAnalysis" ADD CONSTRAINT "CrowdAnalysis_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteAnalysis" ADD CONSTRAINT "RouteAnalysis_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAnalysis" ADD CONSTRAINT "ResourceAnalysis_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResponsePlan" ADD CONSTRAINT "ResponsePlan_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentExecution" ADD CONSTRAINT "AgentExecution_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Simulation" ADD CONSTRAINT "Simulation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_uploadedBy_fkey" FOREIGN KEY ("uploadedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

