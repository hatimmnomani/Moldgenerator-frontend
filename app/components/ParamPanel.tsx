"use client";

import { useState } from "react";
import type { Params, SchemaResponse } from "@/lib/api";

const GROUPS: { title: string; keys: string[]; open?: boolean }[] = [
  { title: "Mold interior", keys: ["interior_x", "interior_y", "wall_h", "pour_depth"], open: true },
  { title: "Sheet stock", keys: ["sheet_t", "fit"], open: true },
  { title: "Brackets", keys: ["slot_depth", "cheek_t", "flange_w", "brace_spacing"] },
  { title: "Features", keys: ["gasket_groove", "height_ticks", "fillets"] },
  { title: "Bolts", keys: ["bolt_d", "bolt_head_ac", "bolt_head_h", "bolt_z_from_top"] },
  { title: "Funnel / spacer", keys: ["funnel_w", "funnel_d", "funnel_h", "funnel_exit", "spacer_x", "spacer_y", "spacer_z", "spacer_draft"] },
  { title: "Silicone estimate", keys: ["master_x", "master_y", "master_z", "master_fill_fraction"] },
];

const LABELS: Record<string, string> = {
  interior_x: "length X", interior_y: "width Y", wall_h: "wall height", pour_depth: "pour depth",
  sheet_t: "sheet thickness", fit: "slot clearance",
  slot_depth: "slot depth", cheek_t: "cheek wall", flange_w: "flange width", brace_spacing: "brace spacing",
  gasket_groove: "caulk groove", height_ticks: "depth scale", fillets: "fillets",
  bolt_d: "bolt Ø", bolt_head_ac: "head pocket", bolt_head_h: "pocket depth", bolt_z_from_top: "bolt below top",
  funnel_w: "funnel width", funnel_d: "funnel depth", funnel_h: "funnel height", funnel_exit: "exit gap",
  spacer_x: "spacer X", spacer_y: "spacer Y", spacer_z: "spacer Z", spacer_draft: "spacer draft",
  master_x: "master X", master_y: "master Y", master_z: "master Z", master_fill_fraction: "fill fraction",
};

function Group({
  title, keys, open: defaultOpen, schema, params, onChange,
}: {
  title: string; keys: string[]; open?: boolean;
  schema: SchemaResponse; params: Params;
  onChange: (k: string, v: number | boolean) => void;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <section className="border-b border-line">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-panel-2"
      >
        <span className="display text-[13px] font-bold text-text">{title}</span>
        <span className="text-text-dim text-[10px]">{open ? "—" : "+"}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          {keys.map((k) => {
            const prop = schema.schema.properties[k];
            if (!prop) return null;
            const v = params[k];
            if (typeof v === "boolean") {
              return (
                <label key={k} className="flex items-center justify-between cursor-pointer group">
                  <span className="text-text-dim group-hover:text-text">{LABELS[k] ?? k}</span>
                  <button
                    role="switch"
                    aria-checked={v}
                    onClick={(e) => { e.preventDefault(); onChange(k, !v); }}
                    className={`w-9 h-4.5 border relative transition-colors ${
                      v ? "bg-accent-dim border-accent" : "bg-panel-2 border-line-bright"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-3 h-3 transition-all ${
                        v ? "right-0.5 bg-accent" : "left-0.5 bg-text-dim"
                      }`}
                    />
                  </button>
                </label>
              );
            }
            const min = prop.minimum ?? 0;
            const max = prop.maximum ?? 100;
            const step = max - min > 50 ? 1 : 0.1;
            return (
              <div key={k}>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-text-dim">{LABELS[k] ?? k}</label>
                  <span className="flex items-baseline gap-1">
                    <input
                      type="number"
                      value={v as number}
                      min={min} max={max} step={step}
                      onChange={(e) => onChange(k, Number(e.target.value))}
                      className="w-16 bg-panel-2 border border-line px-1.5 py-0.5 text-right text-accent focus:border-accent outline-none"
                    />
                    <span className="text-text-dim text-[10px]">mm</span>
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full"
                  value={v as number}
                  min={min} max={max} step={step}
                  onChange={(e) => onChange(k, Number(e.target.value))}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function ParamPanel({
  schema, params, onChange,
}: {
  schema: SchemaResponse; params: Params;
  onChange: (k: string, v: number | boolean) => void;
}) {
  return (
    <div className="overflow-y-auto">
      {GROUPS.map((g) => (
        <Group key={g.title} {...g} schema={schema} params={params} onChange={onChange} />
      ))}
    </div>
  );
}
