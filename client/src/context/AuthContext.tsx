import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import type { Role, User } from "@/lib/types";

interface Ctx { user: User | null; loading: boolean; setUser: (u: User | null) => void; logout: () => Promise<void> }
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    api.get<{ user?: User | null }>("/auth/me")
      .then((r) => { if (live) setUser(r.data?.user ?? null); })
      .catch(() => { if (live) setUser(null); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  const logout = useCallback(async () => { try { await api.post("/auth/logout", {}); } finally { setUser(null); } }, []);
  const value = useMemo(() => ({ user, loading, setUser, logout }), [user, loading, logout]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}

/** Route guard. Unauthenticated visitors are sent to /login and returned here afterwards; wrong-role users see the 404 route. */
export function RequireAuth({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="container-page py-24" role="status" aria-label="Checking your session"><div className="h-8 w-48 animate-pulse rounded-lg bg-white/[0.06]" /></div>;
  if (!user) return <Navigate to={`/login?${role === "admin" ? "as=admin&" : ""}next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (role && user.role !== role) return <Navigate to={`/login?as=${role}&next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <>{children}</>;
}
