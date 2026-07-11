"use client";

import type { Cutlist, Params, PolygonPlan } from "@/lib/api";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-1 border-b border-line/60 last:border-0">
      <span className="text-text-dim">{label}</span>
      <span className="text-text text-right">{value}</span>
    </div>
  );
}

function PolyCutList({ poly, params }: { poly: PolygonPlan; params: Params }) {
  const angleCounts = new Map<string, number>();
  for (const c of poly.corners) {
    const key = `${c.angle}°${c.reflex ? " reflex" : ""}`;
    angleCounts.set(key, (angleCounts.get(key) ?? 0) + 1);
  }
  return (
    <div className="p-4 space-y-4 overflow-y-auto">
      <div className="corner-ticks bg-panel-2 border border-line p-3 text-center">
        <div className="text-[10px] text-text-dim tracking-widest">
          SILICONE <span className="text-ok">· EXACT · POLYGON</span>
        </div>
        <div className="display text-3xl font-extrabold text-accent leading-tight">
          {poly.silicone.with_spacers_l.toFixed(1)} L
        </div>
        <div className="text-[10px] text-ok">
          polygon saves {poly.silicone.vs_rect_savings_l.toFixed(1)} L vs box
          {poly.silicone.spacer_savings_l > 0 &&
            ` · spacers save ${poly.silicone.spacer_savings_l.toFixed(1)} L`}
        </div>
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">
          Sheet strips — {String(params.sheet_t)} mm stock, {String(params.wall_h)} mm wide
        </h3>
        {poly.edges.map((e, i) => (
          <Row key={i} label={`edge ${i + 1}`} value={`${e.cut_length} mm`} />
        ))}
        <p className="text-[10px] text-text-dim mt-1">cut ~1 mm short for slack</p>
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">
          Arc corners — R{poly.corner_radius} mm{poly.outline === "concave" ? " · hugs silhouette" : ""}
        </h3>
        {[...angleCounts.entries()].sort().map(([label, n]) => (
          <Row key={label} label={label} value={`${n}×`} />
        ))}
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">Print queue</h3>
        <Row label="wall braces" value={`${poly.brace_count}×`} />
        <Row label="spacer blocks" value={`${poly.spacers.length}×`} />
        <Row label="bolts" value={`${poly.bolt_count}× M4 x 30 + wing nut`} />
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">Base board</h3>
        <Row label="minimum" value={`${poly.base_board_min.x} × ${poly.base_board_min.y} mm`} />
      </div>
    </div>
  );
}

export default function CutListPanel({
  cutlist, poly = null, params = {},
}: {
  cutlist: Cutlist | null; poly?: PolygonPlan | null; params?: Params;
}) {
  if (poly) return <PolyCutList poly={poly} params={params} />;
  if (!cutlist) {
    return <div className="p-4 text-text-dim animate-pulse">computing…</div>;
  }
  const c = cutlist;
  return (
    <div className="p-4 space-y-4 overflow-y-auto">
      <div className="corner-ticks bg-panel-2 border border-line p-3 text-center">
        <div className="text-[10px] text-text-dim tracking-widest">
          SILICONE {c.silicone_exact ? (
            <span className="text-ok">· EXACT (mesh volume)</span>
          ) : (
            "ESTIMATE"
          )}
        </div>
        <div className="display text-3xl font-extrabold text-accent leading-tight">
          {c.silicone_litres.toFixed(1)} L
        </div>
        <div className="text-[10px] text-text-dim">at {c.pour_depth} mm pour depth</div>
        {c.spacer_savings_l > 0 && (
          <div className="text-[10px] text-ok mt-0.5">
            spacers save {c.spacer_savings_l.toFixed(1)} L
          </div>
        )}
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">
          Sheet strips — {c.sheets.stock_thickness} mm stock, {c.sheets.strip_width} mm wide
        </h3>
        <Row label={`${c.sheets.long_wall.count}× long wall`} value={`${c.sheets.long_wall.length} mm`} />
        <Row label={`${c.sheets.short_wall.count}× short wall`} value={`${c.sheets.short_wall.length} mm`} />
        <p className="text-[10px] text-text-dim mt-1">{c.sheets.note}</p>
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">Base board</h3>
        <Row label="minimum" value={`${c.base_board_min.x} × ${c.base_board_min.y} mm`} />
      </div>

      <div>
        <h3 className="text-[11px] font-bold text-text-dim mb-1">Print queue</h3>
        <Row label="corner brackets" value={`${c.print.corners}×`} />
        <Row
          label="wall braces"
          value={`${c.print.braces}× (${c.print.braces_per_long_wall}/long, ${c.print.braces_per_short_wall}/short)`}
        />
        <Row label="bolts" value={`${c.bolts.count}× ${c.bolts.spec}`} />
      </div>

      <p className="text-[10px] text-accent-dim border border-accent-dim/40 bg-accent/5 p-2">
        ⚠ bolt line at z = {c.bolts.bolt_line_z} mm — {c.bolts.note}
      </p>
    </div>
  );
}
