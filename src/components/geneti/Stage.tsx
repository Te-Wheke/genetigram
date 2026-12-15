import { useEffect, useRef, useState } from "react";
import type { Scale } from "@/lib/genetics/types";
import type { StageSnapshot } from "./stage-runtime";

export function Stage({
  snapshot,
  onPick,
  onDescend,
}: {
  snapshot: StageSnapshot;
  onPick: (id: string | null) => void;
  onDescend: (scale: Scale) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const snap = useRef(snapshot);
  const pick = useRef(onPick);
  const descend = useRef(onDescend);
  snap.current = snapshot;
  pick.current = onPick;
  descend.current = onDescend;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let cleanup: () => void = () => {};
    let cancel = false;
    void import("./stage-runtime").then((mod) => {
      if (cancel || !host.current) return;
      cleanup = mod.mountStage(host.current, {
        getSnapshot: () => snap.current,
        onPick: (id) => pick.current(id),
        onDescend: (scale) => descend.current(scale),
        onFail: () => setFailed(true),
      });
    });
    return () => {
      cancel = true;
      cleanup();
    };
  }, []);

  return (
    <div className="stage-host" ref={host}>
      {failed ? <Fallback snapshot={snapshot} /> : null}
    </div>
  );
}

function Fallback({ snapshot }: { snapshot: StageSnapshot }) {
  const seq = snapshot.molecule?.sequenceA ?? "CGCGAATTCGCG";
  return (
    <div className="fallback">
      <p className="fallback-kicker">Flat diagram · WebGL unavailable</p>
      <svg viewBox="0 0 360 220" className="fallback-svg" role="img" aria-label="Schematic DNA ladder">
        <path d="M40 20 C 90 60, 90 100, 40 140 S 90 200, 40 210" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M120 20 C 70 60, 70 100, 120 140 S 70 200, 120 210" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.7" />
        {seq.split("").map((base, i) => (
          <line key={base + i} x1="48" x2="112" y1={28 + i * 14} y2={28 + i * 14} stroke="currentColor" strokeWidth="2" />
        ))}
      </svg>
      <p>This is not the coordinate model. Orbit and atom selection need WebGL.</p>
    </div>
  );
}
