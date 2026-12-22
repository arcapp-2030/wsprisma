"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BleProvisionModal } from "@/components/BleProvisionModal";

interface StationItem {
  id: string;
  name: string;
  deviceKey: string;
  macAddress: string;
  provisioned: boolean;
  lastSeenAt: string;
}

export function StationDashboard({ stations }: { stations: StationItem[] }) {
  const [bleModalOpen, setBleModalOpen] = useState(false);
  const router = useRouter();
  const [name, setName] = useState("");
  const [deviceKey, setStationKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAddStation(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/stations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "Estação WS Climate",
          deviceKey: deviceKey.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Erro ao vincular estação.");
        return;
      }
      setName("");
      setStationKey("");
      router.refresh();
    } catch {
      setError("Erro de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <>
      <div className="mx-auto max-w-4xl px-4 py-10 text-slate-100">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Minhas Estações</h1>
            <p className="text-sm text-slate-400">WS Science Climate</p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            Sair
          </button>
        </header>

        <section className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-3 text-base font-semibold">Adicionar estação</h2>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBleModalOpen(true)}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500"
            >
              Vincular via Bluetooth
            </button>
          </div>
          <form
            onSubmit={handleAddStation}
            className="grid gap-3 md:grid-cols-[1fr_180px_auto]"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome da estação (ex.: Sede / Galpão)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
            />
            <input
              type="text"
              required
              maxLength={8}
              value={deviceKey}
              onChange={(e) => setStationKey(e.target.value)}
              placeholder="Chave (8 chars)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {loading ? "Salvando..." : "Vincular"}
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          {stations.length === 0 ? (
            <p className="text-sm text-slate-400">
              Nenhuma estação vinculada ainda. Informe a chave de 8 caracteres
              impressa na caixa para começar.
            </p>
          ) : (
            stations.map((s) => (
              <Link
                key={s.id}
                href={`/stations/${s.id}`}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5 transition hover:border-sky-500/50"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{s.name}</h3>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-sky-300">
                    {s.deviceKey}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {s.macAddress} · {s.lastSeenAt}
                </p>
              </Link>
            ))
          )}
        </section>
      </div>

      <BleProvisionModal
        open={bleModalOpen}
        onClose={() => setBleModalOpen(false)}
        onProvisioned={() => {
          setBleModalOpen(false);
          router.refresh();
        }}
      />
    </>
  );
}