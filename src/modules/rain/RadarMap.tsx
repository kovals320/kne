"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LMap, TileLayer } from "leaflet";

// Rain radar over central Israel with Nir Eliyahu marked: the last 2 hours from RainViewer
// (free for small community use, credit + link required; free tiles go up to zoom 7, so the map
// may zoom in further but the radar gets blocky).

const NIR = { lat: 32.1967, lon: 34.9498 };
const API = "https://api.rainviewer.com/public/weather-maps.json";
const COLOR = 2; // "Universal Blue", the scheme free users get
const STEP_MS = 600;

type Frame = { time: number; path: string };

const timeIL = (unix: number) =>
  new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(
    new Date(unix * 1000),
  );

export function RadarMap() {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layers = useRef<TileLayer[]>([]);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  // Build the map once, then load the radar frames (one tile layer per frame, all hidden but the current one).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current || map.current) return;
      const m = L.map(box.current, { center: [NIR.lat, NIR.lon], zoom: 8, minZoom: 6, maxZoom: 11, attributionControl: true });
      map.current = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      L.circleMarker([NIR.lat, NIR.lon], { radius: 7, color: "#fff", weight: 3, fillColor: "#d9480f", fillOpacity: 1 })
        .addTo(m)
        .bindTooltip("ניר אליהו", { permanent: true, direction: "top", offset: [0, -8], className: "nir-label" });

      try {
        const res = await fetch(API);
        const data = (await res.json()) as { host: string; radar: { past: Frame[] } };
        if (cancelled) return;
        const past = data.radar.past ?? [];
        layers.current = past.map((f) =>
          L.tileLayer(`${data.host}${f.path}/256/{z}/{x}/{y}/${COLOR}/1_1.png`, {
            maxNativeZoom: 7,
            maxZoom: 11,
            opacity: 0,
            zIndex: 10,
            attribution: '<a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">Weather data by RainViewer</a>',
          }).addTo(m),
        );
        setFrames(past);
        setI(past.length - 1);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Show the current frame only.
  useEffect(() => {
    layers.current.forEach((l, k) => l.setOpacity(k === i ? 0.75 : 0));
  }, [i, frames]);

  // Play: step through the frames, pause a moment on the latest, loop.
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const t = setTimeout(() => setI((k) => (k + 1) % frames.length), i === frames.length - 1 ? STEP_MS * 3 : STEP_MS);
    return () => clearTimeout(t);
  }, [playing, i, frames.length]);

  const frame = frames[i];
  const latest = i === frames.length - 1;

  return (
    <div>
      <div ref={box} dir="ltr" className="h-80 w-full overflow-hidden rounded-xl border border-line sm:h-96" />
      {failed ? (
        <p className="mt-2 text-muted">מכ&quot;ם הגשם לא זמין כרגע.</p>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={frames.length < 2}
            className="shrink-0 rounded-full bg-rain px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {playing ? "עצירה" : "הפעלה"}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={i}
            onChange={(e) => {
              setPlaying(false);
              setI(Number(e.target.value));
            }}
            dir="ltr"
            className="min-w-0 flex-1 accent-rain"
            aria-label="זמן"
          />
          <span className="w-20 shrink-0 text-end tabular-nums">
            {frame ? (
              <>
                {timeIL(frame.time)}
                {latest && <span className="block text-xs text-muted">אחרון</span>}
              </>
            ) : (
              "…"
            )}
          </span>
        </div>
      )}
    </div>
  );
}
