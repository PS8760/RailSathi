-- CreateTable
CREATE TABLE "PassengerReport" (
    "id" TEXT NOT NULL,
    "reporterName" TEXT NOT NULL,
    "reporterEmail" TEXT NOT NULL,
    "incidentType" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "trainNumber" TEXT,
    "description" TEXT,
    "agentPayload" JSONB NOT NULL,
    "passengerView" JSONB NOT NULL,
    "authorityView" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassengerReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Announcement_reportId_key" ON "Announcement"("reportId");

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "PassengerReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
