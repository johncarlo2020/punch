import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const wasmSource = resolve(projectRoot, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const wasmTarget = resolve(projectRoot, "public", "mediapipe");

if (!existsSync(wasmSource)) {
  throw new Error(`MediaPipe wasm directory not found: ${wasmSource}`);
}

mkdirSync(wasmTarget, { recursive: true });
cpSync(wasmSource, wasmTarget, { recursive: true, force: true });

console.log(`Synced MediaPipe wasm assets to ${wasmTarget}`);