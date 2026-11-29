import { copyFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "release", "castle-wars.apk");
const dest = path.join(root, "client", "dist", "castle-wars.apk");

try {
  await access(source);
} catch {
  console.log("No release/castle-wars.apk yet. Hosting will not serve /castle-wars.apk until you copy a built APK there and run npm run build again.");
  process.exit(0);
}

await copyFile(source, dest);
console.log("Staged release/castle-wars.apk to client/dist/castle-wars.apk");
