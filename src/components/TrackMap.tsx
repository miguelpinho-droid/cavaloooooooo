import { useMemo } from "react";
import { buildTrack } from "../game/tracks";
import type { TrackDef } from "../game/types";

interface TrackMapProps {
  track: TrackDef;
  className?: string;
}

/** Lightweight inline SVG preview of a circuit (same spline as the game). */
export function TrackMap({ track, className }: TrackMapProps) {
  const built = useMemo(() => buildTrack(track), [track]);

  const { path, startX, startY, vbW, vbH } = useMemo(() => {
    const s = built.samples;
    const minX = built.bounds.minX;
    const minY = built.bounds.minY;
    const d =
      s
        .map((p, i) => {
          const x = (p.x - minX).toFixed(1);
          const y = (p.y - minY).toFixed(1);
          return `${i === 0 ? "M" : "L"}${x},${y}`;
        })
        .join(" ") + " Z";
    return {
      path: d,
      startX: built.start.x - minX,
      startY: built.start.y - minY,
      vbW: built.bounds.maxX - minX,
      vbH: built.bounds.maxY - minY,
    };
  }, [built]);

  return (
    <svg
      viewBox={`-10 -10 ${vbW + 20} ${vbH + 20}`}
      className={className}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <path
        d={path}
        fill="none"
        stroke="rgba(226,232,240,0.20)"
        strokeWidth={track.width * 0.92}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d={path}
        fill="none"
        stroke={track.theme.accent}
        strokeWidth={Math.max(2.2, track.width * 0.14)}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={0.95}
      />
      <circle cx={startX} cy={startY} r={track.width * 0.16} fill="#ffffff" />
      <circle cx={startX} cy={startY} r={track.width * 0.08} fill={track.theme.accent} />
    </svg>
  );
}
