import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth";
import { listUserStations } from "@/services/stations.services";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0, O, 1, I
const KEY_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

function generateDeviceKey(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function hashSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

function normalizeMac(raw?: string | null): string | null {
  if (!raw) return null;
  const clean = raw.replace(/[^0-9A-Fa-f]/g, "").toUpperCase();
  if (clean.length !== 12) return null;
  return clean.match(/.{2}/g)!.join(":");
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const stations = await listUserStations(userId);
  return NextResponse.json(
    { stations },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    deviceKey?: string;
    macAddress?: string;
  };

  const name = body.name?.trim() || "wsclimate";
  const requestedKey = body.deviceKey?.trim().toUpperCase();

  if (requestedKey && !KEY_REGEX.test(requestedKey)) {
    return NextResponse.json(
      { error: "Chave inválida. Use 8 caracteres alfanuméricos (sem 0, O, 1, I)." },
      { status: 400 }
    );
  }

  const macAddress = normalizeMac(body.macAddress);
  const deviceKey = requestedKey || generateDeviceKey(8);
  const deviceSecret = crypto.randomBytes(24).toString("hex");
  const secretHash = hashSecret(deviceSecret);

  try {
    const station = await prisma.station.create({
      data: {
        userId,
        name,
        deviceKey,
        macAddress,
        secretHash,
        provisioned: false,
      },
      select: {
        id: true,
        name: true,
        deviceKey: true,
        macAddress: true,
        provisioned: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { station, deviceSecret },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";

    if (code === "P2002") {
      return NextResponse.json(
        { error: "Já existe uma estação cadastrada com essa chave ou MAC." },
        { status: 409 }
      );
    }

    throw err;
  }
}