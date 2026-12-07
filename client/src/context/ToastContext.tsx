import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, XCircle, X } from "lucide-react";

type Tone = "success" | "error" | "info";
interface Toast { id: number; tone: Tone; message: string }
interface Ctx { toast: (message: string, tone?: Tone) => void }

const ToastCtx = createContext<Ctx | null>(null);
const icons = { success: CheckCircle2, error: XCircle, info: Info };
const colors = { success: "text-ok", error: "text-danger", info: "text-cyan-glow" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((message: string, tone: Tone = "info") => {
    const id = nextId.current++;
    setItems((l) => [...l.slice(-3), { id, tone, message }]);
    window.setTimeout(() => dismiss(id), tone === "error" ? 7000 : 4500);
  }, [dismiss]);
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
        <AnimatePresence>
          {items.map((t) => {
            const Icon = icons[t.tone];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} role={t.tone === "error" ? "alert" : "status"}
                className="glass pointer-events-auto flex w-full max-w-sm items-start gap-3 bg-navy-800/90 px-4 py-3 text-sm">
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${colors[t.tone]}`} aria-hidden />
                <p className="flex-1 text-ink">{t.message}</p>
                <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-ink-faint hover:text-ink"><X className="h-4 w-4" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
