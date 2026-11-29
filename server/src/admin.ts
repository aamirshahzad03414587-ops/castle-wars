import { cert, initializeApp } from "firebase-admin/app";

const usingEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST);

if (usingEmulator) {
  const projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || "demo-castle-wars";
  initializeApp({ projectId });
  console.log(`Castle Wars API using Firebase emulators for ${projectId}`);
} else {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    console.error("Set FIREBASE_SERVICE_ACCOUNT to the service-account JSON, or point the process at the local emulators.");
    process.exit(1);
  }
  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    console.error("FIREBASE_SERVICE_ACCOUNT is not valid JSON.");
    process.exit(1);
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    console.error("FIREBASE_SERVICE_ACCOUNT must include project_id, client_email, and private_key.");
    process.exit(1);
  }
  initializeApp({ credential: cert(parsed), projectId: parsed.project_id });
  console.log(`Castle Wars API writing ${parsed.project_id}`);
}
