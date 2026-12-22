"use client";

import { useState } from "react";
import { useBleUart } from "@/hooks/useBleUart";

interface BleProvisionModalProps {
  open: boolean;
  onClose: () => void;
  onProvisioned: () => void;
}

export function BleProvisionModal({
  open,
  onClose,
  onProvisioned,
}: BleProvisionModalProps) {
  const ble = useBleUart();

  const [stationName, setStationName] = useState("wsclimate");
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [stepMsg, setStepMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleConnectBle() {
    setStepMsg(null);
    const hello = await ble.connect();
    if (hello?.mac) {
      setStepMsg(`Conectado · MAC ${hello.mac}`);
    }
  }

  async function handleProvisionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ble.hello?.mac) {
      setStepMsg("Conecte o ESP32-S3 via Bluetooth antes de provisionar.");
      return;
    }
    if (!ssid.trim()) {
      setStepMsg("Informe o SSID da rede Wi-Fi.");
      return;
    }

    setBusy(true);
    setStepMsg("Solicitando credenciais ao servidor...");

    try {
      const initRes = await fetch("/api/stations/provision-init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: stationName.trim() || "Cotech-367959",
          macAddress: ble.hello.mac,
          firmwareVer: ble.hello.fw,
        }),
      });

      const initData = (await initRes.json()) as {
        error?: string;
        deviceKey?: string;
        deviceSecret?: string;
        ingestUrl?: string;
      };

      if (!initRes.ok || !initData.deviceKey || !initData.deviceSecret) {
        throw new Error(initData.error || "Falha ao inicializar provisionamento.");
      }

      setStepMsg(`Gravando chave ${initData.deviceKey} e Wi-Fi no ESP32-S3...`);

      await ble.provision({
        ssid: ssid.trim(),
        pass: password,
        deviceKey: initData.deviceKey,
        deviceSecret: initData.deviceSecret,
        ingestUrl: initData.ingestUrl || `${window.location.origin}/api/ingest`,
      });

      // Zera credenciais sensíveis e encerra a sessão GATT
      setPassword("");
      ble.disconnect();
      setStepMsg(`Estação ${initData.deviceKey} provisionada e vinculada.`);
      onProvisioned();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro no provisionamento.";
      setStepMsg(msg);
    } finally {
      setBusy(false);
    }
  }

  function handleClose() {
    setPassword("");
    ble.disconnect();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-5 text-slate-100">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Vincular & Provisionar via BLE</h2>
          <button
            type="button"
            onClick={handleClose}
            className="text-sm text-slate-400 hover:text-white"
          >
            Fechar
          </button>
        </div>

        <p className="mt-1 text-xs text-slate-400">
          Aproxime o ESP32-S3 em modo BLE UART (NUS) e clique para abrir o seletor do navegador.
        </p>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleConnectBle}
            disabled={!ble.isSupported || busy || ble.status === "connecting"}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {ble.status === "connecting"
              ? "Buscando..."
              : ble.hello?.mac
                ? "Reconectar BLE"
                : "Buscar Bluetooth"}
          </button>

          <span className="text-xs text-slate-300">
            {!ble.isSupported
              ? "Web Bluetooth indisponível neste navegador"
              : ble.hello?.mac
                ? `MAC: ${ble.hello.mac}`
                : "Não conectado"}
          </span>
        </div>

        <form onSubmit={handleProvisionSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs text-slate-400">Nome da estação</label>
            <input
              type="text"
              value={stationName}
              onChange={(e) => setStationName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400">SSID Wi-Fi</label>
            <input
              type="text"
              value={ssid}
              onChange={(e) => setSsid(e.target.value)}
              placeholder="Nome da rede Wi-Fi"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400">Senha Wi-Fi</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha da rede"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          {(stepMsg || ble.error) && (
            <p className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-amber-300">
              {ble.error || stepMsg}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!ble.hello?.mac || busy}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy ? "Provisionando..." : "Enviar e vincular"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}