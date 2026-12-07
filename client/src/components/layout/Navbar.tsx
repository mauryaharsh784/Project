
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, UserRound } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { NAV } from "@/lib/site";
import { cn } from "@/lib/cn";

const linkCls = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-white/[0.08] text-ink"
      : "text-ink-muted hover:text-ink"
  );

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { pathname } = useLocation();
  const { user, logout } = useAuth();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
    };

    onScroll();

    window.addEventListener("scroll", onScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleLogout = async () => {
    await logout();
    setOpen(false);
  };

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-colors",
        scrolled || open
          ? "border-white/10 bg-abyss/80 backdrop-blur-xl"
          : "border-transparent"
      )}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />

        {/* Desktop navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              className={linkCls}
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop account section */}
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <div className="flex items-center gap-2 px-2">
                <UserRound className="h-4 w-4 text-ink-muted" />
                <span className="max-w-40 truncate text-sm font-medium text-ink">
                  Hi, {user.name}
                </span>
              </div>

              {user.role === "admin" && (
                <Button
                  to="/admin"
                  variant="ghost"
                  size="sm"
                >
                  Admin
                </Button>
              )}

              <Button
                to="/account"
                variant="ghost"
                size="sm"
              >
                My account
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleLogout()}
              >
                Log out
              </Button>
            </>
          ) : (
            <>
              <Button
                to="/login"
                variant="ghost"
                size="sm"
              >
                Log in
              </Button>

              <Button
                to="/register"
                size="sm"
              >
                Create account
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-lg text-ink hover:bg-white/[0.08] md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile navigation */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-nav"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden md:hidden"
          >
            <nav
              aria-label="Mobile"
              className="container-page flex flex-col gap-1 pb-5"
            >
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === "/"}
                  className={({ isActive }) =>
                    cn(linkCls({ isActive }), "py-3 text-base")
                  }
                >
                  {n.label}
                </NavLink>
              ))}

              {user ? (
                <>
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-3">
                    <UserRound className="h-5 w-5 text-ink-muted" />
                    <div className="min-w-0">
                      <p className="text-xs text-ink-muted">
                        Logged in as
                      </p>
                      <p className="truncate text-sm font-semibold text-ink">
                        {user.name}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {user.email}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <Button
                      to={user.role === "admin" ? "/admin" : "/account"}
                      variant="secondary"
                    >
                      {user.role === "admin" ? "Admin" : "My account"}
                    </Button>

                    <Button onClick={() => void handleLogout()}>
                      Log out
                    </Button>
                  </div>
                </>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Button
                    to="/login"
                    variant="secondary"
                  >
                    Log in
                  </Button>

                  <Button to="/register">
                    Create account
                  </Button>
                </div>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
