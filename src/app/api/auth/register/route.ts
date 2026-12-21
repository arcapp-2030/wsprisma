import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createSessionCookie } from "@/lib/auth";

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const name = body?.name ? String(body.name).trim() : null;

  if (!email || password.length < 8) {
    return NextResponse.json(
      { ok: false, error: "E-mail e senha (mín. 8 caracteres) são obrigatórios." },
      { status: 400 }
    );
  }

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json(
      { ok: false, error: "Usuário já cadastrado." },
      { status: 409 }
    );
  }

  const user = await prisma.user.create({
    data: { email, name, passwordHash: hashPassword(password) },
    select: { id: true, email: true, name: true },
  });

  const res = NextResponse.json({ ok: true, user }, { status: 201 });
  await createSessionCookie(res, user.id);
  return res;
}