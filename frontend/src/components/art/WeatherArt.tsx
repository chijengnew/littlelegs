import type { ReactNode } from "react";
import type { WeatherGroup } from "@/lib/weather";
import s from "./WeatherArt.module.css";

const I = "var(--ink-800)";
const W = "var(--surface)";
const SUN = "oklch(0.84 0.14 85)";
const L = { stroke: I, strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" } as const;

function BigCloud({ dy, fill }: { dy: number; fill: string }) {
  return (
    <path
      d={`M14 ${36 + dy}H35a8 8 0 0 0 1.2-15.9A11 11 0 0 0 15 ${19.5 + dy}a8.25 8.25 0 0 0-1 16.5Z`}
      fill={fill}
      {...L}
    />
  );
}

const GLYPHS: Record<WeatherGroup, ReactNode> = {
  sun: (
    <>
      <path
        d="M24 9.5V4.5M24 38.5v5M9.5 24H4.5M38.5 24h5M34.25 13.75l3.55-3.55M13.75 13.75 10.2 10.2M34.25 34.25l3.55 3.55M13.75 34.25 10.2 37.8"
        fill="none"
        {...L}
      />
      <circle cx="24" cy="24" r="10" fill={SUN} {...L} />
    </>
  ),
  partly: (
    <>
      <path d="M18 6.5V3.5M7.5 17H4.5M10.6 9.6 8.5 7.5M25.4 9.6l2.1-2.1M10.6 24.4l-2.1 2.1" fill="none" {...L} />
      <circle cx="18" cy="17" r="7" fill={SUN} {...L} />
      <path d="M19.9 37.6H37.75a6.8 6.8 0 0 0 1.02-13.5A9.35 9.35 0 0 0 20.75 23.6a7 7 0 0 0-.85 14Z" fill={W} {...L} />
    </>
  ),
  cloudy: (
    <>
      <path d="M26 21h11a5 5 0 0 0 .7-9.95A7 7 0 0 0 25 10.6a5.2 5.2 0 0 0 1 10.4Z" fill={W} {...L} />
      <BigCloud dy={4} fill="oklch(0.86 0.025 250)" />
    </>
  ),
  rain: (
    <>
      <BigCloud dy={-5} fill="oklch(0.76 0.08 240)" />
      <path d="M17.5 36l-2 5M25.5 36l-2 5M33.5 36l-2 5" fill="none" {...L} />
    </>
  ),
  storm: (
    <>
      <BigCloud dy={-5} fill="oklch(0.7 0.06 290)" />
      <path
        d="M26 30l-6 9h5l-3 8 9-11h-5l3-6Z"
        fill="oklch(0.87 0.15 92)"
        stroke={I}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </>
  ),
};

export default function WeatherArt({ group }: { group: WeatherGroup | null }) {
  return (
    <span className={s.tile} data-group={group ?? undefined} aria-hidden="true">
      {group && (
        <svg viewBox="0 0 48 48" className={s.svg} focusable="false">
          {GLYPHS[group]}
        </svg>
      )}
    </span>
  );
}
