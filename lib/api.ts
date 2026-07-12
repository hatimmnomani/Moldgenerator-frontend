export type Params = Record<string, number | boolean>;

export type SchemaResponse = {
  schema: {
    properties: Record<
      string,
      { minimum?: number; maximum?: number; default?: number | boolean; description?: string; type?: string }
    >;
  };
  defaults: Params;
  parts: string[];
};

export type Cutlist = {
  interior: { x: number; y: number; wall_h: number };
  sheets: {
    stock_thickness: number;
    strip_width: number;
    long_wall: { count: number; length: number };
    short_wall: { count: number; length: number };
    note: string;
  };
  base_board_min: { x: number; y: number };
  print: { corners: number; braces: number; braces_per_long_wall: number; braces_per_short_wall: number };
  bolts: { count: number; spec: string; bolt_line_z: number; note: string };
  silicone_litres: number;
  silicone_exact: boolean;
  spacer_savings_l: number;
  pour_depth: number;
};

export type Spacer = {
  spacer_x: number;
  spacer_y: number;
  spacer_z: number;
  center_x: number;
  center_y: number;
  volume_l: number;
};

export type PolyCorner = {
  x: number; y: number; angle: number; reflex: boolean; rotation_z: number;
};
export type ArcCornerSpec = { angle: number; reflex: boolean };
export type PolyEdge = {
  length: number;
  cut_length: number;
  rotation_z: number;
  center: [number, number];
  braces: { x: number; y: number; rotation_z: number }[];
};

export type PolygonPlan = {
  vertices: [number, number][];
  corners: PolyCorner[];
  corner_radius: number;
  unique_corners: ArcCornerSpec[];
  outline: "concave" | "convex";
  edges: PolyEdge[];
  area_cm2: number;
  bolt_count: number;
  brace_count: number;
  base_board_min: { x: number; y: number };
  spacers: Spacer[];
  silicone: {
    gross_l: number;
    without_spacers_l: number;
    with_spacers_l: number;
    spacer_savings_l: number;
    vs_rect_savings_l: number;
  };
};

export type Analysis = {
  master_id: string;
  watertight: boolean;
  triangles: number;
  bbox: { x: number; y: number; z: number };
  master_volume_l: number;
  master_offset: [number, number];
  master_z_shift: number;
  suggested: Record<string, number>;
  spacers: Spacer[];
  polygon: PolygonPlan | null;
  silicone: {
    gross_l: number;
    without_spacers_l: number;
    with_spacers_l: number;
    spacer_savings_l: number;
  };
};

export type MoldMode = "rect" | "poly";

export type BoardTile = {
  row: number; col: number;
  bounds: [number, number, number, number];
  pin_east: boolean; pin_north: boolean; socket_west: boolean; socket_south: boolean;
};

export type TwoPartBoard = {
  tiles: BoardTile[];
  tile_count: number;
  buttons: [number, number][];
  button_count: number;
  pocket_area_cm2: number;
};

export type TwoPartAnalysis = {
  master_id: string;
  bbox: { x: number; y: number; z: number };
  orientation: { tilt_x: number; tilt_y: number };
  parting_height: number;
  undercut_score: number;
  clean_split: boolean;
  mesh_repaired: boolean;
  suggested: {
    interior_x: number; interior_y: number; wall_h: number; pour_depth: number;
    master_x: number; master_y: number; master_z: number;
  };
  board: TwoPartBoard | null;
};

export type Layout = {
  parts: { part: string; position: [number, number, number]; rotation_z: number }[];
  ghosts: { size: [number, number, number]; position: [number, number, number] }[];
  master: { size: [number, number, number]; position: [number, number, number] };
};

async function post<T>(path: string, params: Params, signal?: AbortSignal): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ params }),
    signal,
  });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

export const fetchSchema = async (): Promise<SchemaResponse> => {
  const r = await fetch("/api/schema");
  if (!r.ok) throw new Error(`schema: ${r.status}`);
  return r.json();
};

export const fetchCutlist = (params: Params, signal?: AbortSignal) =>
  post<Cutlist>("/api/cutlist", params, signal);

export const fetchLayout = (params: Params, signal?: AbortSignal) =>
  post<Layout>("/api/layout", params, signal);

export async function generateBlob(
  part: string,
  format: "stl" | "step",
  params: Params,
  signal?: AbortSignal,
): Promise<Blob> {
  const r = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ part, format, params }),
    signal,
  });
  if (!r.ok) throw new Error(`generate ${part}: ${r.status}`);
  return r.blob();
}

export async function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadZip(
  params: Params, spacers: Spacer[] = [], arcCorners: ArcCornerSpec[] = [],
) {
  const r = await fetch("/api/all.zip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      params,
      spacers: spacers.map(({ spacer_x, spacer_y, spacer_z }) => ({ spacer_x, spacer_y, spacer_z })),
      arc_corners: arcCorners,
    }),
  });
  if (!r.ok) throw new Error(`zip: ${r.status}`);
  downloadBlob(await r.blob(), "moldbox.zip");
}

export async function analyzeFile(file: File): Promise<Analysis> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("/api/analyze", { method: "POST", body: fd });
  if (!r.ok) throw new Error(`analyze: ${r.status}`);
  return r.json();
}

export async function fetchMasterStl(mid: string): Promise<ArrayBuffer> {
  const r = await fetch(`/api/master/${mid}`);
  if (!r.ok) throw new Error(`master: ${r.status}`);
  return r.arrayBuffer();
}

export async function analyzeTwoPartFile(file: File): Promise<TwoPartAnalysis> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("/api/analyze-twopart", { method: "POST", body: fd });
  if (!r.ok) throw new Error(`analyze-twopart: ${r.status}`);
  return r.json();
}

export type TwoPartJob = {
  status: "pending" | "running" | "done" | "error";
  result: TwoPartAnalysis | null;
  error: string | null;
};

// Async alternative to analyzeTwoPartFile: submits a background job instead
// of blocking on a single (potentially long, on a real master) HTTP request.
export async function submitTwoPartJob(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("/api/analyze-twopart/jobs", { method: "POST", body: fd });
  if (!r.ok) throw new Error(`analyze-twopart/jobs: ${r.status}`);
  const body = await r.json();
  return body.job_id as string;
}

export async function getTwoPartJob(jobId: string): Promise<TwoPartJob> {
  const r = await fetch(`/api/analyze-twopart/jobs/${jobId}`);
  if (!r.ok) throw new Error(`analyze-twopart/jobs/${jobId}: ${r.status}`);
  return r.json();
}

export async function pollTwoPartJob(jobId: string, intervalMs = 800): Promise<TwoPartAnalysis> {
  for (;;) {
    const job = await getTwoPartJob(jobId);
    if (job.status === "done") return job.result as TwoPartAnalysis;
    if (job.status === "error") throw new Error(job.error ?? "analysis failed");
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export async function rescoreTwoPart(
  masterId: string, tiltX: number, tiltY: number, height: number, params: Params,
): Promise<TwoPartAnalysis> {
  const r = await fetch("/api/rescore-twopart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ master_id: masterId, tilt_x: tiltX, tilt_y: tiltY, height, params }),
  });
  if (!r.ok) throw new Error(`rescore-twopart: ${r.status}`);
  return r.json();
}

export async function downloadTwoPartZip(
  masterId: string, params: Params, tiltX: number, tiltY: number, height: number,
) {
  const r = await fetch("/api/twopart.zip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ master_id: masterId, params, tilt_x: tiltX, tilt_y: tiltY, height }),
  });
  if (!r.ok) throw new Error(`twopart.zip: ${r.status}`);
  downloadBlob(await r.blob(), "moldbox_twopart.zip");
}
