import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth";
import { isValidStationKey, normalizeStationKey } from "@/lib/station-key";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false, error: "Não autenticado" }, { status: 401 });

  const stations = await prisma.station.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, stationKey: true, model: true, active: true, createdAt: true },
  });

  return NextResponse.json({ ok: true, stations });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false, error: "Não autenticado" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const stationKey = normalizeStationKey(String(body?.stationKey ?? ""));
  const name = String(body?.name ?? "Estação WS Climate").trim() || "Estação WS Climate";

  if (!isValidStationKey(stationKey)) {
    return NextResponse.json(
      { ok: false, error: "A chave deve ter exatamente 8 caracteres alfanuméricos (A-Z, a-z, 0-9)." },
      { status: 400 }
    );
  }

  const existing = await prisma.station.findUnique({ where: { stationKey } });
  if (existing) {
    return NextResponse.json(
      { ok: false, error: "Esta chave de estação já está vinculada." },
      { status: 409 }
    );
  }

  const station = await prisma.station.create({
    data: { userId, name, stationKey },
  });

  return NextResponse.json({ ok: true, station }, { status: 201 });
}