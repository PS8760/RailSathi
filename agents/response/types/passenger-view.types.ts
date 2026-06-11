/**
 * passenger-view.types.ts
 *
 * Passenger-safe view of an incident response.
 *
 * Rules:
 *   - No operational jargon (no "riskLevel", "hazard codes", "resource gaps")
 *   - No internal metrics (no confidence scores, no agent names)
 *   - No authority-only information (no escalation decisions, no action plans)
 *   - All content must be suitable for public broadcast (PA, display boards, app)
 *   - Language must be calm, clear, and actionable
 */

// ─── Service impact ───────────────────────────────────────────────────────────

export type TrainImpactType = "ON_TIME" | "DELAYED" | "CANCELLED" | "REROUTED";

export interface AffectedServiceInfo {
  /** Train number e.g. "12951" */
  trainNumber: string;
  /** Type of impact on this service */
  impact: TrainImpactType;
  /** Delay in minutes (0 if ON_TIME or CANCELLED) */
  delayMinutes: number;
  /** Whether an alternative route/platform is available */
  alternativeAvailable: boolean;
  /** Human-readable alternative details e.g. "Platform 5 via Loop Line" */
  alternativeDetails: string | null;
}

// ─── Platform guidance ────────────────────────────────────────────────────────

export interface PlatformGuidance {
  /** Platform identifier e.g. "P3" */
  platformId: string;
  /** Human-readable name e.g. "Platform 3" */
  platformName: string;
  /** Current status for this platform */
  status: "OPEN" | "CONGESTED" | "AVOID" | "CLOSED";
  /** Short instruction for passengers approaching this platform */
  advice: string;
}

// ─── Contact / support ────────────────────────────────────────────────────────

export interface ContactPoint {
  /** Role or location e.g. "Help Desk", "Platform Staff", "Emergency Services" */
  label: string;
  /** Optional phone number or location */
  detail: string | null;
}

// ─── Severity vocabulary — passenger-friendly ─────────────────────────────────

/**
 * Maps from internal priority/risk to a passenger-safe severity label.
 * NORMAL      — no disruption; informational only
 * DISRUPTION  — delays or minor service changes
 * MAJOR_DISRUPTION — significant delays, cancellations, rerouting
 * EMERGENCY   — evacuation or immediate safety action required
 */
export type PassengerSeverity = "NORMAL" | "DISRUPTION" | "MAJOR_DISRUPTION" | "EMERGENCY";

// ─── Passenger View ───────────────────────────────────────────────────────────

/**
 * The passenger-safe view of an incident response.
 *
 * This object contains ONLY what a passenger needs to know:
 *   - What is happening (in plain language)
 *   - Which trains are affected and how
 *   - What they should do
 *   - Where to go and what alternatives exist
 *   - When the situation is expected to resolve
 *   - Who to contact for help
 *
 * This object must NEVER contain:
 *   - Risk levels, priority scores, or internal severity codes
 *   - Hazard codes or technical system identifiers
 *   - Escalation decisions or authority action plans
 *   - Resource deployment details
 *   - Confidence scores or AI metadata
 */
export interface PassengerView {
  /** The incident this view relates to */
  incidentId: string;
  /** ISO-8601 timestamp when this view was generated */
  generatedAt: string;

  // ── What is happening ──────────────────────────────────────────────────────

  /** One-line plain-English headline suitable for display boards */
  headline: string;

  /** 1-2 sentence situation description. Calm, no jargon. */
  currentSituation: string;

  /** Passenger-friendly severity label */
  severity: PassengerSeverity;

  // ── Service impact ─────────────────────────────────────────────────────────

  /** All trains affected, with impact type and alternatives */
  affectedServices: AffectedServiceInfo[];

  /** Total number of affected services (convenience field) */
  affectedServiceCount: number;

  /** Estimated minutes until normal operations resume */
  estimatedResolutionMinutes: number;

  /** ISO-8601 time when normal service is estimated to resume */
  estimatedNormalServiceAt: string;

  // ── What passengers should do ──────────────────────────────────────────────

  /**
   * Ordered list of instructions for passengers.
   * e.g. ["Please remain calm and follow staff instructions.",
   *        "Avoid Platform 3. Use Platform 5 as an alternative.",
   *        "Monitor display boards for live updates."]
   */
  instructions: string[];

  /**
   * Safety alert — only present when evacuationRequired = true.
   * When present, this should be the FIRST thing displayed.
   */
  safetyAlert: string | null;

  // ── Where to go ───────────────────────────────────────────────────────────

  /** Per-platform guidance for navigating the station */
  platformGuidance: PlatformGuidance[];

  /**
   * Rerouting advice in plain English.
   * e.g. "Alternative routing is available via Platform 5 using the Loop Line."
   * null if no rerouting applies.
   */
  reroutingAdvice: string | null;

  // ── Support ───────────────────────────────────────────────────────────────

  /**
   * Support available at the station, in plain language.
   * e.g. ["Station staff are available on all platforms.",
   *        "A medical team is on site.",
   *        "The help desk is open for rebooking."]
   */
  supportAvailable: string[];

  /** Who to contact for help */
  contactPoints: ContactPoint[];

  // ── Update cadence ────────────────────────────────────────────────────────

  /** ISO-8601 time when the next update is expected */
  nextUpdateExpectedAt: string;

  /**
   * Full formatted passenger advisory (six-section Indian Railways format).
   * Suitable for PA broadcast, display boards, and push notifications.
   */
  broadcastMessage: string;
}
