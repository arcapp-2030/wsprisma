const NUS_SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_RX_UUID      = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_TX_UUID      = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

const CHUNK_SIZE = 20;

let device = null;
let server = null;
let rxChar = null;
let txChar = null;
let notifyBuffer = "";

const el = (id) => document.getElementById(id);

function log(msg) {
  const pre = el("log");
  const ts = new Date().toLocaleTimeString();
  pre.textContent += `[${ts}] ${msg}\n`;
  pre.scrollTop = pre.scrollHeight;
}

function setStatus(text) {
  el("status").textContent = text;
}

function setControlsEnabled(connected) {
  for (const id of [
    "btnDisconnect", "btnGetCfg", "btnSaveCfg",
    "btnPortalOn", "btnPortalOff", "btnReboot", "btnFactoryReset"
  ]) {
    el(id).disabled = !connected;
  }
  el("btnConnect").disabled = connected;
}

function handleNotifyLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  log(`ESP32: ${trimmed}`);

  try {
    const data = JSON.parse(trimmed);
    if (data.event === "cfg") {
      el("ssid").value = data.ssid || "";
      el("url").value = data.url || "";
      el("httpEn").checked = Boolean(data.http_en);
    }
  } catch (_) {
    // Mensagem nao-JSON ignorada no parser
  }
}

function onTxNotification(event) {
  const chunk = new TextDecoder().decode(event.target.value);
  notifyBuffer += chunk;
  const parts = notifyBuffer.split(/\r?\n/);
  notifyBuffer = parts.pop() || "";
  for (const part of parts) {
    handleNotifyLine(part);
  }
}

async function writeChunked(bytes) {
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.slice(i, i + CHUNK_SIZE);
    if (typeof rxChar.writeValueWithoutResponse === "function" &&
        rxChar.properties.writeWithoutResponse) {
      await rxChar.writeValueWithoutResponse(slice);
    } else {
      await rxChar.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

async function sendCommand(obj) {
  if (!rxChar) {
    log("Erro: BLE não conectado.");
    return;
  }
  const payload = JSON.stringify(obj) + "\n";
  const bytes = new TextEncoder().encode(payload);
  log(`TX: ${payload.trim()}`);
  await writeChunked(bytes);
}

async function connectBle() {
  if (!navigator.bluetooth) {
    log("Web Bluetooth indisponível neste navegador.");
    return;
  }

  try {
    setStatus("Buscando Cotech-S3-BLE...");
    device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "Cotech" }, {namePrefix: "WS"}],
      optionalServices: [NUS_SERVICE_UUID]
    });

    device.addEventListener("gattserverdisconnected", () => {
      setControlsEnabled(false);
      setStatus("Desconectado");
      log("BLE desconectado.");
    });

    server = await device.gatt.connect();
    const service = await server.getPrimaryService(NUS_SERVICE_UUID);
    rxChar = await service.getCharacteristic(NUS_RX_UUID);
    txChar = await service.getCharacteristic(NUS_TX_UUID);

    await txChar.startNotifications();
    txChar.addEventListener("characteristicvaluechanged", onTxNotification);

    setControlsEnabled(true);
    setStatus(`Conectado: ${device.name || "ESP32-S3"}`);
    await sendCommand({ cmd: "get_cfg" });
  } catch (err) {
    setStatus("Falha na conexão BLE");
    log(`Erro BLE: ${err.message || err}`);
  }
}

function disconnectBle() {
  if (device && device.gatt.connected) {
    device.gatt.disconnect();
  }
  setControlsEnabled(false);
  setStatus("Desconectado");
}

el("btnConnect").addEventListener("click", connectBle);
el("btnDisconnect").addEventListener("click", disconnectBle);
el("btnGetCfg").addEventListener("click", () => sendCommand({ cmd: "get_cfg" }));

el("btnSaveCfg").addEventListener("click", async () => {
  const cmd = {
    cmd: "set_cfg",
    ssid: el("ssid").value.trim(),
    url: el("url").value.trim(),
    http_en: el("httpEn").checked
  };
  const pass = el("pass").value;
  const key = el("key").value.trim();
  if (pass.length > 0) cmd.pass = pass;
  if (key.length > 0) cmd.key = key;

  await sendCommand(cmd);
  el("pass").value = "";
  el("key").value = "";
});

el("btnPortalOn").addEventListener("click", () => sendCommand({ cmd: "portal", enable: true }));
el("btnPortalOff").addEventListener("click", () => sendCommand({ cmd: "portal", enable: false }));
el("btnReboot").addEventListener("click", () => sendCommand({ cmd: "reboot" }));
el("btnFactoryReset").addEventListener("click", () => {
  if (confirm("Apagar todas as configurações (NVS) e reiniciar o ESP32-S3?")) {
    sendCommand({ cmd: "factory_reset" });
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => log(`SW erro: ${err}`));
  });
}