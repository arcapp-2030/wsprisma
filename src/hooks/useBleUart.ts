"use client";

import { useCallback, useRef, useState } from "react";

export const NUS_SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
export const NUS_RX_UUID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
export const NUS_TX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

export type BleHelloPayload = {
  type: "HELLO";
  model?: string;
  fw?: string;
  mac?: string;
  deviceKey?: string;
  provisioned?: boolean;
};

export type BleStatus = "idle" | "connecting" | "connected" | "provisioning" | "error";

export function useBleUart() {
  const [status, setStatus] = useState<BleStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [hello, setHello] = useState<BleHelloPayload | null>(null);

  const deviceRef = useRef<BluetoothDevice | null>(null);
  const rxCharRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
  const txCharRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
  const txListenerRef = useRef<((event: Event) => void) | null>(null);
  const bufferRef = useRef("");
  const waitersRef = useRef<Array<(msg: Record<string, unknown>) => void>>([]);

  const isSupported =
    typeof navigator !== "undefined" && typeof navigator.bluetooth !== "undefined";

  const waitForMessage = useCallback(
    (predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 15000) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        let settled = false;

        const handler = (msg: Record<string, unknown>) => {
          if (settled || !predicate(msg)) return;
          settled = true;
          window.clearTimeout(timer);
          waitersRef.current = waitersRef.current.filter((fn) => fn !== handler);
          resolve(msg);
        };

        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          waitersRef.current = waitersRef.current.filter((fn) => fn !== handler);
          reject(new Error("Tempo esgotado aguardando resposta do ESP32-S3 via BLE."));
        }, timeoutMs);

        waitersRef.current.push(handler);
      }),
    []
  );

  const writePayload = useCallback(async (payload: Record<string, unknown>) => {
    const rx = rxCharRef.current;
    if (!rx) throw new Error("Característica BLE RX não está conectada.");

    const encoder = new TextEncoder();
    const bytes = encoder.encode(`${JSON.stringify(payload)}\n`);
    const chunkSize = 160;

    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const chunk = bytes.slice(offset, offset + chunkSize);
      try {
        if (
          "writeValueWithoutResponse" in rx &&
          typeof rx.writeValueWithoutResponse === "function"
        ) {
          await rx.writeValueWithoutResponse(chunk);
        } else {
          await rx.writeValue(chunk);
        }
      } catch {
        await rx.writeValue(chunk);
      }
    }
  }, []);

  const connect = useCallback(async () => {
    if (!isSupported) {
      setError("Web Bluetooth não é suportado neste navegador (use Chrome/Edge em HTTPS).");
      setStatus("error");
      return null;
    }

    setError(null);
    setStatus("connecting");
    bufferRef.current = "";
    waitersRef.current = [];

    try {
      const bluetooth = navigator.bluetooth;
      if (!bluetooth) {
        throw new Error("Web Bluetooth indisponível neste navegador.");
      }

      const device = await bluetooth.requestDevice({
        filters: [{ services: [NUS_SERVICE_UUID] }],
        optionalServices: [NUS_SERVICE_UUID],
      });

      deviceRef.current = device;
      setDeviceName(device.name || "wsclimate");

      const handleDisconnect = () => {
        rxCharRef.current = null;
        txCharRef.current = null;
        setStatus("idle");
      };

      device.removeEventListener("gattserverdisconnected", handleDisconnect);
      device.addEventListener("gattserverdisconnected", handleDisconnect);

      const server = await device.gatt?.connect();
      if (!server) throw new Error("Falha ao abrir conexão GATT.");

      const service = await server.getPrimaryService(NUS_SERVICE_UUID);
      const rxChar = await service.getCharacteristic(NUS_RX_UUID);
      const txChar = await service.getCharacteristic(NUS_TX_UUID);

      if (txCharRef.current && txListenerRef.current) {
        txCharRef.current.removeEventListener(
          "characteristicvaluechanged",
          txListenerRef.current
        );
      }

      rxCharRef.current = rxChar;
      txCharRef.current = txChar;

      const decoder = new TextDecoder();
      await txChar.startNotifications();

      const onNotify = (event: Event) => {
        const target = event.currentTarget as BluetoothRemoteGATTCharacteristic | null;
        if (!target?.value) return;

        bufferRef.current += decoder.decode(target.value, { stream: true });
        const lines = bufferRef.current.split("\n");
        bufferRef.current = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const parsed = JSON.parse(trimmed) as Record<string, unknown>;
            if (parsed.type === "HELLO") {
              setHello(parsed as BleHelloPayload);
            }
            for (const waiter of [...waitersRef.current]) {
              waiter(parsed);
            }
          } catch {
            // Ignora linhas parciais ou logs não-JSON
          }
        }
      };

      txListenerRef.current = onNotify;
      txChar.addEventListener("characteristicvaluechanged", onNotify);

      setStatus("connected");
      await writePayload({ cmd: "HELLO" });
      const helloMsg = (await waitForMessage((m) => m.type === "HELLO", 8000)) as BleHelloPayload;
      setHello(helloMsg);
      return helloMsg;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao conectar via BLE.";
      setError(msg);
      setStatus("error");
      return null;
    }
  }, [isSupported, waitForMessage, writePayload]);

  const provision = useCallback(
    async (params: {
      ssid: string;
      pass: string;
      deviceKey: string;
      deviceSecret: string;
      ingestUrl: string;
    }) => {
      setError(null);
      setStatus("provisioning");
      try {
        await writePayload({ cmd: "PROVISION", ...params });
        const reply = await waitForMessage(
          (m) => m.type === "ACK" || m.type === "ERR",
          25000
        );
        if (reply.type === "ERR") {
          throw new Error(String(reply.message || reply.code || "Falha no provisionamento."));
        }
        setStatus("connected");
        return reply;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro ao enviar credenciais.";
        setError(msg);
        setStatus("error");
        throw err;
      }
    },
    [waitForMessage, writePayload]
  );

  const disconnect = useCallback(() => {
    if (txCharRef.current && txListenerRef.current) {
      txCharRef.current.removeEventListener(
        "characteristicvaluechanged",
        txListenerRef.current
      );
    }
    txListenerRef.current = null;
    deviceRef.current?.gatt?.disconnect();
    rxCharRef.current = null;
    txCharRef.current = null;
    setStatus("idle");
  }, []);

  return {
    isSupported,
    status,
    error,
    deviceName,
    hello,
    connect,
    provision,
    disconnect,
  };
}