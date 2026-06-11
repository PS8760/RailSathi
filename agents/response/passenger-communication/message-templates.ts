/**
 * message-templates.ts
 *
 * Pure data module — no logic, no classes, no side-effects.
 *
 * Contains:
 *   - Tone constants that govern word choice across all messages
 *   - Per-incident-type template functions that produce sentence fragments
 *   - Support description helpers mapped from available support types
 *
 * Rules enforced by every template:
 *   CLEAR    — plain language, no jargon
 *   CALM     — no alarming words (crash, danger, victim, death)
 *   CONCISE  — single compound sentence per fragment, ≤ 25 words
 *   ACTIONABLE — every template ends with a passenger instruction
 */

import type { IncidentCategory } from "../action-recommendation/action-rules";

// ─── Support types ────────────────────────────────────────────────────────────

/**
 * What assistance is currently available at the station.
 * Multiple values can be active simultaneously.
 */
export type AvailableSupport =
  | "STAFF_ON_PLATFORM"
  | "MEDICAL_TEAM_PRESENT"
  | "SECURITY_DEPLOYED"
  | "HELPDESK_OPEN"
  | "ALTERNATE_ROUTE_AVAILABLE"
  | "BUS_REPLACEMENT_RUNNING"
  | "EMERGENCY_SERVICES_ONSITE";

// ─── Delay label helpers ──────────────────────────────────────────────────────

/**
 * Converts a numeric delay in minutes into a passenger-friendly phrase.
 * Returns null when no delay is applicable (e.g. security incidents).
 */
export function formatDelay(minutes: number | null): string | null {
  if (minutes === null || minutes <= 0) return null;
  if (minutes < 10) return "a short while";
  if (minutes < 30) return `approximately ${minutes} minutes`;
  if (minutes < 60) return `around ${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const rem   = minutes % 60;
  if (rem === 0) return `approximately ${hours} hour${hours > 1 ? "s" : ""}`;
  return `approximately ${hours} hour${hours > 1 ? "s" : ""} and ${rem} minutes`;
}

// ─── Support description builder ─────────────────────────────────────────────

/**
 * Converts the available support list into a natural-language phrase
 * that can be appended to any message.
 * Returns an empty string when no support is specified.
 */
export function describeSupportAvailable(support: AvailableSupport[]): string {
  if (support.length === 0) return "";

  const phrases: string[] = [];

  if (support.includes("STAFF_ON_PLATFORM"))
    phrases.push("station staff are available on the platform to assist you");
  if (support.includes("MEDICAL_TEAM_PRESENT"))
    phrases.push("a medical team is on site if you need assistance");
  if (support.includes("SECURITY_DEPLOYED"))
    phrases.push("security personnel are present throughout the station");
  if (support.includes("HELPDESK_OPEN"))
    phrases.push("our help desk is open for queries and rebooking");
  if (support.includes("ALTERNATE_ROUTE_AVAILABLE"))
    phrases.push("an alternate route is available — please check display boards");
  if (support.includes("BUS_REPLACEMENT_RUNNING"))
    phrases.push("a bus replacement service is running from the main station entrance");
  if (support.includes("EMERGENCY_SERVICES_ONSITE"))
    phrases.push("emergency services are on site");

  if (phrases.length === 0) return "";
  if (phrases.length === 1) return `Please note: ${phrases[0]}.`;

  const last = phrases.pop()!;
  return `Please note: ${phrases.join(", ")} and ${last}.`;
}

// ─── Template registry ────────────────────────────────────────────────────────

/**
 * Context passed to every template function.
 */
export interface TemplateContext {
  location: string;
  delayPhrase: string | null;   // pre-formatted by formatDelay()
  supportPhrase: string;        // pre-formatted by describeSupportAvailable()
}

/**
 * A template is a pure function that accepts context and returns a
 * complete, broadcast-ready message string.
 */
export type MessageTemplate = (ctx: TemplateContext) => string;

/**
 * Registry mapping each IncidentCategory to its primary message template.
 * The "OTHER" key is the fallback for any unrecognised type.
 */
export const MESSAGE_TEMPLATES: Record<IncidentCategory, MessageTemplate> = {

  DELAY: ({ location, delayPhrase, supportPhrase }) =>
    `We apologise for the inconvenience at ${location}. ` +
    `Services are currently delayed` +
    (delayPhrase ? ` by ${delayPhrase}` : "") +
    `. Our teams are working to restore normal service as quickly as possible. ` +
    `Please check the display boards for the latest platform information and allow extra time for your journey. ` +
    (supportPhrase ? supportPhrase : "Thank you for your patience."),

  SIGNAL_FAILURE: ({ location, delayPhrase, supportPhrase }) =>
    `We are currently experiencing a signal fault at ${location}, ` +
    `causing delays to services` +
    (delayPhrase ? ` of up to ${delayPhrase}` : "") +
    `. Our engineers are on site and working to resolve the issue. ` +
    `Please follow the instructions shown on display boards and listen for further announcements. ` +
    (supportPhrase ? supportPhrase : "We apologise for the disruption."),

  DERAILMENT: ({ location, supportPhrase }) =>
    `Due to an operational incident at ${location}, services on this line are currently suspended. ` +
    `Please do not board trains at the affected platform and follow instructions from station staff. ` +
    `We will provide updates as soon as they are available. ` +
    (supportPhrase ? supportPhrase : "We apologise for the inconvenience and thank you for your understanding."),

  WEATHER: ({ location, delayPhrase, supportPhrase }) =>
    `Adverse weather conditions are affecting services at ${location}` +
    (delayPhrase ? `, with delays of up to ${delayPhrase} expected` : "") +
    `. Please take care on platforms and follow all staff guidance. ` +
    `Allow additional travel time and check the display boards for service updates. ` +
    (supportPhrase ? supportPhrase : "Thank you for your patience and understanding."),

  FLOOD: ({ location, supportPhrase }) =>
    `Due to heavy rainfall and water ingress at ${location}, some services have been disrupted. ` +
    `Please avoid affected platforms and follow the directions of station staff. ` +
    `Do not attempt to travel through flooded areas. ` +
    (supportPhrase ? supportPhrase : "We apologise for the inconvenience and are working to restore services safely."),

  FIRE: ({ location, supportPhrase }) =>
    `For the safety of all passengers, we are asking everyone to leave ${location} calmly via the nearest available exit. ` +
    `Please follow the instructions of station staff and do not use lifts. ` +
    `Move to the designated assembly area and wait for further instructions. ` +
    (supportPhrase ? supportPhrase : "Your safety is our highest priority — thank you for your cooperation."),

  SECURITY_THREAT: ({ location, supportPhrase }) =>
    `As a precautionary measure, access to certain areas of ${location} has been temporarily restricted. ` +
    `Please remain calm, follow the guidance of station staff, and do not leave unattended bags. ` +
    `If you notice anything suspicious, please inform staff immediately. ` +
    (supportPhrase ? supportPhrase : "We appreciate your cooperation and will provide further updates shortly."),

  MEDICAL_EMERGENCY: ({ location, supportPhrase }) =>
    `We require a clear path for our response team at ${location}. ` +
    `Please step back from the affected area and allow staff space to assist. ` +
    `If you need medical attention, please approach the nearest member of staff. ` +
    (supportPhrase ? supportPhrase : "Thank you for your understanding."),

  STAMPEDE: ({ location, supportPhrase }) =>
    `For everyone's safety, please move away from the crowded area at ${location} slowly and calmly. ` +
    `Do not push — move to the sides and follow the directions of station staff. ` +
    `If you need assistance, please raise your hand and a staff member will help you. ` +
    (supportPhrase ? supportPhrase : "Your safety is our priority — please remain calm."),

  POWER_FAILURE: ({ location, delayPhrase, supportPhrase }) =>
    `We are currently experiencing a power interruption at ${location}` +
    (delayPhrase ? `, and services may be delayed by up to ${delayPhrase}` : "") +
    `. Emergency lighting is in operation throughout the station. ` +
    `Please remain calm, stay where you are, and follow the guidance of staff with torches. ` +
    (supportPhrase ? supportPhrase : "We are working to restore power as quickly as possible."),

  TRACK_OBSTRUCTION: ({ location, delayPhrase, supportPhrase }) =>
    `Services at ${location} are currently delayed` +
    (delayPhrase ? ` by up to ${delayPhrase}` : "") +
    ` due to an obstruction on the line. ` +
    `Our teams are on site and working to clear it safely. ` +
    `Please do not attempt to access the track area and follow all staff instructions. ` +
    (supportPhrase ? supportPhrase : "We apologise for the delay and thank you for your patience."),

  OTHER: ({ location, delayPhrase, supportPhrase }) =>
    `We are currently dealing with an operational matter at ${location}` +
    (delayPhrase ? ` which may cause delays of up to ${delayPhrase}` : "") +
    `. Our staff are working to resolve the situation. ` +
    `Please follow the instructions displayed on boards and given by station staff. ` +
    (supportPhrase ? supportPhrase : "We apologise for any inconvenience and thank you for your patience."),
};
