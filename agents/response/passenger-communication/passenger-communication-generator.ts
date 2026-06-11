import { Injectable } from "@nestjs/common";

import {
  MESSAGE_TEMPLATES,
  formatDelay,
  describeSupportAvailable,
  type AvailableSupport,
} from "./message-templates";
import type { IncidentCategory } from "../action-recommendation/action-rules";

// ─── Public input / output types ─────────────────────────────────────────────

export interface PassengerCommunicationInput {
  /** Type of incident — drives template selection. */
  incidentType: IncidentCategory;
  /**
   * Human-readable station or platform name, e.g. "Mumbai Central – Platform 3".
   * Included verbatim in the generated message.
   */
  location: string;
  /**
   * Expected delay in minutes.
   * Pass null or 0 for incident types where delay is not applicable
   * (e.g. SECURITY_THREAT, FIRE).
   */
  expectedDelayMinutes: number | null;
  /**
   * What support is currently available at the station.
   * Used to append a factual, reassuring note at the end of the message.
   */
  availableSupport: AvailableSupport[];
}

export interface PassengerCommunicationOutput {
  /** Broadcast-ready, human-friendly passenger message. */
  message: string;
  /** Incident type used to select the template. */
  incidentType: IncidentCategory;
  /** Cleaned location string as it appears in the message. */
  location: string;
  /** Formatted delay phrase embedded in the message, or null if not applicable. */
  delayPhrase: string | null;
  /** Support phrase appended to the message, or empty string if none. */
  supportPhrase: string;
  /** ISO-8601 timestamp of generation. */
  generatedAt: string;
}

// ─── Generator ────────────────────────────────────────────────────────────────

@Injectable()
export class PassengerCommunicationGenerator {
  /**
   * Generate a single broadcast-ready passenger message.
   *
   * The message is:
   *   CLEAR      — plain language, no operational jargon
   *   CALM       — avoids alarming vocabulary
   *   CONCISE    — to-the-point, no repetition
   *   ACTIONABLE — always ends with a clear passenger instruction
   *
   * The output object exposes the intermediate phrases so callers can
   * inspect or override individual parts if needed.
   */
  generate(input: PassengerCommunicationInput): PassengerCommunicationOutput {
    this.validateInput(input);

    const location     = this.sanitiseLocation(input.location);
    const delayPhrase  = formatDelay(input.expectedDelayMinutes);
    const supportPhrase = describeSupportAvailable(input.availableSupport);

    // Resolve template — fall back to OTHER for any unrecognised type
    const template =
      MESSAGE_TEMPLATES[input.incidentType] ?? MESSAGE_TEMPLATES["OTHER"];

    const message = template({ location, delayPhrase, supportPhrase }).trim();

    return {
      message,
      incidentType: input.incidentType,
      location,
      delayPhrase,
      supportPhrase,
      generatedAt: new Date().toISOString(),
    };
  }

  // ─── Sanitisation ────────────────────────────────────────────────────────────

  /**
   * Trim and title-case the location string.
   * Prevents a lowercase or accidental-uppercase location from
   * looking unprofessional in a broadcast message.
   */
  private sanitiseLocation(raw: string): string {
    return raw
      .trim()
      .replace(/\s+/g, " ")                          // collapse multiple spaces
      .replace(/\b\w/g, (ch) => ch.toUpperCase());   // title-case each word
  }

  // ─── Validation ──────────────────────────────────────────────────────────────

  private validateInput(input: PassengerCommunicationInput): void {
    if (!input.location || input.location.trim().length === 0) {
      throw new TypeError(
        "PassengerCommunicationGenerator: location must be a non-empty string.",
      );
    }

    if (
      input.expectedDelayMinutes !== null &&
      (typeof input.expectedDelayMinutes !== "number" ||
        !Number.isFinite(input.expectedDelayMinutes) ||
        input.expectedDelayMinutes < 0)
    ) {
      throw new RangeError(
        `PassengerCommunicationGenerator: expectedDelayMinutes must be null or a non-negative number, ` +
        `got ${input.expectedDelayMinutes}.`,
      );
    }
  }
}
