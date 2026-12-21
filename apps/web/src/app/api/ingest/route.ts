import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidStationKey, normalizeStationKey } from "@/lib/station-key";

export async function POST(req: Request) {
  const rawKey = req.headers.get("x-station-key") ?? req.headers.get("x-api-key") ?? "";
  const stationKey = normalizeStationKey(rawKey);

  if (!isValidStationKey(stationKey)) {
    return NextResponse.json({ ok: false, error: "Chave de estação inválida." }, { status: 401 });
  }

  const station = await prisma.station.findUnique({
    where: { stationKey },
    select: { id: true, active: true },
  });

  if (!station || !station.active) {
    return NextResponse.json({ ok: false, error: "Estação não autorizada." }, { status: 401 });
  }

  const data = await req.json().catch(() => null);
  if (!data || typeof data.temp_c !== "number" || typeof data.humidity_pct !== "number") {
    return NextResponse.json({ ok: false, error: "Payload inválido." }, { status: 400 });
  }

  try {
    const reading = await prisma.telemetryReading.create({
      data: {
        stationId: station.id,
        subcode: data.subcode ? String(data.subcode) : null,
        uptimeMs: data.uptime_ms != null ? BigInt(data.uptime_ms) : null,
        tempC: Number(data.temp_c),
        tempF: data.temp_f != null ? Number(data.temp_f) : null,
        humidityPct: Number(data.humidity_pct),
        windSpeedMs: Number(data.wind_speed_ms ?? 0),
        windGustMs: Number(data.wind_gust_ms ?? 0),
        windDirDeg: Number(data.wind_dir_deg ?? 0),
        rainMm: Number(data.rain_mm ?? 0),
        lux: Number(data.lux ?? 0),
        uvIndex: Number(data.uv_index ?? 0),
        rfEvents: data.rf_events != null ? BigInt(data.rf_events) : null,
        rfOverflow: data.rf_overflow != null ? Number(data.rf_overflow) : 0,
      },
      select: { id: true, receivedAt: true },
    });

    return NextResponse.json({ ok: true, id: reading.id }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: "Falha ao persistir leitura." }, { status: 500 });
  }
}