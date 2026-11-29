import { Capacitor } from "@capacitor/core";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache } from "firebase/firestore";

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "demo-api-key",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "demo-castle-wars.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "demo-castle-wars",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "1:0:web:demo",
});

export const auth = getAuth(app);
const useEmulators = import.meta.env.VITE_USE_EMULATORS === "true";
export const db = useEmulators
  ? getFirestore(app)
  : initializeFirestore(app, { localCache: persistentLocalCache() });

function emulatorHost(): string {
  if (Capacitor.getPlatform() === "android") return "10.0.2.2";
  if (typeof location === "undefined") return "127.0.0.1";
  return location.hostname || "127.0.0.1";
}

const marker = globalThis as typeof globalThis & { __cwEmu?: boolean };
if (useEmulators && !marker.__cwEmu) {
  const host = emulatorHost();
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8086);
  marker.__cwEmu = true;
}

export function apiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
  if (!useEmulators) return configured;
  const port = new URL(configured).port || "8787";
  return `http://${emulatorHost()}:${port}`;
}

const wakeListeners = new Set<(waking: boolean) => void>();

export function onRealmWake(listener: (waking: boolean) => void): () => void {
  wakeListeners.add(listener);
  return () => wakeListeners.delete(listener);
}

function setWaking(waking: boolean): void {
  for (const listener of wakeListeners) listener(waking);
}

interface GameFailure extends Error {
  status?: number;
}

function failure(message: string, status?: number): GameFailure {
  const error = new Error(message) as GameFailure;
  error.status = status;
  return error;
}

function retriable(error: GameFailure): boolean {
  if (error.status == null) return true;
  return error.status === 502 || error.status === 503 || error.status === 504;
}

async function postGame<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw failure("Sign in required.", 401);
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api/game`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...payload }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw failure("Waking the realm…");
  }
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw failure(body.error || "The order failed.", response.status);
  return body as T;
}

/** The free Render host sleeps. A cold start answers with a gateway error, so we wait and try again. */
export async function callGame<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const waits = [0, 4_000, 8_000, 12_000, 16_000];
  let last: GameFailure = failure("Waking the realm…");
  for (let attempt = 0; attempt < waits.length; attempt += 1) {
    if (waits[attempt] > 0) {
      setWaking(true);
      await new Promise((resolve) => window.setTimeout(resolve, waits[attempt]));
    }
    try {
      const result = await postGame<T>(action, payload);
      setWaking(false);
      return result;
    } catch (error) {
      last = error instanceof Error ? (error as GameFailure) : failure("The order failed.");
      if (!retriable(last) || attempt === waits.length - 1) {
        setWaking(false);
        throw last;
      }
    }
  }
  setWaking(false);
  throw last;
}

export function explain(error: unknown): string {
  const message = error instanceof Error ? error.message : "The order failed.";
  if (/waking the realm|unavailable|network|fetch|deadline|failed to fetch|abort/i.test(message)) {
    return "Waking the realm… The host is still coming back. Try again.";
  }
  return message.replace(/^FirebaseError:\s*/i, "");
}
