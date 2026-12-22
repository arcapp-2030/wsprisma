// src/app/api/stations/provision-init/route.ts
import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0, O, 1, I

function generateDeviceKey(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function normalizeMac(raw?: string): string | null {
  if (!raw) return null;
  const hex = raw.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g)!.join(":");
}

function hashSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    macAddress?: string;
    firmwareVer?: string;
  };

  const macAddress = normalizeMac(body.macAddress);
  if (body.macAddress && !macAddress) {
    return NextResponse.json({ error: "Endereço MAC inválido." }, { status: 400 });
  }

  // Se já existe estação com esse MAC, exige que pertença ao mesmo usuário
  if (macAddress) {
    const existing = await prisma.station.findUnique({ where: { macAddress } });
    if (existing && existing.userId !== userId) {
      return NextResponse.json(
        { error: "Esta estação já está vinculada a outra conta." },
        { status: 409 }
      );
    }
  }

  const deviceSecret = crypto.randomBytes(24).toString("hex");
  const secretHash = hashSecret(deviceSecret);

  const station = macAddress
    ? await prisma.station.upsert({
        where: { macAddress },
        update: {
          name: body.name?.trim() || undefined,
          firmwareVer: body.firmwareVer?.trim() || undefined,
          secretHash,
          provisioned: true,
          provisionedAt: new Date(),
        },
        create: {
          userId,
          name: body.name?.trim() || "Cotech-367959",
          deviceKey: generateDeviceKey(8),
          secretHash,
          macAddress,
          firmwareVer: body.firmwareVer?.trim() || null,
          provisioned: true,
          provisionedAt: new Date(),
        },
      })
    : await prisma.station.create({
        data: {
          userId,
          name: body.name?.trim() || "Cotech-367959",
          deviceKey: generateDeviceKey(8),
          secretHash,
          firmwareVer: body.firmwareVer?.trim() || null,
          provisioned: true,
          provisionedAt: new Date(),
        },
      });

  return NextResponse.json({
    stationId: station.id,
    deviceKey: station.deviceKey,
    deviceSecret, // mostrar uma única vez no UI e enviar via BLE
    macAddress: station.macAddress,
    ingestUrl: "https://wsprisma.vercel.app/api/ingest",
  });
}