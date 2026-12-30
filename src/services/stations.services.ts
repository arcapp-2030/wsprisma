import { prisma } from "@/lib/prisma";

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