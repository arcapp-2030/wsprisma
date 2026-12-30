import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import {
  getStationTelemetryByKey,
  resolveTelemetryParam,
  TELEMETRY_PARAM_MAP,
} from "@/services/stations.services";

function parseIsoDate(raw: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const deviceKey = sp.get("key") ?? sp.get("deviceKey");
  const paramRaw = sp.get("param") ?? sp.get("metric") ?? "temperature";
  const fromRaw = sp.get("from");
  const toRaw = sp.get("to");
  const limitRaw = Number(sp.get("limit") ?? "200");

  if (!deviceKey || !deviceKey.trim()) {
    return NextResponse.json(
      { error: "Parâmetro 'key' (chave da estação) é obrigatório." },
      { status: 400 }
    );
  }

  const resolved = resolveTelemetryParam(paramRaw);
  if (!resolved) {
    return NextResponse.json(
      {
        error: "Parâmetro de telemetria inválido.",
        allowed: Object.keys(TELEMETRY_PARAM_MAP),
      },
      { status: 400 }
    );
  }

  const from = fromRaw ? parseIsoDate(fromRaw) : undefined;
  const to = toRaw ? parseIsoDate(toRaw) : undefined;

  if (fromRaw && !from) {
    return NextResponse.json({ error: "Data 'from' inválida (use ISO-8601)." }, { status: 400 });
  }
  if (toRaw && !to) {
    return NextResponse.json({ error: "Data 'to' inválida (use ISO-8601)." }, { status: 400 });
  }
  if (from && to && from > to) {
    return NextResponse.json({ error: "'from' não pode ser maior que 'to'." }, { status: 400 });
  }

  const data = await getStationTelemetryByKey({
    userId,
    deviceKey,
    column: resolved.column,
    from: from ?? undefined,
    to: to ?? undefined,
    limit: Number.isFinite(limitRaw) ? limitRaw : 200,
  });

  if (!data) {
    return NextResponse.json(
      { error: "Estação não encontrada para esta chave." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      station: data.station,
      param: resolved.param,
      column: resolved.column,
      from: from ? from.toISOString() : null,
      to: to ? to.toISOString() : null,
      count: data.points.length,
      points: data.points,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}