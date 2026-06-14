"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";

// ─── Role definitions ────────────────────────────────────────────────────────
export type UserRole =
  | "admin"
  | "operations_officer"
  | "station_manager"
  | "passenger";

export type UIAccess = "full" | "limited" | "none";

export interface RoleConfig {
  label: string;
  priority: "Highest" | "High" | "Medium" | "Low";
  uiAccess: UIAccess;
  badge: string;
  badgeColor: string;
  description: string;
}

/** Roles that belong to railway authority staff. */
export const AUTHORITY_ROLES: UserRole[] = [
  "operations_officer",
  "admin",
  "station_manager",
];

export const ROLE_CONFIG: Record<UserRole, RoleConfig> = {
  operations_officer: {
    label: "Operations Officer",
    priority: "Highest",
    uiAccess: "full",
    badge: "OPS",
    badgeColor: "#2563EB",
    description: "Full access — command center, agent intelligence, simulation",
  },
  admin: {
    label: "Admin",
    priority: "High",
    uiAccess: "full",
    badge: "ADM",
    badgeColor: "#7C3AED",
    description: "Full access — system configuration, user management",
  },
  station_manager: {
    label: "Station Manager",
    priority: "Medium",
    uiAccess: "limited",
    badge: "STN",
    badgeColor: "#F59E0B",
    description: "Limited access — station-level view and incident reports",
  },
  passenger: {
    label: "Passenger",
    priority: "Low",
    uiAccess: "none",
    badge: "PAX",
    badgeColor: "#0EA5E9",
    description: "Real-time train updates, delay alerts, and platform info",
  },
};

// ─── Hardcoded demo users ─────────────────────────────────────────────────────
export interface DemoUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  station?: string;
  employeeId?: string;
  avatar: string;
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: "u001",
    name: "Arjun Mehta",
    email: "ops@railsathi.in",
    password: "ops@2025",
    role: "operations_officer",
    station: "Mumbai Central",
    employeeId: "OPS-2841",
    avatar: "AM",
  },
  {
    id: "u002",
    name: "Priya Sharma",
    email: "admin@railsathi.in",
    password: "admin@2025",
    role: "admin",
    station: "Central HQ",
    employeeId: "ADM-0012",
    avatar: "PS",
  },
  {
    id: "u003",
    name: "Ravi Kulkarni",
    email: "station@railsathi.in",
    password: "station@2025",
    role: "station_manager",
    station: "Dadar",
    employeeId: "STN-4471",
    avatar: "RK",
  },
  {
    id: "u004",
    name: "Sneha Patil",
    email: "passenger@railsathi.in",
    password: "pass@2025",
    role: "passenger",
    avatar: "SP",
  },
];
interface AuthState {
  user: DemoUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string }>;
  signup: (data: SignupData) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  roleConfig: RoleConfig | null;
}

export interface SignupData {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  employeeId?: string;
  station?: string;
}

// ─── Context ──────────────────────────────────────────────────────────────────
const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "railsathi_session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true,
  });

  // Restore session from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const user: DemoUser = JSON.parse(stored);
        setState({ user, isAuthenticated: true, isLoading: false });
        return;
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setState((s) => ({ ...s, isLoading: false }));
  }, []);

  const login = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ success: boolean; error?: string }> => {
      // Simulate network latency
      await new Promise((r) => setTimeout(r, 800));

      const found = DEMO_USERS.find(
        (u) =>
          u.email.toLowerCase() === email.toLowerCase() &&
          u.password === password
      );

      if (!found) {
        return { success: false, error: "Invalid credentials. Please try again." };
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(found));
      setState({ user: found, isAuthenticated: true, isLoading: false });
      return { success: true };
    },
    []
  );

  const signup = useCallback(
    async (data: SignupData): Promise<{ success: boolean; error?: string }> => {
      await new Promise((r) => setTimeout(r, 1000));

      const exists = DEMO_USERS.find(
        (u) => u.email.toLowerCase() === data.email.toLowerCase()
      );
      if (exists) {
        return { success: false, error: "An account with this email already exists." };
      }

      // For demo: create ephemeral session
      const newUser: DemoUser = {
        id: `u${Date.now()}`,
        name: data.name,
        email: data.email,
        password: data.password,
        role: data.role,
        station: data.station,
        employeeId: data.employeeId,
        avatar: data.name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .slice(0, 2),
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
      setState({ user: newUser, isAuthenticated: true, isLoading: false });
      return { success: true };
    },
    []
  );

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState({ user: null, isAuthenticated: false, isLoading: false });
  }, []);

  const roleConfig = state.user ? ROLE_CONFIG[state.user.role] : null;

  return (
    <AuthContext.Provider
      value={{ ...state, login, signup, logout, roleConfig }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

// ─── apiFetch — authenticated fetch wrapper ───────────────────────────────────
//
// In this project the Next.js API routes act as a proxy to the NestJS backend.
// We keep the same useApiFetch interface as the updated project so the
// dashboard components are interchangeable.

const NEXT_API_BASE = "/api";

export function useApiFetch() {
  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers);
      headers.set("Content-Type", headers.get("Content-Type") ?? "application/json");

      return fetch(`${NEXT_API_BASE}${path}`, { ...init, headers });
    },
    [],
  );

  return { apiFetch };
}
