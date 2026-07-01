"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSentinel } from "@/lib/sentinelos/store";
import { LogoMark } from "./app-shell";
import { ShieldCheck } from "lucide-react";

const LINES = [
  "Initializing SentinelOS kernel v2.4.0 …",
  "Mounting secure enclave … OK",
  "Loading security agents [5/5] … Aegis, Forge, Sonar, Veritas, Sentinel",
  "Establishing edge firewall … 312 PoPs online",
  "Synchronizing threat intelligence feed … 184,320 sigs",
  "Verifying CSP / HSTS / CSRF middleware … OK",
  "Calibrating AI security reviewers … OK",
  "Arming autonomous response … OK",
  "SentinelOS ready.",
];

/** Parent: always mounted; conditionally mounts the overlay so child state resets per boot. */
export function BootSequence() {
  const booting = useSentinel((s) => s.booting);
  const finishBoot = useSentinel((s) => s.finishBoot);
  return (
    <AnimatePresence>
      {booting && <BootOverlay onDone={finishBoot} />}
    </AnimatePresence>
  );
}

function BootOverlay({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState(false);

  // Reveal boot lines progressively.
  useEffect(() => {
    if (shown >= LINES.length) {
      const t = setTimeout(() => setDone(true), 280);
      return () => clearTimeout(t);
    }
    const delay = shown === 0 ? 120 : 150 + Math.random() * 120;
    const t = setTimeout(() => setShown((s) => s + 1), delay);
    return () => clearTimeout(t);
  }, [shown]);

  // Once the final line is shown + brief hold, finish the boot.
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(onDone, 520);
    return () => clearTimeout(t);
  }, [done, onDone]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#07060f] px-4"
    >
      <div className="cyber-grid absolute inset-0 opacity-40" />
      <div className="relative w-full max-w-lg">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4 }}
          className="glass-strong rounded-xl p-6 sm:p-8"
        >
          <div className="flex items-center gap-3">
            <motion.div
              animate={{ boxShadow: ["0 0 14px rgba(34,227,255,0.45)", "0 0 28px rgba(34,227,255,0.8)", "0 0 14px rgba(34,227,255,0.45)"] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            >
              <LogoMark />
            </motion.div>
            <div>
              <p className="font-mono text-lg font-bold tracking-tight">
                Sentinel<span className="accent-cyan">OS</span>
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Booting security console
              </p>
            </div>
          </div>

          <div className="mt-5 h-px w-full bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />

          <div className="mt-4 space-y-1.5 font-mono text-[11px] leading-relaxed sm:text-xs">
            {LINES.slice(0, shown).map((l, i) => {
              const isLast = i === LINES.length - 1;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={isLast ? "accent-emerald text-glow-emerald" : "text-muted-foreground"}
                >
                  <span className="accent-cyan">{isLast ? "✓ " : "[*] "}</span>
                  {l}
                </motion.div>
              );
            })}
            {shown < LINES.length && <span className="cursor-blink" />}
          </div>

          <div className="mt-5 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/5">
              <motion.div
                className="h-full rounded-full"
                style={{ background: "linear-gradient(90deg, #22e3ff, #c026ff)" }}
                initial={{ width: "0%" }}
                animate={{ width: `${(shown / LINES.length) * 100}%` }}
                transition={{ ease: "easeOut" }}
              />
            </div>
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {Math.round((shown / LINES.length) * 100)}%
            </span>
          </div>
        </motion.div>

        <p className="mt-4 flex items-center justify-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <ShieldCheck className="h-3 w-3 accent-emerald" />
          Your application is now under autonomous protection
        </p>
      </div>
    </motion.div>
  );
}
