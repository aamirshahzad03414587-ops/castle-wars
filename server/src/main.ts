import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { getAuth } from "firebase-admin/auth";
import { GameError, statusFor } from "./errors.js";
import { handleGame, type Caller } from "./game.js";

const PORT = Number(process.env.PORT || 8787);
const HOST = "0.0.0.0";
const BODY_LIMIT = 32_000;

const STATIC_ORIGINS = new Set([
  "https://castle-wars-dtc.web.app",
  "https://castle-wars-dtc.firebaseapp.com",
  "https://localhost",
  "capacitor://localhost",
  "http://localhost",
]);

function allowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  if (STATIC_ORIGINS.has(origin)) return origin;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  const extra = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return extra.includes(origin) ? origin : null;
}

function applyCors(req: IncomingMessage, res: ServerResponse): void {
  const origin = allowedOrigin(req.headers.origin);
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(payload) });
  res.end(payload);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(new GameError("invalid-argument", "That order is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function callerFrom(req: IncomingMessage): Promise<Caller> {
  const header = req.headers.authorization ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) throw new GameError("unauthenticated", "Sign in required.");
  try {
    const token = await getAuth().verifyIdToken(match[1]);
    return { uid: token.uid, signInProvider: token.firebase?.sign_in_provider ?? "" };
  } catch {
    throw new GameError("unauthenticated", "Sign in required.");
  }
}

const server = createServer((req, res) => {
  void (async () => {
    applyCors(req, res);
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/health/")) {
      send(res, 200, { ok: true });
      return;
    }
    if (req.method !== "POST" || url.pathname !== "/api/game") {
      send(res, 404, { error: "Unknown road.", code: "not-found" });
      return;
    }
    try {
      const caller = await callerFrom(req);
      const raw = await readBody(req);
      let data: Record<string, unknown> = {};
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new GameError("invalid-argument", "The order was not an object.");
        }
        data = parsed as Record<string, unknown>;
      }
      const result = await handleGame(caller, data);
      send(res, 200, result ?? { ok: true });
    } catch (error) {
      if (error instanceof SyntaxError) {
        send(res, 400, { error: "The order was not valid JSON.", code: "invalid-argument" });
        return;
      }
      if (error instanceof GameError) {
        send(res, statusFor(error.code), { error: error.message, code: error.code });
        return;
      }
      console.error(error);
      send(res, 500, { error: "The castle scribes failed. Try again.", code: "internal" });
    }
  })();
});

server.listen(PORT, HOST, () => {
  console.log(`Castle Wars API listening on ${HOST}:${PORT}`);
});
