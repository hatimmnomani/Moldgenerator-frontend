"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ParamPanel from "./components/ParamPanel";
import CutListPanel from "./components/CutListPanel";
import UploadZone from "./components/UploadZone";
import TwoPartPanel from "./components/TwoPartPanel";
import {
  downloadBlob, downloadTwoPartZip, downloadZip, fetchCutlist, fetchSchema, generateBlob,
  type Analysis, type Cutlist, type MoldMode, type Params, type SchemaResponse, type TwoPartAnalysis,
} from "@/lib/api";

const Viewer = dynamic(() => import("./components/Viewer"), { ssr: false });

const PARTS = ["assembly", "corner", "brace", "funnel", "spacer", "coupon"];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function Home() {
  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [params, setParams] = useState<Params>({});
  const [part, setPart] = useState("assembly");
  const [cutlist, setCutlist] = useState<Cutlist | null>(null);
  const [offline, setOffline] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [mode, setMode] = useState<MoldMode>("rect");
  const [twoPart, setTwoPart] = useState(false);
  const [twoPartAnalysis, setTwoPartAnalysis] = useState<TwoPartAnalysis | null>(null);
  const committed = useDebounced(params, 600);
  const committedKey = JSON.stringify(committed);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableCommitted = useMemo(() => committed, [committedKey]);
  const zipBusy = useRef(false);

  useEffect(() => {
    fetchSchema()
      .then((s) => {
        setSchema(s);
        setParams(s.defaults);
      })
      .catch(() => setOffline(true));
  }, []);

  useEffect(() => {
    if (!schema || Object.keys(stableCommitted).length === 0) return;
    const ctl = new AbortController();
    fetchCutlist(stableCommitted, ctl.signal).then(setCutlist).catch(() => {});
    return () => ctl.abort();
  }, [schema, stableCommitted]);

  const download = async (fmt: "stl" | "step") => {
    const target = part === "assembly" ? "corner" : part;
    setDownloading(fmt);
    try {
      downloadBlob(await generateBlob(target, fmt, stableCommitted), `${target}.${fmt}`);
    } finally {
      setDownloading(null);
    }
  };

  const poly = mode === "poly" ? analysis?.polygon ?? null : null;

  const zip = async () => {
    if (zipBusy.current) return;
    zipBusy.current = true;
    setDownloading("zip");
    try {
      if (twoPart && twoPartAnalysis) {
        await downloadTwoPartZip(
          twoPartAnalysis.master_id, stableCommitted,
          twoPartAnalysis.orientation.tilt_x, twoPartAnalysis.orientation.tilt_y,
          twoPartAnalysis.parting_height,
        );
      } else {
        await downloadZip(
          stableCommitted,
          (poly ? poly.spacers : analysis?.spacers) ?? [],
          poly ? poly.unique_corners : [],
        );
      }
    } finally {
      zipBusy.current = false;
      setDownloading(null);
    }
  };

  const applyAnalysis = (a: Analysis) => {
    setAnalysis(a);
    setMode(a.polygon ? "poly" : "rect");
    setParams((p) => ({
      ...p,
      ...a.suggested,
      master_volume_l: a.master_volume_l,
      spacer_displacement_l: a.silicone.spacer_savings_l,
    }));
    setPart("assembly");
  };

  const clearAnalysis = () => {
    setAnalysis(null);
    setMode("rect");
    // back to estimate mode: drop the exact volume, zero the spacer credit
    setParams((p) => {
      const { master_volume_l: _drop, ...rest } = p;
      return { ...rest, spacer_displacement_l: 0 };
    });
  };

  const applyTwoPartAnalysis = (a: TwoPartAnalysis) => {
    setTwoPartAnalysis(a);
    setParams((p) => ({ ...p, ...a.suggested }));
    setPart("assembly");
  };

  const clearTwoPartAnalysis = () => setTwoPartAnalysis(null);

  const toggleTwoPart = (on: boolean) => {
    setTwoPart(on);
    if (on) {
      // mutually exclusive with the one-part workflow — start clean
      clearAnalysis();
    } else {
      clearTwoPartAnalysis();
    }
  };

  if (offline) {
    return (
      <main className="flex-1 grid place-items-center p-8">
        <div className="corner-ticks border border-line bg-panel p-8 max-w-md text-center">
          <h1 className="text-2xl text-accent mb-2">Backend offline</h1>
          <p className="text-text-dim">Start the generator API first:</p>
          <code className="block mt-3 bg-panel-2 border border-line p-2 text-left text-[12px]">
            cd backend && uv run uvicorn app.main:app --port 8000
          </code>
        </div>
      </main>
    );
  }

  if (!schema) {
    return (
      <main className="flex-1 grid place-items-center">
        <div className="display text-accent font-bold tracking-[0.3em] animate-pulse">
          LOADING SCHEMA…
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col h-screen">
      <header className="flex items-center justify-between border-b border-line bg-panel px-4 py-2 rise">
        <div className="flex items-baseline gap-3">
          <h1 className="display text-xl font-extrabold text-text">
            MOLD<span className="text-accent">BOX</span>
          </h1>
          <span className="text-[10px] text-text-dim tracking-widest">
            HYBRID MOLD BOX GENERATOR · PRINTED CORNERS + SHEET WALLS
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex border border-line-bright">
            {([false, true] as const).map((v) => (
              <button
                key={String(v)}
                onClick={() => toggleTwoPart(v)}
                className={`display text-[11px] font-bold px-2.5 py-1 transition-colors ${
                  twoPart === v
                    ? "bg-accent text-black"
                    : "text-text-dim hover:text-text"
                }`}
              >
                {v ? "TWO-PART" : "ONE-PART"}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {!twoPart && (
              <>
                <button
                  onClick={() => download("stl")}
                  disabled={!!downloading}
                  className="display text-[12px] font-bold border border-line-bright px-3 py-1 hover:border-accent hover:text-accent disabled:opacity-40"
                >
                  {downloading === "stl" ? "…" : `↓ ${part === "assembly" ? "corner" : part}.stl`}
                </button>
                <button
                  onClick={() => download("step")}
                  disabled={!!downloading}
                  className="display text-[12px] font-bold border border-line-bright px-3 py-1 hover:border-accent hover:text-accent disabled:opacity-40"
                >
                  {downloading === "step" ? "…" : `↓ ${part === "assembly" ? "corner" : part}.step`}
                </button>
              </>
            )}
            <button
              onClick={zip}
              disabled={!!downloading || (twoPart && !twoPartAnalysis)}
              className="display text-[12px] font-bold bg-accent text-black px-3 py-1 hover:bg-accent-dim disabled:opacity-40"
            >
              {downloading === "zip" ? "PACKING…" : twoPart ? "↓ TWO-PART .ZIP" : "↓ ALL PARTS .ZIP"}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-[290px_1fr_270px] min-h-0">
        <aside className="border-r border-line bg-panel min-h-0 overflow-y-auto rise">
          {twoPart ? (
            <TwoPartPanel
              analysis={twoPartAnalysis}
              onAnalyzed={applyTwoPartAnalysis}
              onClear={clearTwoPartAnalysis}
              params={stableCommitted}
            />
          ) : (
            <UploadZone
              analysis={analysis}
              onAnalyzed={applyAnalysis}
              onClear={clearAnalysis}
              mode={mode}
              onMode={setMode}
            />
          )}
          <ParamPanel
            schema={schema}
            params={params}
            onChange={(k, v) => setParams((p) => ({ ...p, [k]: v }))}
          />
        </aside>

        <section className="relative min-h-0">
          <nav className="absolute top-3 left-3 z-10 flex gap-1">
            {PARTS.map((p) => (
              <button
                key={p}
                onClick={() => setPart(p)}
                className={`display text-[11px] font-bold px-2.5 py-1 border transition-colors ${
                  part === p
                    ? "bg-accent text-black border-accent"
                    : "bg-panel/80 text-text-dim border-line hover:text-text"
                }`}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </nav>
          <Viewer
            part={part}
            params={stableCommitted}
            analysis={analysis}
            mode={mode}
            twoPart={twoPart ? twoPartAnalysis : null}
          />
        </section>

        <aside className="border-l border-line bg-panel min-h-0 overflow-y-auto rise">
          <h2 className="display text-[13px] font-bold px-4 pt-3 text-text">Cut list</h2>
          <CutListPanel cutlist={cutlist} poly={poly} params={stableCommitted} />
        </aside>
      </div>
    </main>
  );
}
