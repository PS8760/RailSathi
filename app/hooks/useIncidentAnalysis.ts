"use client";

/**
 * useIncidentAnalysis
 *
 * Calls POST /api/agents/response/ai-analyze and returns the full
 * GeminiIncidentAnalysis (passengerView + authorityView + analysis).
 *
 * Refreshes automatically on a configurable interval.
 * Deduplicates concurrent calls.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { useApiFetch } from "../context/AuthContext";
import type { PassengerView } from "../../agents/response/types/passenger-view.types";
import type { AuthorityView } from "../../agents/response/types/authority-view.types";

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
  const { apiFetch } = useApiFetch();

  const [data, setData]             = useState<IncidentAnalysisResult | null>(null);
  const [isLoading, setIsLoading]   = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const inFlightRef = useRef(false);

  const fetch = useCallback(async () => {
    if (!input || inFlightRef.current) return;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiFetch("/agents/response/ai-analyze", {
        method: "POST",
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
    } catch (e) {
      setError("Network error — unable to reach the server.");
    } finally {
      setIsLoading(false);
      inFlightRef.current = false;
    }
  }, [input, apiFetch]);

  // Initial fetch
  useEffect(() => {
    if (input) fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input?.incidentId]);

  // Polling
  useEffect(() => {
    if (!refreshIntervalMs || !input) return;
    const id = setInterval(fetch, refreshIntervalMs);
    return () => clearInterval(id);
  }, [fetch, refreshIntervalMs, input]);

  return {
    data,
    passengerView: data?.passengerView ?? null,
    authorityView: data?.authorityView ?? null,
    isLoading,
    error,
    isMock: data?.isMockResponse === true,
    lastFetchedAt,
    refetch: fetch,
  };
}
