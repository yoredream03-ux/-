import { NextRequest } from "next/server";
import { db } from "@/db";
import { downloads } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/** PATCH /api/downloads/:id — update status/bytes of a recorded transfer. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return json({ ok: false, error: "invalid id" }, 400);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid JSON body" }, 400);
  }

  const patch: Partial<typeof downloads.$inferInsert> = {};
  if (typeof body.status === "string") patch.status = body.status.slice(0, 16);
  if (typeof body.bytes === "number" && Number.isFinite(body.bytes)) patch.bytes = Math.round(body.bytes);
  if (typeof body.error === "string") patch.error = body.error.slice(0, 500);
  if (typeof body.filename === "string") patch.filename = body.filename.slice(0, 255);

  if (Object.keys(patch).length === 0) {
    return json({ ok: false, error: "nothing to update" }, 400);
  }

  try {
    const rows = await db.update(downloads).set(patch).where(eq(downloads.id, numericId)).returning({
      id: downloads.id,
    });
    if (rows.length === 0) return json({ ok: false, error: "not found" }, 404);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "update failed" }, 500);
  }
}

/** DELETE /api/downloads/:id — remove a single history entry. */
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return json({ ok: false, error: "invalid id" }, 400);
  }
  try {
    await db.delete(downloads).where(eq(downloads.id, numericId));
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "delete failed" }, 500);
  }
}
