"use client";

/**
 * useIncidentAnalysis
 *
 * Calls POST /api/agents/response/ai-analyze and returns the full
 * GeminiIncidentAnalysis (passengerView + authorityView).
 *
 * Refreshes automatically on a configurable interval.
 * Deduplicates concurrent calls.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { PassengerView } from "@/agents/response/types/passenger-view.types";
import type { AuthorityView } from "@/agents/response/types/authority-view.types";

export interface IncidentInput {
  incidentId: string;
  safety: unknown;
  crowd: unknown;
  route: unknown;
  resources: unknown;
}

export interface IncidentAnalysisResult {
  analysis: unknown;
  passengerView: PassengerView;
  authorityView: AuthorityView;
  model: string;
  latencyMs: number;
  generatedAt: string;
  isMockResponse?: true;
}

interface UseIncidentAnalysisOptions {
  /** Polling interval in ms. 0 = no polling. Default: 0 */
  refreshIntervalMs?: number;
}

interface UseIncidentAnalysisReturn {
  data: IncidentAnalysisResult | null;
  passengerView: PassengerView | null;
  authorityView: AuthorityView | null;
  isLoading: boolean;
  error: string | null;
  isMock: boolean;
  lastFetchedAt: Date | null;
  refetch: () => Promise<void>;
}

export function useIncidentAnalysis(
  input: IncidentInput | null,
  options: UseIncidentAnalysisOptions = {},
): UseIncidentAnalysisReturn {
  const { refreshIntervalMs = 0 } = options;

  const [data, setData]             = useState<IncidentAnalysisResult | null>(null);
  const [isLoading, setIsLoading]   = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const inFlightRef = useRef(false);

  const doFetch = useCallback(async () => {
    if (!input || inFlightRef.current) return;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/agents/response/ai-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error?.message ?? `Request failed (${res.status})`);
        return;
      }

      const body = await res.json();
      const result: IncidentAnalysisResult = body?.data ?? body;
      setData(result);
      setLastFetchedAt(new Date());
    } catch {
      setError("Network error — unable to reach the server.");
    } finally {
      setIsLoading(false);
      inFlightRef.current = false;
    }
  }, [input]);

  // Initial fetch
  useEffect(() => {
    if (input) doFetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input?.incidentId]);

  // Polling
  useEffect(() => {
    if (!refreshIntervalMs || !input) return;
    const id = setInterval(doFetch, refreshIntervalMs);
    return () => clearInterval(id);
  }, [doFetch, refreshIntervalMs, input]);

  return {
    data,
    passengerView: data?.passengerView ?? null,
    authorityView: data?.authorityView ?? null,
    isLoading,
    error,
    isMock: data?.isMockResponse === true,
    lastFetchedAt,
    refetch: doFetch,
  };
}
