"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSentinel } from "@/lib/sentinelos/store";
import { LogoMark } from "./app-shell";
import { Shield } from "lucide-react";

const LINES = [
  "Initializing AmolOS kernel v2.4.0",
  "Mounting secure enclave",
  "Loading security agents · 5 of 5",
  "Establishing edge firewall · 312 PoPs online",
  "Synchronizing threat intelligence",
  "Verifying CSP / HSTS / CSRF middleware",
  "Calibrating AI security reviewers",
  "Arming autonomous response",
  "AmolOS ready",
];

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

  useEffect(() => {
    if (shown >= LINES.length) {
      const t = setTimeout(() => setDone(true), 350);
      return () => clearTimeout(t);
    }
    const delay = shown === 0 ? 150 : 180 + Math.random() * 100;
    const t = setTimeout(() => setShown((s) => s + 1), delay);
    return () => clearTimeout(t);
  }, [shown]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(onDone, 500);
    return () => clearTimeout(t);
  }, [done, onDone]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#08080a] px-5"
    >
      <div className="w-full max-w-md">
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="glass-strong rounded-3xl p-7 sm:p-8"
        >
          {/* Brand */}
          <div className="flex items-center gap-3">
            <motion.div
              animate={{
                boxShadow: [
                  "0 2px 12px rgba(255,255,255,0.1)",
                  "0 2px 24px rgba(255,255,255,0.25)",
                  "0 2px 12px rgba(255,255,255,0.1)",
                ],
              }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            >
              <LogoMark />
            </motion.div>
            <div>
              <p className="text-lg font-semibold tracking-tight">
                Amol<span className="text-accent-blue">OS</span>
              </p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Booting security console
              </p>
            </div>
          </div>

          <div className="glass-divider my-5" />

          {/* Boot lines */}
          <div className="space-y-2 text-[12px]">
            {LINES.slice(0, shown).map((l, i) => {
              const isLast = i === LINES.length - 1;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3 }}
                  className={isLast ? "text-accent-mint" : "text-muted-foreground"}
                >
                  <span className={isLast ? "text-accent-mint" : "text-accent-blue/60"}>
                    {isLast ? "✓" : "·"}
                  </span>{" "}
                  {l}
                </motion.div>
              );
            })}
            {shown < LINES.length && (
              <span className="inline-block h-3.5 w-1.5 animate-pulse bg-accent-blue/60" />
            )}
          </div>

          {/* Progress */}
          <div className="mt-6 flex items-center gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: "linear-gradient(90deg, rgba(255,255,255,0.5), rgba(255,255,255,0.9))" }}
                initial={{ width: "0%" }}
                animate={{ width: `${(shown / LINES.length) * 100}%` }}
                transition={{ ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <span className="text-[10px] tabular-nums text-muted-foreground">
              {Math.round((shown / LINES.length) * 100)}%
            </span>
          </div>
        </motion.div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          <Shield className="h-3 w-3 text-accent-mint" />
          Your application is now under autonomous protection
        </p>
      </div>
    </motion.div>
  );
}
