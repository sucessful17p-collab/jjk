import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vendor = join(root, 'public', 'vendor');
const holistic = {
  url: 'https://storage.googleapis.com/mediapipe-models/holistic_landmarker/holistic_landmarker/float16/1/holistic_landmarker.task',
  bytes: 13_683_609,
  sha256: 'e2dab61191e2dcd0a15f943d8e3ed1dce13c82dfa597b9dd39f562975a50c3f8',
};

async function digest(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}

async function ensureHolisticModel() {
  const target = join(vendor, 'mediapipe', 'models', 'holistic_landmarker.task');
  try {
    await stat(target);
    if (await digest(target) === holistic.sha256) return;
  } catch { /* Download below. */ }
  const response = await fetch(holistic.url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || !response.body) throw new Error(`Holistic model download failed: HTTP ${response.status}`);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > holistic.bytes) throw new Error('Holistic model response exceeded its pinned size.');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  if (body.length !== holistic.bytes || createHash('sha256').update(body).digest('hex') !== holistic.sha256) {
    throw new Error('Holistic model size or SHA-256 did not match the upstream pin.');
  }
  await mkdir(dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.part`;
  await writeFile(temp, body, { flag: 'wx' });
  await rename(temp, target);
}

async function copyRuntime(source, folder) {
  const from = join(root, 'node_modules', source);
  const target = join(vendor, folder, source.split('/').at(-1));
  await mkdir(dirname(target), { recursive: true });
  await copyFile(from, target);
}

try {
  await ensureHolisticModel();
  await Promise.all([
    copyRuntime('@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js', 'mediapipe/wasm'),
    copyRuntime('@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm', 'mediapipe/wasm'),
    copyRuntime('onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort'),
    copyRuntime('onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort'),
  ]);
  console.log('ASL runtime assets ready (same-origin and version-pinned).');
} catch (error) {
  console.error(`ASL asset preparation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
