"use client";

import { useRef, useState } from "react";
import { analyzeFile, type Analysis, type MoldMode } from "@/lib/api";

export default function UploadZone({
  analysis, onAnalyzed, onClear, mode, onMode,
}: {
  analysis: Analysis | null;
  onAnalyzed: (a: Analysis) => void;
  onClear: () => void;
  mode: MoldMode;
  onMode: (m: MoldMode) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const handle = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      onAnalyzed(await analyzeFile(file));
    } catch {
      setErr("could not analyze mesh");
    } finally {
      setBusy(false);
    }
  };

  if (analysis) {
    return (
      <div className="border-b border-line px-4 py-3 bg-accent/5">
        <div className="flex items-center justify-between">
          <span className="display text-[13px] font-bold text-accent">MASTER LOADED</span>
          <button onClick={onClear} className="text-[10px] text-text-dim hover:text-accent">✕ clear</button>
        </div>
        <div className="mt-1 text-[11px] text-text-dim space-y-0.5">
          <div>
            {analysis.bbox.x} × {analysis.bbox.y} × {analysis.bbox.z} mm ·{" "}
            {(analysis.triangles / 1000).toFixed(0)}k tris
          </div>
          <div>
            volume <span className="text-text">{analysis.master_volume_l} L</span>
            {!analysis.watertight && <span className="text-accent-dim"> (mesh not watertight)</span>}
          </div>
          <div>
            {analysis.spacers.length} spacers → save{" "}
            <span className="text-ok">{analysis.silicone.spacer_savings_l.toFixed(1)} L</span>
          </div>
        </div>
        {analysis.polygon && (
          <div className="mt-2 grid grid-cols-2 gap-1">
            {(["rect", "poly"] as const).map((m) => {
              const litres =
                m === "rect"
                  ? analysis.silicone.with_spacers_l
                  : analysis.polygon!.silicone.with_spacers_l;
              return (
                <button
                  key={m}
                  onClick={() => onMode(m)}
                  className={`display text-[11px] font-bold px-2 py-1.5 border transition-colors ${
                    mode === m
                      ? "bg-accent text-black border-accent"
                      : "bg-panel-2 text-text-dim border-line hover:text-text"
                  }`}
                >
                  {m === "rect" ? "BOX" : `${analysis.polygon!.vertices.length}-GON`}
                  <span className="block font-normal">{litres.toFixed(1)} L</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files[0]); }}
      onClick={() => input.current?.click()}
      className={`border-b border-dashed px-4 py-3 cursor-pointer transition-colors ${
        over ? "border-accent bg-accent/10" : "border-line-bright hover:bg-panel-2"
      }`}
    >
      <input
        ref={input}
        type="file"
        accept=".stl"
        className="hidden"
        onChange={(e) => handle(e.target.files?.[0])}
      />
      <div className="display text-[13px] font-bold text-text">
        {busy ? <span className="text-accent animate-pulse">ANALYZING MESH…</span> : "⬆ DROP MASTER STL"}
      </div>
      <div className="text-[10px] text-text-dim mt-0.5">
        auto-sizes the mold · exact silicone volume · places spacers
      </div>
      {err && <div className="text-[10px] text-accent mt-1">{err}</div>}
    </div>
  );
}
