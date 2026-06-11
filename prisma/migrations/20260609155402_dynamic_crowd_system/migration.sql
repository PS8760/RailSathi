-- CreateEnum
CREATE TYPE "TrainType" AS ENUM ('SLOW_LOCAL', 'FAST_LOCAL', 'AC_LOCAL', 'EXPRESS');

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Platform" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "platformNo" INTEGER NOT NULL,
    "trainType" "TrainType" NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1000,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Platform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformRoute" (
    "id" TEXT NOT NULL,
    "platformId" TEXT NOT NULL,
    "fromStationId" TEXT NOT NULL,
    "toStationId" TEXT NOT NULL,
    "travelMins" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiveCrowd" (
    "id" TEXT NOT NULL,
    "platformId" TEXT NOT NULL,
    "crowdPercent" DOUBLE PRECISION NOT NULL,
    "waitingMins" INTEGER NOT NULL,
    "nextTrainTime" TEXT NOT NULL,
    "predicted15" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiveCrowd_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Station_name_key" ON "Station"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Station_code_key" ON "Station"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Platform_stationId_platformNo_key" ON "Platform"("stationId", "platformNo");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformRoute_platformId_toStationId_key" ON "PlatformRoute"("platformId", "toStationId");

-- CreateIndex
CREATE UNIQUE INDEX "LiveCrowd_platformId_key" ON "LiveCrowd"("platformId");

-- AddForeignKey
ALTER TABLE "Platform" ADD CONSTRAINT "Platform_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoute" ADD CONSTRAINT "PlatformRoute_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoute" ADD CONSTRAINT "PlatformRoute_fromStationId_fkey" FOREIGN KEY ("fromStationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformRoute" ADD CONSTRAINT "PlatformRoute_toStationId_fkey" FOREIGN KEY ("toStationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveCrowd" ADD CONSTRAINT "LiveCrowd_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
