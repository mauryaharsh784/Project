import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PurchaseDialog } from "@/components/checkout/PurchaseDialog";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import type { Product } from "@/lib/types";

const Ctx = createContext<{ open: (p: Product) => void } | null>(null);

export function PurchaseProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null);
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const loc = useLocation();

  const open = useCallback((p: Product) => {
    if (loading) return;
    if (!user) { toast("Log in or create an account to buy. It only takes a minute.", "info"); navigate(`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`); return; }
    setProduct(p);
  }, [user, loading, toast, navigate, loc.pathname, loc.search]);
  const value = useMemo(() => ({ open }), [open]);

  return <Ctx.Provider value={value}>{children}{product && <PurchaseDialog product={product} onClose={() => setProduct(null)} />}</Ctx.Provider>;
}

export function usePurchase() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePurchase must be used inside <PurchaseProvider>");
  return c;
}
