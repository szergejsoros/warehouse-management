"use client";

import { useEffect } from "react";
import { useDepot } from "@/store/provider";

const TICK_MS = 250;
/** Longest real gap one tick may cover, so a throttled background tab doesn't leap ahead on return. */
const MAX_TICK_MS = 1000;

/**
 * Drives the sim clock while it plays: `speed` sim minutes per real second
 * (PRD §6.6). Sim time moves in whole minutes so the readout always matches it;
 * the fractional remainder carries to the next tick.
 */
export function useSimTicker() {
  const playing = useDepot((s) => s.clock.playing);
  const speed = useDepot((s) => s.clock.speed);
  const advanceClock = useDepot((s) => s.advanceClock);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let carry = 0;
    const id = setInterval(() => {
      const now = performance.now();
      carry += (Math.min(now - last, MAX_TICK_MS) / 1000) * speed;
      last = now;
      const minutes = Math.floor(carry);
      if (minutes > 0) {
        carry -= minutes;
        advanceClock(minutes);
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, speed, advanceClock]);
}
