"use client";

import { create } from "zustand";
import type { ModuleId, AgentId } from "./types";

interface SentinelState {
  // navigation
  activeModule: ModuleId;
  booted: boolean; // has the user entered the console from the landing hero
  booting: boolean; // boot-sequence overlay is playing
  pendingModule: ModuleId | null;
  setModule: (m: ModuleId) => void;
  enterConsole: (m?: ModuleId) => void;
  finishBoot: () => void;
  exitToLanding: () => void;

  // global live state (driven by sim + APIs)
  securityScore: number;
  activeThreats: number;
  blockedToday: number;
  setGlobalMetrics: (m: { securityScore?: number; activeThreats?: number; blockedToday?: number }) => void;

  // agents
  activeAgent: AgentId;
  setActiveAgent: (a: AgentId) => void;

  // command palette
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;

  // sidebar (mobile)
  sidebarOpen: boolean;
  setSidebarOpen: (v: boolean) => void;
}

export const useSentinel = create<SentinelState>((set) => ({
  activeModule: "overview",
  booted: false,
  booting: false,
  pendingModule: null,
  setModule: (m) => set({ activeModule: m }),
  enterConsole: (m = "overview") => set({ booting: true, pendingModule: m }),
  finishBoot: () =>
    set((s) => ({ booting: false, booted: true, activeModule: s.pendingModule ?? "overview", pendingModule: null })),
  exitToLanding: () => set({ booted: false, booting: false, pendingModule: null }),

  // Global metrics — start at 0/neutral (honest empty state).
  // Populated from the real /api/dashboard/metrics response.
  securityScore: 0,
  activeThreats: 0,
  blockedToday: 0,
  setGlobalMetrics: (m) =>
    set((s) => ({
      securityScore: m.securityScore ?? s.securityScore,
      activeThreats: m.activeThreats ?? s.activeThreats,
      blockedToday: m.blockedToday ?? s.blockedToday,
    })),

  activeAgent: "threat-hunter",
  setActiveAgent: (a) => set({ activeAgent: a }),

  paletteOpen: false,
  setPaletteOpen: (v) => set({ paletteOpen: v }),

  sidebarOpen: false,
  setSidebarOpen: (v) => set({ sidebarOpen: v }),
}));
