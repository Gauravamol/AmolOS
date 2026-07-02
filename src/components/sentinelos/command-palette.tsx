"use client";

import { useSentinel } from "@/lib/sentinelos/store";
import type { ModuleId } from "@/lib/sentinelos/types";
import {
  LayoutDashboard, Code2, ScanSearch, Globe2, Bug, KeyRound, Bot, Building2,
  Activity, Search, CornerDownLeft, ArrowUp, ArrowDown,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * CommandPalette — Liquid Glass edition.
 * macOS Spotlight × Linear. Soft, monochrome, centered glass panel.
 * All keyboard navigation logic preserved from the prior implementation.
 */

const ITEMS: { id: ModuleId; label: string; icon: any; hint: string }[] = [
  { id: "overview", label: "Security Dashboard", icon: LayoutDashboard, hint: "Overview & score" },
  { id: "sdk", label: "Security SDK", icon: Code2, hint: "Configure protection" },
  { id: "reviewer", label: "AI Security Review", icon: ScanSearch, hint: "Analyze code" },
  { id: "threats", label: "Threat Intelligence", icon: Globe2, hint: "Live attack map" },
  { id: "pentest", label: "AI Penetration Testing", icon: Bug, hint: "Simulate attacks" },
  { id: "secrets", label: "Secret Detection", icon: KeyRound, hint: "Scan for leaks" },
  { id: "agents", label: "AI Security Agents", icon: Bot, hint: "Autonomous defense" },
  { id: "enterprise", label: "Enterprise", icon: Building2, hint: "Tenants & compliance" },
  { id: "soc", label: "Security Operations Center", icon: Activity, hint: "Unified live SOC" },
];

const EASE = [0.16, 1, 0.3, 1] as const;

export function CommandPalette() {
  const { paletteOpen, setPaletteOpen, setModule } = useSentinel();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const filtered = useMemo(
    () => ITEMS.filter((i) => i.label.toLowerCase().includes(query.toLowerCase())),
    [query]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const opening = !paletteOpen;
        setPaletteOpen(opening);
        if (opening) { setQuery(""); setActive(0); }
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!paletteOpen) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
      if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[active];
        if (item) { setModule(item.id); setPaletteOpen(false); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, filtered, active, setModule, setPaletteOpen]);

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE }}
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-[15vh]"
        >
          {/* Backdrop — soft, no harsh black */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-md"
            onClick={() => setPaletteOpen(false)}
            aria-hidden="true"
          />

          <motion.div
            initial={{ scale: 0.97, y: -6, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: -6, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE }}
            role="dialog"
            aria-label="Command palette"
            className="glass-strong relative w-full max-w-xl overflow-hidden rounded-3xl"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                placeholder="Jump to module…"
                aria-label="Search modules"
                className="flex-1 bg-transparent text-[15px] font-medium tracking-tight text-foreground outline-none placeholder:text-muted-foreground/70"
              />
              <kbd className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                ESC
              </kbd>
            </div>

            <div className="glass-divider" />

            {/* Results */}
            <div className="max-h-80 overflow-y-auto scrollbar-thin p-2">
              {filtered.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                  <Search className="h-4 w-4 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">
                    No modules match <span className="font-medium text-foreground">“{query}”</span>
                  </p>
                </div>
              )}
              {filtered.map((item, i) => {
                const isActive = i === active;
                return (
                  <button
                    key={item.id}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => { setModule(item.id); setPaletteOpen(false); }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-200",
                      isActive ? "glass-active" : "hover:bg-white/[0.03]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                        isActive ? "bg-white/[0.06] ring-1 ring-white/[0.08]" : "text-muted-foreground"
                      )}
                    >
                      <item.icon className={cn("h-[15px] w-[15px]", isActive && "text-accent-blue")} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={cn(
                        "text-[13px] font-medium tracking-tight truncate",
                        isActive ? "text-foreground" : "text-foreground/90"
                      )}>
                        {item.label}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">{item.hint}</p>
                    </div>
                    {isActive && (
                      <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent-blue" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="glass-divider" />

            {/* Footer keyboard hints */}
            <div className="flex items-center gap-4 px-4 py-2.5 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <kbd className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium">
                  <ArrowUp className="h-2.5 w-2.5" />
                  <ArrowDown className="h-2.5 w-2.5" />
                </kbd>
                navigate
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium">
                  <CornerDownLeft className="h-2.5 w-2.5" />
                </kbd>
                select
              </span>
              <span className="ml-auto flex items-center gap-1.5">
                <kbd className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium">⌘K</kbd>
                toggle
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
