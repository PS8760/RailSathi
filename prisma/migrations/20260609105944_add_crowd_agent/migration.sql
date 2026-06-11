-- CreateEnum
CREATE TYPE "CrowdRiskLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('INFO', 'WARNING', 'HIGH', 'CRITICAL');

-- CreateTable
CREATE TABLE "CrowdMetric" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "passengerCount" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "occupancyPercent" DOUBLE PRECISION NOT NULL,
    "riskLevel" "CrowdRiskLevel" NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrowdMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrowdPrediction" (
    "id" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "predicted15Min" INTEGER NOT NULL,
    "predicted30Min" INTEGER NOT NULL,
    "predicted60Min" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrowdPrediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrowdAlert" (
    "id" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrowdAlert_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "CrowdPrediction" ADD CONSTRAINT "CrowdPrediction_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "CrowdMetric"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrowdAlert" ADD CONSTRAINT "CrowdAlert_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "CrowdMetric"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
