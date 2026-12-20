// Build-time helper for the fixed demo audio. This is NOT used at runtime.
// It reads the manifest written by export_mock_audio_manifest.py and fetches
// natural-sounding preview MP3s from Google Translate's public TTS endpoint.
// Demo audio is baked into static/; replace it if you ship commercially.
//
// Usage (from project root):
//   python scripts/export_mock_audio_manifest.py
//   node scripts/generate_demo_audio.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, ".tmp", "mock-audio-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

function splitForTts(text, maxLength = 190) {
  if (text.length <= maxLength) return [text];
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [text];
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    const candidate = `${current}${sentence}`.trim();
    if (candidate.length > maxLength && current) {
      chunks.push(current);
      current = sentence.trim();
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchChunk(text) {
  const url = new URL("https://translate.google.com/translate_tts");
  url.searchParams.set("ie", "UTF-8");
  url.searchParams.set("q", text);
  url.searchParams.set("tl", "en");
  url.searchParams.set("client", "tw-ob");
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (EchoCoach demo asset builder)" },
  });
  if (!response.ok) {
    throw new Error(`TTS request failed ${response.status} for: ${text.slice(0, 50)}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1000 || buffer.subarray(0, 2).toString("hex") !== "fff3") {
    throw new Error(`Unexpected TTS payload for: ${text.slice(0, 50)}`);
  }
  return buffer;
}

for (const item of manifest) {
  const chunks = splitForTts(item.text);
  const buffers = [];
  for (const chunk of chunks) {
    buffers.push(await fetchChunk(chunk));
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const dest = path.join(root, item.file.replace(/^\//, ""));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.concat(buffers));
  console.log(`${item.file} (${buffers.reduce((sum, b) => sum + b.length, 0)} bytes)`);
}
console.log(`Generated ${manifest.length} demo audio files.`);
