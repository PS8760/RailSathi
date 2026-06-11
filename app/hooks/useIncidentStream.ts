"use client";

/**
 * useIncidentStream
 *
 * Connects to the backend SSE stream for a specific incident and channel.
 * Automatically handles:
 *   - Authentication (attaches Bearer token via EventSource polyfill)
 *   - Reconnection (native EventSource retries automatically)
 *   - Channel routing (PASSENGER vs AUTHORITY)
 *   - Message parsing and typed delivery
 *   - Heartbeat ignoring
 *   - Cleanup on unmount
 *
 * Usage — Passenger:
 *   const { latestPassengerView, severity, isConnected } = useIncidentStream(incidentId, "PASSENGER");
 *
 * Usage — Authority:
 *   const { latestAuthorityView, isConnected } = useIncidentStream(incidentId, "AUTHORITY");
 *
 * Why not native EventSource?
 *   Native EventSource doesn't support custom headers (no Bearer token).
 *   We use a fetch-based polyfill that holds an open streaming response
 *   and fires synthetic MessageEvents. No extra package needed — uses
 *   the Fetch API which is available in all modern browsers.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import type { PassengerView } from "../../agents/response/types/passenger-view.types";
import type { AuthorityView }  from "../../agents/response/types/authority-view.types";

// ─── Types ────────────────────────────────────────────────────────────────────

export type StreamChannel = "PASSENGER" | "AUTHORITY";
export type StreamStatus  = "CONNECTING" | "CONNECTED" | "RECONNECTING" | "CLOSED" | "ERROR";

interface SseEnvelope {
  event:      string;
  channel:    StreamChannel;
  data:       unknown;
  timestamp:  string;
  incidentId: string | null;
}

interface UseIncidentStreamReturn {
  /** Latest passenger view pushed from the server */
  latestPassengerView: PassengerView | null;
  /** Latest authority view pushed from the server */
  latestAuthorityView: AuthorityView | null;
  /** Raw stream status */
  status: StreamStatus;
  /** Shorthand: stream is open and receiving */
  isConnected: boolean;
  /** Most recent error message, if any */
  error: string | null;
  /** Manually close the stream */
  close: () => void;
}

const API_BASE  = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const MAX_RETRY = 5;
const BASE_DELAY_MS = 2_000; // exponential back-off starting point

// ─── Token helper (reads from localStorage without importing AuthContext) ─────
function getStoredAccessToken(): string | null {
  try { return localStorage.getItem("railsathi_access_token"); }
  catch { return null; }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useIncidentStream(
  incidentId: string | null,
  channel: StreamChannel,
): UseIncidentStreamReturn {
  const [latestPassengerView, setLatestPassengerView] = useState<PassengerView | null>(null);
  const [latestAuthorityView, setLatestAuthorityView] = useState<AuthorityView | null>(null);
  const [status,  setStatus]  = useState<StreamStatus>("CONNECTING");
  const [error,   setError]   = useState<string | null>(null);

  const abortRef   = useRef<AbortController | null>(null);
  const retryRef   = useRef(0);
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closedRef  = useRef(false);

  const close = useCallback(() => {
    closedRef.current = true;
    abortRef.current?.abort();
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus("CLOSED");
  }, []);

  const connect = useCallback(async () => {
    if (!incidentId || closedRef.current) return;

    const token = getStoredAccessToken();
    if (!token) {
      setStatus("ERROR");
      setError("No access token — please log in.");
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus(retryRef.current > 0 ? "RECONNECTING" : "CONNECTING");

    const path = channel === "PASSENGER"
      ? `/incidents/${incidentId}/stream/passenger`
      : `/incidents/${incidentId}/stream/authority`;

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal:  ctrl.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} — ${res.statusText}`);
      }
      if (!res.body) {
        throw new Error("No response body — SSE not supported.");
      }

      setStatus("CONNECTED");
      setError(null);
      retryRef.current = 0;

      // Read the stream line by line
      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer    = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? ""; // keep incomplete last line

        let currentEvent = "";
        let currentData  = "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            currentData = line.slice(5).trim();
          } else if (line === "") {
            // Empty line = end of message
            if (currentData) {
              try {
                const envelope: SseEnvelope = JSON.parse(currentData);
                handleMessage(currentEvent || envelope.event, envelope);
              } catch {
                // Malformed JSON — ignore
              }
            }
            currentEvent = "";
            currentData  = "";
          }
        }
      }

      // Stream ended cleanly
      if (!closedRef.current) {
        scheduleReconnect();
      }

    } catch (err: unknown) {
      if ((err as Error).name === "AbortError") return; // manual close — don't reconnect

      const msg = (err as Error).message ?? "Stream error";
      setError(msg);

      if (retryRef.current < MAX_RETRY && !closedRef.current) {
        scheduleReconnect();
      } else {
        setStatus("ERROR");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentId, channel]);

  const scheduleReconnect = useCallback(() => {
    if (closedRef.current) return;
    retryRef.current += 1;
    const delay = Math.min(BASE_DELAY_MS * 2 ** (retryRef.current - 1), 30_000);
    setStatus("RECONNECTING");
    timerRef.current = setTimeout(connect, delay);
  }, [connect]);

  function handleMessage(event: string, envelope: SseEnvelope): void {
    if (event === "HEARTBEAT" || envelope.event === "HEARTBEAT") return;

    if (event === "incident.analysis.ready" || envelope.event === "incident.analysis.ready") {
      if (channel === "PASSENGER") {
        setLatestPassengerView(envelope.data as PassengerView);
      } else {
        setLatestAuthorityView(envelope.data as AuthorityView);
      }
    }
    // Other events (incident.created, incident.resolved) can be handled here
  }

  // Start stream on mount / incidentId change
  useEffect(() => {
    if (!incidentId) return;
    closedRef.current = false;
    retryRef.current  = 0;
    connect();

    return () => {
      closedRef.current = true;
      abortRef.current?.abort();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [incidentId, channel, connect]);

  return {
    latestPassengerView,
    latestAuthorityView,
    status,
    isConnected: status === "CONNECTED",
    error,
    close,
  };
}
