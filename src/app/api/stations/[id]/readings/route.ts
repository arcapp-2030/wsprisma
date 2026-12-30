import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { listStationReadings } from "@/services/stations.services";

function parseDateParam(raw: string | null): Date | undefined {
  if (!raw) return undefined;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = req.nextUrl;

  const limitParam = Number(searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitParam) ? limitParam : 50;
  const from = parseDateParam(searchParams.get("from"));
  const to = parseDateParam(searchParams.get("to"));

  const result = await listStationReadings({
    userId,
    stationId: id,
    limit,
    from,
    to,
  });

  if (!result.authorized) {
    return NextResponse.json({ error: "Estação não encontrada." }, { status: 404 });
  }

  return NextResponse.json(
    { stationId: id, count: result.readings.length, readings: result.readings },
    { headers: { "Cache-Control": "no-store" } }
  );
}