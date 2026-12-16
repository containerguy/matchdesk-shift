import { useEffect, useState } from "react";

/** Bildrate-Anzeige zum Vergleich auf echten Geräten: einschalten mit `?fps=1` in der Adresse. */
export const FPS_ENABLED = new URLSearchParams(location.search).get("fps") === "1";

type Stats = { fps: number; slow: number; worst: number };

/**
 * Zählt Bilder pro Sekunde und Ruckler: Bilder, die länger als 50 ms brauchen (unter 20 Bilder pro Sekunde),
 * über die letzten 10 Sekunden. Rein zur Messung, ändert am Spiel nichts.
 */
export function FpsMeter() {
  const [stats, setStats] = useState<Stats>({ fps: 0, slow: 0, worst: 0 });
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frames: Array<[number, number]> = [];
    let shown = last;
    const loop = (now: number) => {
      frames.push([now, now - last]);
      last = now;
      while (frames.length && frames[0]![0] < now - 10_000) frames.shift();
      if (now - shown > 500) {
        shown = now;
        const lastSecond = frames.filter(([t]) => t > now - 1000);
        setStats({
          fps: lastSecond.length,
          slow: frames.filter(([, d]) => d > 50).length,
          worst: Math.round(Math.max(0, ...frames.map(([, d]) => d)))
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="fps-meter" data-testid="fps-meter" aria-hidden="true">
      {stats.fps} fps · Ruckler {stats.slow} · max {stats.worst} ms
    </div>
  );
}
