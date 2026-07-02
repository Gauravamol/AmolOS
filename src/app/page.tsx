"use client";

import { useSentinel } from "@/lib/sentinelos/store";
import { LiquidBackground } from "@/components/sentinelos/liquid-background";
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
import { SecurityOperationsCenter } from "@/components/sentinelos/modules/soc";

export default function Home() {
  const { booted, activeModule } = useSentinel();

  return (
    <>
      <LiquidBackground />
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
          {activeModule === "soc" && <SecurityOperationsCenter />}
        </AppShell>
      )}
      <CommandPalette />
      <BootSequence />
    </>
  );
}
