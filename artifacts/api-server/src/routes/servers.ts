import { Router, type IRouter } from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mineflayer from "mineflayer";
import {
  CreateServerBody,
  SendServerCommandBody,
  StartServerParams,
  StopServerParams,
  UpdateServerBody,
  UpdateServerParams,
} from "@workspace/api-zod";
import { logger } from "../lib/logger";

type ServerStatus = "stopped" | "connecting" | "connected" | "disconnected" | "error";
type AuthType = "offline" | "microsoft";

type ServerRecord = {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  authType: AuthType;
  version: string;
  authPassword: string;
  authRegistered: boolean;
  autoReconnect: boolean;
};

type LogLevel = "info" | "success" | "warning" | "error";
type PanelLog = {
  id: string;
  message: string;
  level: LogLevel;
  createdAt: string;
};

type RuntimeState = {
  bot: any;
  status: ServerStatus;
  connectedAt: string | null;
  reconnectAttempts: number;
  lastError: string | null;
  stopped: boolean;
  authHandled: boolean;
  transferTarget?: string;
  transferBot?: any;
  transferAttempts: number;
  transferClearTimer?: NodeJS.Timeout;
  transferRetryTimer?: NodeJS.Timeout;
  reconnectTimer?: NodeJS.Timeout;
  timeout?: NodeJS.Timeout;
};

const dataDir = path.resolve(process.env.PANEL_DATA_DIR ?? "artifacts/api-server/data");
const dataFile = path.join(dataDir, "servers.json");
const runtime = new Map<string, RuntimeState>();
const logs: PanelLog[] = [];

function ensureDataDir() {
  fs.mkdirSync(dataDir, { recursive: true });
}

function readServers(): ServerRecord[] {
  ensureDataDir();
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error: any) {
    if (error?.code !== "ENOENT") {
      logger.error({ err: error }, "Could not read panel server storage");
    }
    return [];
  }
}

function writeServers(servers: ServerRecord[]) {
  ensureDataDir();
  const temporary = `${dataFile}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(servers, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, dataFile);
}

function addLog(message: string, level: LogLevel = "info") {
  const entry = { id: crypto.randomUUID(), message, level, createdAt: new Date().toISOString() };
  logs.push(entry);
  if (logs.length > 300) logs.shift();
  if (level === "error") logger.error({ message }, "Panel event");
  else if (level === "warning") logger.warn({ message }, "Panel event");
  else logger.info({ message }, "Panel event");
}

function getServer(id: string) {
  return readServers().find((server) => server.id === id);
}

function publicServer(server: ServerRecord) {
  const state = runtime.get(server.id);
  return {
    id: server.id,
    name: server.name,
    host: server.host,
    port: server.port,
    username: server.username,
    authType: server.authType,
    version: server.version || null,
    running: Boolean(state && !state.stopped),
    status: state?.status ?? "stopped",
    connectedAt: state?.connectedAt ?? null,
    reconnectAttempts: state?.reconnectAttempts ?? 0,
    lastError: state?.lastError ?? null,
    hasAuthPassword: Boolean(server.authPassword),
  };
}

function normalizeInput(input: any, existing?: ServerRecord): ServerRecord {
  const host = String(input.host ?? existing?.host ?? "").trim();
  const name = String(input.name ?? existing?.name ?? host).trim();
  const username = String(input.username ?? existing?.username ?? "").trim();
  const port = Number(input.port ?? existing?.port);
  if (!name || name.length > 80) throw new Error("Sunucu adı 1-80 karakter olmalı.");
  if (!/^[a-zA-Z0-9._-]+$/.test(host) || host.length > 253) {
    throw new Error("Geçerli bir sunucu IP/alan adı girin.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Port 1-65535 arasında olmalı.");
  }
  if (!username || username.length > 16) throw new Error("Bot kullanıcı adı 1-16 karakter olmalı.");
  return {
    id: existing?.id ?? crypto.randomUUID(),
    name,
    host,
    port,
    username,
    authType: input.authType === "microsoft" ? "microsoft" : "offline",
    version: String(input.version ?? existing?.version ?? "").trim(),
    authPassword:
      input.authPassword !== undefined && input.authPassword !== ""
        ? String(input.authPassword)
        : existing?.authPassword ?? "",
    authRegistered: existing?.authRegistered ?? false,
    autoReconnect: input.autoReconnect ?? existing?.autoReconnect ?? true,
  };
}

function markAuthRegistered(serverId: string) {
  const servers = readServers();
  const index = servers.findIndex((server) => server.id === serverId);
  if (index < 0 || servers[index].authRegistered) return;
  servers[index] = { ...servers[index], authRegistered: true };
  writeServers(servers);
}

function clearReconnect(state: RuntimeState) {
  if (state.reconnectTimer) clearTimeout(state.reconnectTimer);
  state.reconnectTimer = undefined;
}

function stopState(server: ServerRecord, state: RuntimeState) {
  state.stopped = true;
  clearReconnect(state);
  if (state.timeout) clearTimeout(state.timeout);
  if (state.transferClearTimer) clearTimeout(state.transferClearTimer);
  if (state.transferRetryTimer) clearTimeout(state.transferRetryTimer);
  state.transferClearTimer = undefined;
  state.transferRetryTimer = undefined;
  state.transferTarget = undefined;
  state.transferBot = undefined;
  state.status = "stopped";
  state.connectedAt = null;
  if (state.bot) {
    const bot = state.bot;
    state.bot = null;
    try {
      bot.removeAllListeners();
      bot.end();
    } catch {
      // Socket may already be closed.
    }
  }
  addLog(`[${server.name}] Durduruldu.`, "warning");
}

function clearTransfer(state: RuntimeState) {
  if (state.transferClearTimer) clearTimeout(state.transferClearTimer);
  if (state.transferRetryTimer) clearTimeout(state.transferRetryTimer);
  state.transferClearTimer = undefined;
  state.transferRetryTimer = undefined;
  state.transferTarget = undefined;
  state.transferBot = undefined;
  state.transferAttempts = 0;
}

function sendPendingTransfer(server: ServerRecord, state: RuntimeState, bot: any) {
  if (!state.transferTarget || state.transferAttempts >= 3 || state.stopped || state.bot !== bot) return;
  const target = state.transferTarget;
  state.transferAttempts += 1;
  state.transferBot = bot;
  state.transferRetryTimer = setTimeout(() => {
    state.transferRetryTimer = undefined;
    if (state.stopped || state.bot !== bot || state.status !== "connected" || state.transferTarget !== target) return;
    bot.chat(`/server ${target}`);
    addLog(`[${server.name}] Paper sunucu aktarımı tekrar denendi: /server ${target}`, "info");
  }, 1200);
}

function connect(server: ServerRecord, state: RuntimeState) {
  if (state.stopped) return;
  clearReconnect(state);
  state.status = "connecting";
  state.authHandled = false;
  state.lastError = null;
  addLog(`[${server.name}] Bağlanıyor: ${server.host}:${server.port}`);

  try {
    const bot = mineflayer.createBot({
      username: server.username,
      auth: server.authType,
      host: server.host,
      port: server.port,
      ...(server.version ? { version: server.version } : {}),
      hideErrors: false,
      checkTimeoutInterval: 600000,
    });
    state.bot = bot;

    bot.on("messagestr", (message: string) => {
      if (state.authHandled || state.stopped || !server.authPassword) return;
      const text = String(message).toLowerCase();
      const register = text.includes("/register") || text.includes("register ") || text.includes("kayıt") || text.includes("kayit");
      const login = text.includes("/login") || text.includes("login ") || text.includes("giriş") || text.includes("giris") || text.includes("şifre") || text.includes("sifre");
      if (register && !server.authRegistered) {
        state.authHandled = true;
        bot.chat(`/register ${server.authPassword} ${server.authPassword}`);
        markAuthRegistered(server.id);
        server.authRegistered = true;
        addLog(`[${server.name}] Register komutu gönderildi.`, "success");
      } else if (login && server.authRegistered) {
        state.authHandled = true;
        bot.chat(`/login ${server.authPassword}`);
        addLog(`[${server.name}] Login komutu gönderildi.`, "success");
      }
    });

    bot.once("spawn", () => {
      if (state.bot !== bot || state.stopped) return;
      if (state.timeout) clearTimeout(state.timeout);
      state.status = "connected";
      state.connectedAt = new Date().toISOString();
      state.reconnectAttempts = 0;
      state.lastError = null;
      addLog(`[${server.name}] Bağlandı.`, "success");
      sendPendingTransfer(server, state, bot);
    });

    bot.on("kicked", (reason: unknown) => {
      const text = minecraftReasonText(reason);
      state.lastError = `Kicked: ${text}`;
      addLog(`[${server.name}] Atıldı: ${text}`, "warning");
    });

    bot.on("error", (error: Error) => {
      state.lastError = error.message || String(error);
      state.status = "error";
      addLog(`[${server.name}] Hata: ${state.lastError}`, "error");
    });

    bot.once("end", (reason: unknown) => {
      if (state.bot !== bot) return;
      state.bot = null;
      if (state.timeout) clearTimeout(state.timeout);
      if (state.transferRetryTimer) clearTimeout(state.transferRetryTimer);
      state.transferRetryTimer = undefined;
      if (state.transferBot === bot) state.transferBot = undefined;
      state.connectedAt = null;
      state.status = state.stopped ? "stopped" : "disconnected";
      const text = minecraftReasonText(reason);
      addLog(`[${server.name}] Bağlantı kesildi${text ? `: ${text}` : "."}`, "warning");
      if (!state.stopped && server.autoReconnect) scheduleReconnect(server, state);
    });

    state.timeout = setTimeout(() => {
      if (state.bot !== bot || state.status === "connected") return;
      addLog(`[${server.name}] Bağlantı zaman aşımına uğradı.`, "error");
      try { bot.end(); } catch { scheduleReconnect(server, state); }
    }, 150000);
  } catch (error: any) {
    state.lastError = error?.message ?? String(error);
    state.status = "error";
    addLog(`[${server.name}] Oluşturma hatası: ${state.lastError}`, "error");
    scheduleReconnect(server, state);
  }
}

function scheduleReconnect(server: ServerRecord, state: RuntimeState) {
  if (state.stopped || state.reconnectTimer || !server.autoReconnect) return;
  state.reconnectAttempts += 1;
  const delay = Math.min(2000 * 2 ** Math.min(state.reconnectAttempts - 1, 5), 60000);
  addLog(`[${server.name}] ${Math.round(delay / 1000)} saniye sonra yeniden denenecek.`, "warning");
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = undefined;
    connect(server, state);
  }, delay);
}

function startBot(server: ServerRecord) {
  const current = runtime.get(server.id);
  if (current && !current.stopped) return current;
  const state: RuntimeState = {
    bot: null,
    status: "connecting",
    connectedAt: null,
    reconnectAttempts: 0,
    lastError: null,
    stopped: false,
    authHandled: false,
    transferAttempts: 0,
  };
  runtime.set(server.id, state);
  connect(server, state);
  return state;
}

function asError(error: unknown) {
  return error instanceof Error ? error.message : "İşlem başarısız.";
}

function minecraftReasonText(reason: unknown): string {
  if (reason === null || reason === undefined) return "";
  if (typeof reason === "string") return reason;
  if (Array.isArray(reason)) return reason.map(minecraftReasonText).filter(Boolean).join("");
  if (typeof reason !== "object") return String(reason);

  const value = reason as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof value.text === "string") parts.push(value.text);
  if (typeof value.value === "string") parts.push(value.value);
  if (typeof value.translate === "string") parts.push(value.translate);
  if (value.extra) parts.push(minecraftReasonText(value.extra));
  if (value.value && typeof value.value === "object") parts.push(minecraftReasonText(value.value));
  const text = parts.join("");
  return text || JSON.stringify(reason);
}

const router: IRouter = Router();

router.get("/servers", (_req, res) => res.json(readServers().map(publicServer)));

router.post("/servers", (req, res) => {
  try {
    const input = CreateServerBody.parse(req.body);
    const servers = readServers();
    const server = normalizeInput(input);
    servers.push(server);
    writeServers(servers);
    addLog(`[${server.name}] Panele eklendi.`, "success");
    return res.status(201).json(publicServer(server));
  } catch (error) {
    return res.status(400).json({ error: asError(error) });
  }
});

router.put("/servers/:id", (req, res) => {
  try {
    const params = UpdateServerParams.parse(req.params);
    const servers = readServers();
    const index = servers.findIndex((server) => server.id === params.id);
    if (index < 0) return res.status(404).json({ error: "Sunucu bulunamadı." });
    const input = UpdateServerBody.parse(req.body);
    const updated = normalizeInput(input, servers[index]);
    const state = runtime.get(updated.id);
    if (state && !state.stopped) stopState(servers[index], state);
    servers[index] = updated;
    writeServers(servers);
    addLog(`[${updated.name}] Ayarları güncellendi.`, "success");
    return res.json(publicServer(updated));
  } catch (error) {
    return res.status(400).json({ error: asError(error) });
  }
});

router.delete("/servers/:id", (req, res) => {
  const servers = readServers();
  const server = servers.find((item) => item.id === req.params.id);
  if (!server) return res.status(404).json({ error: "Sunucu bulunamadı." });
  const state = runtime.get(server.id);
  if (state) {
    stopState(server, state);
    runtime.delete(server.id);
  }
  writeServers(servers.filter((item) => item.id !== server.id));
  addLog(`[${server.name}] Panelden silindi.`, "warning");
  return res.status(204).end();
});

router.post("/servers/:id/start", (req, res) => {
  const server = getServer(req.params.id);
  if (!server) return res.status(404).json({ error: "Sunucu bulunamadı." });
  startBot(server);
  return res.json(publicServer(server));
});

router.post("/servers/:id/stop", (req, res) => {
  const server = getServer(req.params.id);
  if (!server) return res.status(404).json({ error: "Sunucu bulunamadı." });
  const state = runtime.get(server.id);
  if (state) {
    stopState(server, state);
    runtime.delete(server.id);
  }
  return res.json(publicServer(server));
});

router.post("/servers/:id/command", (req, res) => {
  try {
    const input = SendServerCommandBody.parse(req.body);
    const server = getServer(req.params.id);
    if (!server) return res.status(404).json({ error: "Sunucu bulunamadı." });
    const state = runtime.get(server.id);
    if (!state || state.stopped || state.status !== "connected" || !state.bot) {
      return res.status(409).json({ error: "Komut göndermek için botun bu sunucuya bağlı olması gerekiyor." });
    }
    const command = input.command.trim().replace(/[\r\n]+/g, " ");
    if (!command.startsWith("/")) return res.status(400).json({ error: "Komut / ile başlamalı. Örnek: /list" });
    const transferMatch = command.match(/^\/server\s+([^\s]+)/i);
    if (transferMatch) {
      if (state.transferClearTimer) clearTimeout(state.transferClearTimer);
      if (state.transferRetryTimer) clearTimeout(state.transferRetryTimer);
      state.transferTarget = transferMatch[1];
      state.transferAttempts = 0;
      state.transferBot = state.bot;
      state.transferRetryTimer = undefined;
      state.transferClearTimer = setTimeout(() => {
        if (state.transferTarget === transferMatch[1]) clearTransfer(state);
      }, 20000);
      addLog(`[${server.name}] Paper sunucu aktarımı başlatıldı: /server ${transferMatch[1]}`, "info");
    }
    state.bot.chat(command);
    addLog(`[${server.name}] Panel komutu gönderildi: ${command.split(/\s+/)[0]}`, "info");
    return res.json({ success: true, message: "Komut gönderildi.", command });
  } catch (error) {
    return res.status(409).json({ error: asError(error) });
  }
});

router.get("/overview", (_req, res) => {
  const servers = readServers().map(publicServer);
  return res.json({
    total: servers.length,
    connected: servers.filter((server) => server.status === "connected").length,
    connecting: servers.filter((server) => server.status === "connecting").length,
    stopped: servers.filter((server) => server.status === "stopped").length,
    disconnected: servers.filter((server) => server.status === "disconnected" || server.status === "error").length,
  });
});

router.get("/logs", (_req, res) => res.json([...logs].reverse()));

process.once("SIGTERM", () => {
  for (const [id, state] of runtime) {
    const server = getServer(id);
    if (server) stopState(server, state);
  }
});

addLog("[Panel] Velocity Bot Paneli hazır.", "success");
addLog("[Modules] Yalnızca register/login otomatik auth aktif.", "info");

export default router;