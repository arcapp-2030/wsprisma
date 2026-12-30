import { prisma } from "@/lib/prisma";

export const TELEMETRY_PARAM_MAP = {
  temperature: "tempC",
  temp: "tempC",
  temp_c: "tempC",
  humidity: "humidityPct",
  humidity_pct: "humidityPct",
  wind_speed: "windSpeedMs",
  wind_gust: "windGustMs",
  wind_dir: "windDirDeg",
  rain: "rainMm",
  lux: "lux",
  uv: "uvIndex",
  rf_overflow: "rfOverflow",
} as const;

export type TelemetryParamKey = keyof typeof TELEMETRY_PARAM_MAP;
export type TelemetryColumn = (typeof TELEMETRY_PARAM_MAP)[TelemetryParamKey];

export function resolveTelemetryParam(raw?: string | null): {
  param: TelemetryParamKey;
  column: TelemetryColumn;
} | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase() as TelemetryParamKey;
  const column = TELEMETRY_PARAM_MAP[normalized];
  if (!column) return null;
  return { param: normalized, column };
}

export async function getStationTelemetryByKey(params: {
  userId: string;
  deviceKey: string;
  column: TelemetryColumn;
  from?: Date;
  to?: Date;
  limit?: number;
}) {
  const normalizedKey = params.deviceKey.trim().toUpperCase();

  const station = await prisma.station.findFirst({
    where: {
      deviceKey: normalizedKey,
      userId: params.userId,
    },
    select: {
      id: true,
      name: true,
      deviceKey: true,
      macAddress: true,
    },
  });

  if (!station) {
    return null;
  }

  const take = Math.min(Math.max(params.limit ?? 200, 1), 1000);

  // Quando o model de leituras existir no prisma/schema.prisma (ex.: prisma.reading),
  // use o select dinâmico apenas com a coluna validada pela allowlist:
  //
  // const rows = await prisma.reading.findMany({
  //   where: {
  //     stationId: station.id,
  //     receivedAt: {
  //       ...(params.from ? { gte: params.from } : {}),
  //       ...(params.to ? { lte: params.to } : {}),
  //     },
  //   },
  //   orderBy: { receivedAt: "asc" },
  //   take,
  //   select: {
  //     id: true,
  //     receivedAt: true,
  //     [params.column]: true,
  //   },
  // });
  void take;

  return {
    station,
    points: [] as Array<{ id: string; receivedAt: string; value: number | null }>,
  };
}

export interface StationSummaryDto {
  id: string;
  name: string;
  deviceKey: string;
  macAddress: string | null;
  firmwareVer: string | null;
  provisioned: boolean;
  provisionedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface ReadingDto {
  id: string;
  stationId: string;
  receivedAt: string;
  tempC: number;
  humidityPct: number;
  windSpeedMs: number;
  windGustMs: number;
  windDirDeg: number;
  rainMm: number;
  lux: number;
  uvIndex: number;
  rfOverflow: number;
}

export async function listUserStations(userId: string): Promise<StationSummaryDto[]> {
  const rows = await prisma.station.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      deviceKey: true,
      macAddress: true,
      firmwareVer: true,
      provisioned: true,
      provisionedAt: true,
      lastSeenAt: true,
      createdAt: true,
    },
  });

  return rows.map((s) => ({
    id: s.id,
    name: s.name ?? "wsclimate",
    deviceKey: s.deviceKey,
    macAddress: s.macAddress,
    firmwareVer: s.firmwareVer,
    provisioned: s.provisioned,
    provisionedAt: s.provisionedAt ? s.provisionedAt.toISOString() : null,
    lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : null,
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function getUserStationById(userId: string, stationId: string) {
  const station = await prisma.station.findUnique({
    where: { id: stationId },
    select: {
      id: true,
      userId: true,
      name: true,
      deviceKey: true,
      macAddress: true,
      firmwareVer: true,
      provisioned: true,
      provisionedAt: true,
      lastSeenAt: true,
      createdAt: true,
    },
  });

  if (!station || station.userId !== userId) {
    return null;
  }

  return {
    id: station.id,
    name: station.name ?? "wsclimate",
    deviceKey: station.deviceKey,
    macAddress: station.macAddress,
    firmwareVer: station.firmwareVer,
    provisioned: station.provisioned,
    provisionedAt: station.provisionedAt ? station.provisionedAt.toISOString() : null,
    lastSeenAt: station.lastSeenAt ? station.lastSeenAt.toISOString() : null,
    createdAt: station.createdAt.toISOString(),
  };
}

export async function listStationReadings(params: {
  userId: string;
  stationId: string;
  limit?: number;
  from?: Date;
  to?: Date;
}): Promise<{ authorized: boolean; readings: ReadingDto[] }> {
  const station = await prisma.station.findUnique({
    where: { id: params.stationId },
    select: { id: true, userId: true },
  });

  if (!station || station.userId !== params.userId) {
    return { authorized: false, readings: [] };
  }

  const take = Math.min(Math.max(params.limit ?? 50, 1), 500);

  // Quando o model de leituras existir no schema.prisma, substitua o array abaixo por:
  // const rows = await prisma.reading.findMany({
  //   where: {
  //     stationId: params.stationId,
  //     ...(params.from || params.to
  //       ? {
  //           receivedAt: {
  //             ...(params.from ? { gte: params.from } : {}),
  //             ...(params.to ? { lte: params.to } : {}),
  //           },
  //         }
  //       : {}),
  //   },
  //   orderBy: { receivedAt: "desc" },
  //   take,
  // });
  void take;

  return { authorized: true, readings: [] };
}