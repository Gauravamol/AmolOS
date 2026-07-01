"use client";
// AmolOS — root console switch

import { useSentinel } from "@/lib/sentinelos/store";
import { ThreeBackground } from "@/components/sentinelos/three-background";
import { LandingHero } from "@/components/sentinelos/landing-hero";
import { AppShell } from "@/components/sentinelos/app-shell";
import { CommandPalette } from "@/components/sentinelos/command-palette";
import { BootSequence } from "@/components/sentinelos/boot-sequence";
import { DashboardOverview } from "@/components/sentinelos/modules/dashboard-overview";
import { SecuritySdk } from "@/components/sentinelos/modules/security-sdk";
import { AiReviewer } from "@/components/sentinelos/modules/ai-reviewer";
import { ThreatIntel } from "@/components/sentinelos/modules/threat-intel";
import { Pentest } from "@/components/sentinelos/modules/pentest";
import { SecretDetection } from "@/components/sentinelos/modules/secret-detection";
import { SecurityAgents } from "@/components/sentinelos/modules/security-agents";
import { Enterprise } from "@/components/sentinelos/modules/enterprise";

export default function Home() {
  const { booted, activeModule } = useSentinel();

  return (
    <>
      <ThreeBackground />
      {/* faint grid overlay for depth */}
      <div aria-hidden className="cyber-grid fixed inset-0 -z-10 opacity-50" />
      {!booted ? (
        <LandingHero />
      ) : (
        <AppShell>
          {activeModule === "overview" && <DashboardOverview />}
          {activeModule === "sdk" && <SecuritySdk />}
          {activeModule === "reviewer" && <AiReviewer />}
          {activeModule === "threats" && <ThreatIntel />}
          {activeModule === "pentest" && <Pentest />}
          {activeModule === "secrets" && <SecretDetection />}
          {activeModule === "agents" && <SecurityAgents />}
          {activeModule === "enterprise" && <Enterprise />}
        </AppShell>
      )}
      <CommandPalette />
      <BootSequence />
    </>
  );
}
