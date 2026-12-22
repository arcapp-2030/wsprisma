import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidStationKey, normalizeStationKey } from "@/lib/station-key";
import crypto from "crypto";

function verifySecret(secret: string, expectedHash: string): boolean {
  const actual = crypto.createHash("sha256").update(secret).digest();
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export async function POST(req: Request) {
  const deviceKey = req.headers.get("x-device-key")?.trim().toUpperCase();
  const deviceSecret = req.headers.get("x-device-secret")?.trim();
 
  if (!deviceKey || !deviceSecret) {
  return NextResponse.json({ error: "Credenciais do dispositivo ausentes." }, { status: 401 });
}

  const station = await prisma.station.findUnique({ where: { deviceKey } });
if (!station || !verifySecret(deviceSecret, station.secretHash)) {
  return NextResponse.json({ error: "Credenciais inválidas." }, { status: 403 });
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