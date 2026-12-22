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

function hashSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const stations = await prisma.station.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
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

  return NextResponse.json({ stations });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { name?: string };
  const name = body.name?.trim() || "Cotech-367959";
  const deviceKey = generateDeviceKey(8);
  const deviceSecret = crypto.randomBytes(24).toString("hex");
  const secretHash = hashSecret(deviceSecret);

  const station = await prisma.station.create({
    data: {
      userId,
      name,
      deviceKey,
      secretHash,
      provisioned: false,
    },
    select: {
      id: true,
      name: true,
      deviceKey: true,
      macAddress: true,
      provisioned: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ station, deviceSecret }, { status: 201 });
}