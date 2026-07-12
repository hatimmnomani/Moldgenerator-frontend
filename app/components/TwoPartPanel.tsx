"use client";

import { useRef, useState } from "react";
import {
  pollTwoPartJob, rescoreTwoPart, submitTwoPartJob, type Params, type TwoPartAnalysis,
} from "@/lib/api";

function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (...args: A) => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => fn(...args), ms);
  };
}

export default function TwoPartPanel({
  analysis, onAnalyzed, onClear, params,
}: {
  analysis: TwoPartAnalysis | null;
  onAnalyzed: (a: TwoPartAnalysis) => void;
  onClear: () => void;
  params: Params;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const handle = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      // job-based flow: submit + poll, so a slow search on a real master
      // doesn't sit on a single long-lived HTTP request
      const jobId = await submitTwoPartJob(file);
      const a = await pollTwoPartJob(jobId);
      setHeight(a.parting_height);
      onAnalyzed(a);
    } catch {
      setErr("could not analyze mesh");
    } finally {
      setBusy(false);
    }
  };

  const rescoreDebounced = useDebouncedCallback(async (h: number) => {
    if (!analysis) return;
    setRescoring(true);
    try {
      const a = await rescoreTwoPart(
        analysis.master_id, analysis.orientation.tilt_x, analysis.orientation.tilt_y, h, params,
      );
      onAnalyzed(a);
    } catch {
      // keep showing the last good result on transient failure
    } finally {
      setRescoring(false);
    }
  }, 400);

  if (analysis) {
    const zRange = analysis.bbox.z;
    const zMin = -zRange;
    const zMax = zRange;
    return (
      <div className="border-b border-line px-4 py-3 bg-accent/5">
        <div className="flex items-center justify-between">
          <span className="display text-[13px] font-bold text-accent">TWO-PART MASTER LOADED</span>
          <button onClick={onClear} className="text-[10px] text-text-dim hover:text-accent">✕ clear</button>
        </div>
        <div className="mt-1 text-[11px] text-text-dim space-y-0.5">
          <div>{analysis.bbox.x} × {analysis.bbox.y} × {analysis.bbox.z} mm</div>
          <div>
            tilt <span className="text-text">{analysis.orientation.tilt_x}° / {analysis.orientation.tilt_y}°</span>
            {" "}(X / Y)
          </div>
          {analysis.mesh_repaired && (
            <div className="text-accent-dim">
              ⚠ mesh wasn't watertight — auto-repaired before scoring (score may be less precise)
            </div>
          )}
        </div>

        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] text-text-dim">parting height</label>
            <span className="flex items-baseline gap-1">
              <span className="text-accent text-[11px]">{(height ?? analysis.parting_height).toFixed(1)}</span>
              <span className="text-text-dim text-[10px]">mm</span>
              {rescoring && <span className="text-[10px] text-accent animate-pulse">…</span>}
            </span>
          </div>
          <input
            type="range"
            className="w-full"
            value={height ?? analysis.parting_height}
            min={zMin} max={zMax} step={0.5}
            onChange={(e) => {
              const h = Number(e.target.value);
              setHeight(h);
              rescoreDebounced(h);
            }}
          />
        </div>

        <div
          className={`mt-2 text-[10px] p-2 border ${
            analysis.clean_split
              ? "border-ok/40 bg-ok/5 text-ok"
              : "border-accent-dim/40 bg-accent/5 text-accent-dim"
          }`}
        >
          {analysis.clean_split
            ? "✓ clean split — demolds in two straight pulls at this height"
            : `⚠ residual undercut (score ${analysis.undercut_score.toFixed(0)}) — a single flat parting line ` +
              "won't fully clear this master; check the split height or expect some trapped detail"}
        </div>

        {analysis.board && (
          <div className="mt-2 text-[11px] text-text-dim space-y-0.5">
            <div>follow-board: <span className="text-text">{analysis.board.tile_count} tile(s)</span></div>
            <div>mold buttons: <span className="text-text">{analysis.board.button_count}</span></div>
            <div>pocket area: <span className="text-text">{analysis.board.pocket_area_cm2} cm²</span></div>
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
        {busy ? <span className="text-accent animate-pulse">SEARCHING PARTING LINE…</span> : "⬆ DROP MASTER STL"}
      </div>
      <div className="text-[10px] text-text-dim mt-0.5">
        searches tilt + split height for a clean two-pull demold
      </div>
      {err && <div className="text-[10px] text-accent mt-1">{err}</div>}
    </div>
  );
}
