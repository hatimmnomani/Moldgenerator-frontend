// The generic /api rewrite can't stream large multipart bodies reliably,
// so uploads get a dedicated forwarding route (same issue as /api/analyze).
export async function POST(req: Request) {
  const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
  const form = await req.formData();
  const r = await fetch(`${backend}/analyze-twopart/jobs`, { method: "POST", body: form });
  return new Response(await r.arrayBuffer(), {
    status: r.status,
    headers: { "content-type": r.headers.get("content-type") ?? "application/json" },
  });
}
