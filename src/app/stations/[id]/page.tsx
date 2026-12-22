import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth";

interface StationPageProps {
  params: Promise<{ id: string }>;
}

type StationReading = {
  id: string;
  receivedAt: Date | string;
  tempC: number;
  humidityPct: number;
  windSpeedMs: number;
  windGustMs: number;
  windDirDeg: number;
  rainMm: number;
  lux: number;
  uvIndex: number;
  rfOverflow?: number | null;
};

async function StationContent({ params }: StationPageProps) {
  const userId = await getSessionUserId();
  if (!userId) {
    redirect("/");
  }

  const { id } = await params;

  const station = await prisma.station.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      name: true,
      deviceKey: true,
      macAddress: true,
      firmwareVer: true,
      provisioned: true,
      lastSeenAt: true,
      createdAt: true,
    },
  });

  if (!station || station.userId !== userId) {
    notFound();
  }

  const readings: StationReading[] = [];
  const stationTitle = station.name ?? "Estação Cotech-367959";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 text-slate-100">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-sky-400 hover:underline">
            ← Voltar para estações
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">{stationTitle}</h1>
          <p className="text-sm text-slate-400">
            Modelo: {station.firmwareVer ? `Cotech-367959 (fw ${station.firmwareVer})` : "Cotech-367959"} · Chave:{" "}
            <code className="text-slate-200">{station.deviceKey}</code> · MAC:{" "}
            <code className="text-slate-200">{station.macAddress ?? "Pendente"}</code> ·{" "}
            {station.provisioned ? "Provisionada" : "Pendente"}
          </p>
        </div>
      </div>

      <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-3 py-3">Recebido em</th>
              <th className="px-3 py-3">Temp (°C)</th>
              <th className="px-3 py-3">Umid (%)</th>
              <th className="px-3 py-3">Vento (m/s)</th>
              <th className="px-3 py-3">Rajada</th>
              <th className="px-3 py-3">Dir (°)</th>
              <th className="px-3 py-3">Chuva (mm)</th>
              <th className="px-3 py-3">Lux</th>
              <th className="px-3 py-3">UV</th>
              <th className="px-3 py-3">RF Ovf</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {readings.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-slate-400">
                  Nenhuma leitura recebida ainda para esta estação.
                </td>
              </tr>
            ) : (
              readings.map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/40">
                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-300">
                    {new Date(r.receivedAt).toLocaleString("pt-BR")}
                  </td>
                  <td className="px-3 py-2.5">{r.tempC.toFixed(1)}</td>
                  <td className="px-3 py-2.5">{r.humidityPct.toFixed(1)}</td>
                  <td className="px-3 py-2.5">{r.windSpeedMs.toFixed(1)}</td>
                  <td className="px-3 py-2.5">{r.windGustMs.toFixed(1)}</td>
                  <td className="px-3 py-2.5">{r.windDirDeg.toFixed(0)}</td>
                  <td className="px-3 py-2.5">{r.rainMm.toFixed(2)}</td>
                  <td className="px-3 py-2.5">{r.lux.toFixed(1)}</td>
                  <td className="px-3 py-2.5">{r.uvIndex}</td>
                  <td className="px-3 py-2.5">{r.rfOverflow ?? 0}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default function StationDetailPage({ params }: StationPageProps) {
  return (
    <main className="min-h-screen bg-slate-950">
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-400">
            Carregando estação...
          </div>
        }
      >
        <StationContent params={params} />
      </Suspense>
    </main>
  );
}