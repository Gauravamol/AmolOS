"use client";

import { useSentinel } from "@/lib/sentinelos/store";
import type { ModuleId } from "@/lib/sentinelos/types";
import {
  LayoutDashboard, Code2, ScanSearch, Globe2, Bug, KeyRound, Bot, Building2,
  Search, CornerDownLeft, ArrowUp, ArrowDown,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

const ITEMS: { id: ModuleId; label: string; icon: any; hint: string }[] = [
  { id: "overview", label: "Security Dashboard", icon: LayoutDashboard, hint: "Overview & score" },
  { id: "sdk", label: "Security SDK", icon: Code2, hint: "Configure protection" },
  { id: "reviewer", label: "AI Security Review", icon: ScanSearch, hint: "Analyze code" },
  { id: "threats", label: "Threat Intelligence", icon: Globe2, hint: "Live attack map" },
  { id: "pentest", label: "AI Penetration Testing", icon: Bug, hint: "Simulate attacks" },
  { id: "secrets", label: "Secret Detection", icon: KeyRound, hint: "Scan for leaks" },
  { id: "agents", label: "AI Security Agents", icon: Bot, hint: "Autonomous defense" },
  { id: "enterprise", label: "Enterprise", icon: Building2, hint: "Tenants & compliance" },
];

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
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-[15vh]"
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} />
          <motion.div
            initial={{ scale: 0.96, y: -8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: -8 }}
            transition={{ duration: 0.18 }}
            className="glass-strong relative w-full max-w-xl overflow-hidden rounded-xl"
          >
            <div className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                placeholder="Jump to module…"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">ESC</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto scrollbar-thin p-2">
              {filtered.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">No modules match "{query}"</p>
              )}
              {filtered.map((item, i) => (
                <button
                  key={item.id}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => { setModule(item.id); setPaletteOpen(false); }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                    i === active ? "bg-white/5" : "hover:bg-white/[0.03]"
                  )}
                >
                  <item.icon className={cn("h-4 w-4", i === active ? "accent-cyan" : "text-muted-foreground")} />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{item.hint}</p>
                  </div>
                  {i === active && <CornerDownLeft className="h-3.5 w-3.5 accent-cyan" />}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-white/5 px-4 py-2 font-mono text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1"><ArrowUp className="h-3 w-3" /><ArrowDown className="h-3 w-3" /> navigate</span>
              <span className="flex items-center gap-1"><CornerDownLeft className="h-3 w-3" /> select</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
