/**
 * Shared in-memory store for passenger reports and announcements.
 * Module-level — survives across all Next.js API route requests in the same process.
 * Replaces the scattered per-route arrays.
 */

export interface StoredReport {
  id: string;
  reporterName: string;
  reporterEmail: string;
  incidentType: string;
  location: string;
  trainNumber: string | null;
  trainName: string | null;
  coachNumber: string | null;
  description: string | null;
  // AI pre-analysis from passenger side (Groq complaint analysis)
  aiAnalysis: {
    isGenuine: boolean;
    confidence: number;
    category: string;
    severity: "INFO" | "WARNING" | "CRITICAL";
    shouldBroadcast: boolean;
    broadcastMessage: string;
    adminNote: string;
    language: string;
  } | null;
  passengerView: unknown;
  authorityView: unknown | null;
  isMock: boolean;
  status: "PENDING" | "REVIEWED" | "ACTIONED";
  // Authority verification
  verificationStatus: "UNVERIFIED" | "VERIFIED_TRUE" | "DISMISSED_SPAM" | "NEEDS_INVESTIGATION";
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  announcement: { id: string; title: string } | null;
}

export interface StoredAnnouncement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  report: { incidentType: string; location: string; trainNumber: string | null };
}

// ─── Singleton state ──────────────────────────────────────────────────────────

const _reports: StoredReport[] = [];
const _announcements: StoredAnnouncement[] = [];

// SSE subscriber sets — functions called when new data arrives
const _reportSubscribers = new Set<(r: StoredReport) => void>();
const _announcementSubscribers = new Set<(a: StoredAnnouncement) => void>();

// ─── Reports ──────────────────────────────────────────────────────────────────

export function addReport(report: StoredReport): void {
  _reports.unshift(report);
  _reportSubscribers.forEach(fn => fn(report));
}

export function getReports(): StoredReport[] {
  return _reports.slice(0, 50);
}

export function getReportById(id: string): StoredReport | undefined {
  return _reports.find(r => r.id === id);
}

export function updateReportStatus(id: string, status: StoredReport["status"], ann?: { id: string; title: string }): void {
  const r = _reports.find(r => r.id === id);
  if (!r) return;
  r.status = status;
  if (ann) r.announcement = ann;
}

export function updateVerification(
  id: string,
  verificationStatus: StoredReport["verificationStatus"],
  verifiedBy: string,
): void {
  const r = _reports.find(r => r.id === id);
  if (!r) return;
  r.verificationStatus = verificationStatus;
  r.verifiedBy = verifiedBy;
  r.verifiedAt = new Date().toISOString();
  r.status = "REVIEWED";
  // Notify subscribers of status change
  _reportSubscribers.forEach(fn => fn(r));
}

export function subscribeReports(fn: (r: StoredReport) => void): () => void {
  _reportSubscribers.add(fn);
  return () => _reportSubscribers.delete(fn);
}

// ─── Announcements ────────────────────────────────────────────────────────────

export function addAnnouncement(ann: StoredAnnouncement): void {
  _announcements.unshift(ann);
  _announcementSubscribers.forEach(fn => fn(ann));
}

export function getAnnouncements(): StoredAnnouncement[] {
  return _announcements.slice(0, 20);
}

export function subscribeAnnouncements(fn: (a: StoredAnnouncement) => void): () => void {
  _announcementSubscribers.add(fn);
  return () => _announcementSubscribers.delete(fn);
}
