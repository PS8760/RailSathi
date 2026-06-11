"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";

// ─── Role definitions ────────────────────────────────────────────────────────
export type UserRole =
  | "ADMIN"
  | "OPERATIONS_OFFICER"
  | "STATION_MANAGER";

export type UIAccess = "full" | "limited" | "none";

export interface RoleConfig {
  label: string;
  priority: "Highest" | "High" | "Medium" | "Low";
  uiAccess: UIAccess;
  badge: string;
  badgeColor: string;
  description: string;
}

export const ROLE_CONFIG: Record<UserRole, RoleConfig> = {
  OPERATIONS_OFFICER: {
    label: "Operations Officer",
    priority: "Highest",
    uiAccess: "full",
    badge: "OPS",
    badgeColor: "#2563EB",
    description: "Full access — command center, agent intelligence, simulation",
  },
  ADMIN: {
    label: "Admin",
    priority: "High",
    uiAccess: "full",
    badge: "ADM",
    badgeColor: "#7C3AED",
    description: "Full access — system configuration, user management",
  },
  STATION_MANAGER: {
    label: "Station Manager",
    priority: "Medium",
    uiAccess: "limited",
    badge: "STN",
    badgeColor: "#F59E0B",
    description: "Limited access — station-level view and incident reports",
  },
};

// ─── Auth user ────────────────────────────────────────────────────────────────
export interface AuthUser {
  userId: string;
  role: UserRole;
  email: string;
  name?: string;
}

// ─── Storage keys ─────────────────────────────────────────────────────────────
const ACCESS_TOKEN_KEY  = "railsathi_access_token";
const REFRESH_TOKEN_KEY = "railsathi_refresh_token";
const USER_KEY          = "railsathi_user";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

// ─── Token utilities ──────────────────────────────────────────────────────────

/** Decode a JWT payload without verifying signature (frontend only). */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

/** Return true if the token expires within the next `bufferSeconds` seconds. */
function isTokenExpiringSoon(token: string, bufferSeconds = 60): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return payload.exp * 1000 < Date.now() + bufferSeconds * 1000;
}

// ─── Context types ────────────────────────────────────────────────────────────
interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface SignupData {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  station?: string;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  /** Get a valid access token, refreshing it silently if it's expiring soon. */
  getAccessToken: () => Promise<string | null>;
  roleConfig: RoleConfig | null;
}

// ─── Context ──────────────────────────────────────────────────────────────────
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true,
  });

  // Ref to a pending refresh promise — prevents concurrent refresh calls
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  // ── Restore session from localStorage on mount ───────────────────────────
  useEffect(() => {
    try {
      const storedUser  = localStorage.getItem(USER_KEY);
      const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (storedUser && accessToken && !isTokenExpiringSoon(accessToken, 0)) {
        setState({
          user: JSON.parse(storedUser),
          isAuthenticated: true,
          isLoading: false,
        });
        return;
      }
      // Access token missing or expired — try silent refresh
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      if (refreshToken && storedUser) {
        silentRefresh(refreshToken, JSON.parse(storedUser)).finally(() => {
          setState((s) => ({ ...s, isLoading: false }));
        });
        return;
      }
    } catch {
      clearStorage();
    }
    setState((s) => ({ ...s, isLoading: false }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Proactive refresh: refresh access token 2 minutes before expiry ──────
  useEffect(() => {
    if (!state.isAuthenticated) return;

    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!accessToken) return;

    const payload = decodeJwtPayload(accessToken);
    if (!payload || typeof payload.exp !== "number") return;

    // Schedule refresh 2 minutes before expiry
    const refreshAt = payload.exp * 1000 - Date.now() - 2 * 60 * 1000;
    if (refreshAt <= 0) return; // already expiring — getAccessToken will handle it

    const timer = setTimeout(() => {
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      if (refreshToken && state.user) {
        silentRefresh(refreshToken, state.user).catch(() => {
          // If proactive refresh fails, getAccessToken will retry on next API call
        });
      }
    }, refreshAt);

    return () => clearTimeout(timer);
  }, [state.isAuthenticated, state.user]);

  // ── Core: silent token refresh ────────────────────────────────────────────
  // useCallback with no deps is intentional — this function only touches
  // localStorage and a state setter, never closed-over state values.
  const silentRefresh = useCallback(
    async (refreshToken: string, user: AuthUser): Promise<string | null> => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });

        if (!res.ok) {
          clearStorage();
          setState({ user: null, isAuthenticated: false, isLoading: false });
          return null;
        }

        const body = await res.json();
        const newAccessToken: string = body?.data?.accessToken ?? body?.accessToken;
        if (!newAccessToken) return null;

        localStorage.setItem(ACCESS_TOKEN_KEY, newAccessToken);
        setState({ user, isAuthenticated: true, isLoading: false });
        return newAccessToken;
      } catch {
        return null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── Public: get a valid access token (refreshes silently if needed) ───────
  const getAccessToken = useCallback(async (): Promise<string | null> => {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);

    // Token exists and is not expiring soon — return it directly
    if (token && !isTokenExpiringSoon(token)) return token;

    // Token missing or expiring — deduplicate concurrent refresh calls
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    const storedUser   = localStorage.getItem(USER_KEY);
    if (!refreshToken || !storedUser) return null;

    refreshPromiseRef.current = silentRefresh(
      refreshToken,
      JSON.parse(storedUser),
    ).finally(() => {
      refreshPromiseRef.current = null;
    });

    return refreshPromiseRef.current;
  }, [silentRefresh]);

  // ── Login ─────────────────────────────────────────────────────────────────
  const login = useCallback(
    async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });

        const body = await res.json();

        if (!res.ok) {
          return {
            success: false,
            error: body?.error?.message ?? "Invalid credentials. Please try again.",
          };
        }

        const accessToken: string  = body?.data?.accessToken  ?? body?.accessToken;
        const refreshToken: string = body?.data?.refreshToken ?? body?.refreshToken;

        if (!accessToken) {
          return { success: false, error: "Authentication failed — no token received." };
        }

        // Decode user info from the access token payload
        const payload = decodeJwtPayload(accessToken);
        const user: AuthUser = {
          userId: String(payload?.sub ?? ""),
          role:   (payload?.role as UserRole) ?? "STATION_MANAGER",
          email,
        };

        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
        if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
        localStorage.setItem(USER_KEY, JSON.stringify(user));

        setState({ user, isAuthenticated: true, isLoading: false });
        return { success: true };
      } catch {
        return { success: false, error: "Unable to reach the server. Please check your connection." };
      }
    },
    [],
  );

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(() => {
    clearStorage();
    setState({ user: null, isAuthenticated: false, isLoading: false });
  }, []);

  const roleConfig = state.user ? ROLE_CONFIG[state.user.role] ?? null : null;

  return (
    <AuthContext.Provider value={{ ...state, login, logout, getAccessToken, roleConfig }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

// ─── Utility ──────────────────────────────────────────────────────────────────
function clearStorage() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// ─── apiFetch — authenticated fetch wrapper ───────────────────────────────────
//
// Usage:
//   const { apiFetch } = useApiFetch();
//   const data = await apiFetch("/agents/response/ai-analyze", { method: "POST", body: JSON.stringify(payload) });
//
// Automatically:
//   1. Calls getAccessToken() which silently refreshes if expiring
//   2. Attaches Authorization: Bearer <token>
//   3. On 401: retries once with a fresh token (handles race where token expired
//      between the getAccessToken() check and the actual request)
//   4. On second 401: clears session and redirects to login

export function useApiFetch() {
  const { getAccessToken, logout } = useAuth();

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}): Promise<Response> => {
      const makeRequest = async (token: string | null): Promise<Response> => {
        const headers = new Headers(init.headers);
        headers.set("Content-Type", headers.get("Content-Type") ?? "application/json");
        if (token) headers.set("Authorization", `Bearer ${token}`);

        return fetch(`${API_BASE}${path}`, { ...init, headers });
      };

      const token = await getAccessToken();
      const res   = await makeRequest(token);

      // Token was valid at check time but expired before the request landed
      // (clock skew, slow network). Retry once with a forced refresh.
      if (res.status === 401) {
        const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
        const storedUser   = localStorage.getItem(USER_KEY);
        if (refreshToken && storedUser) {
          const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
          });
          if (refreshRes.ok) {
            const body = await refreshRes.json();
            const newToken: string = body?.data?.accessToken ?? body?.accessToken;
            if (newToken) {
              localStorage.setItem(ACCESS_TOKEN_KEY, newToken);
              return makeRequest(newToken); // second attempt
            }
          }
        }
        // Second 401 or refresh failed — session is dead
        logout();
      }

      return res;
    },
    [getAccessToken, logout],
  );

  return { apiFetch };
}
