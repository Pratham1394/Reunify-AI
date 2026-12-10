import { Jimp } from 'jimp';
import fs from 'node:fs';

export interface ImageFingerprint {
  dhash: string; // 64-bit binary string
  rgbHist: number[]; // 12-bin normalized RGB histogram (4 bins per channel)
  aspectRatio: number;
  method: 'perceptual_hash_rgb_fallback' | 'gemini_vision';
  visionLabels?: string[];
}

/**
 * Compute a deterministic perceptual difference hash (dHash) + RGB color histogram
 * using pure-JS Jimp. Serves as a fast, zero-cost local fallback when no external
 * Vision API key is configured.
 */
export async function computeImageFingerprint(filePath: string): Promise<ImageFingerprint | null> {
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }

  const image = await Jimp.read(filePath);
  const aspectRatio = Number((image.width / Math.max(1, image.height)).toFixed(3));

  // Downscale once before cloning so large photos don't duplicate full-res buffers
  image.resize({ w: 64, h: 64 });

  // 1. Compute 12-bin RGB histogram on a 32x32 thumbnail for speed
  const colorSample = image.clone().resize({ w: 32, h: 32 });
  const hist = new Array<number>(12).fill(0);
  const totalPixels = 32 * 32;
  const data = colorSample.bitmap.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    hist[Math.min(3, Math.floor(r / 64))] += 1;
    hist[4 + Math.min(3, Math.floor(g / 64))] += 1;
    hist[8 + Math.min(3, Math.floor(b / 64))] += 1;
  }
  const rgbHist = hist.map((count) => Number((count / totalPixels).toFixed(4)));

  // 2. Compute 9x8 grayscale dHash (64 bits)
  const gray = image.clone().resize({ w: 9, h: 8 }).greyscale();
  const gData = gray.bitmap.data;
  let dhash = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const leftIdx = (y * 9 + x) * 4;
      const rightIdx = (y * 9 + x + 1) * 4;
      dhash += gData[leftIdx] > gData[rightIdx] ? '1' : '0';
    }
  }

  // Optional secure backend Vision API enrichment if GEMINI_API_KEY is configured
  const visionLabels = await tryBackendVisionLabels(filePath);

  return {
    dhash,
    rgbHist,
    aspectRatio,
    method: visionLabels ? 'gemini_vision' : 'perceptual_hash_rgb_fallback',
    ...(visionLabels ? { visionLabels } : {}),
  };
}

/**
 * Optional backend-only Vision API call. Never exposes API keys to the client.
 * Returns null if GEMINI_API_KEY is not configured or if the request fails.
 */
async function tryBackendVisionLabels(filePath: string): Promise<string[] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  try {
    const bytes = fs.readFileSync(filePath);
    const base64 = bytes.toString('base64');
    const ext = filePath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'List 5 concise comma-separated visual keywords (object type, color, material, brand if visible) for this lost-and-found item.',
                },
                { inline_data: { mime_type: ext, data: base64 } },
              ],
            },
          ],
        }),
      }
    );

    if (!response.ok) return null;
    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const labels = raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 6);
    return labels.length > 0 ? labels : null;
  } catch {
    return null;
  }
}

/**
 * Compare two ImageFingerprints and return a 0..1 similarity score + method label.
 */
export function compareImageFingerprints(
  a: ImageFingerprint | null,
  b: ImageFingerprint | null
): { score: number; method: string; detail: string } {
  if (!a || !b) {
    return {
      score: 0.4,
      method: 'no_image_neutral',
      detail: 'One or both reports lack an image; neutral baseline applied.',
    };
  }

  // Hamming distance on 64-bit dHash
  let hamming = 0;
  const len = Math.min(a.dhash.length, b.dhash.length);
  for (let i = 0; i < len; i++) {
    if (a.dhash[i] !== b.dhash[i]) hamming++;
  }
  const hashSim = len > 0 ? 1 - hamming / len : 0.5;

  // Cosine similarity on 12-bin RGB histogram
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < Math.min(a.rgbHist.length, b.rgbHist.length); i++) {
    dot += a.rgbHist[i] * b.rgbHist[i];
    magA += a.rgbHist[i] * a.rgbHist[i];
    magB += b.rgbHist[i] * b.rgbHist[i];
  }
  const colorSim = magA > 0 && magB > 0 ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0.5;

  // Aspect ratio similarity
  const aspectSim = 1 - Math.min(1, Math.abs(a.aspectRatio - b.aspectRatio) / 1.5);

  const combined = Math.max(0, Math.min(1, 0.45 * hashSim + 0.45 * colorSim + 0.1 * aspectSim));
  const method =
    a.method === 'gemini_vision' && b.method === 'gemini_vision'
      ? 'gemini_vision'
      : 'perceptual_hash_rgb_fallback';

  return {
    score: Number(combined.toFixed(4)),
    method,
    detail: `Visual match ${Math.round(combined * 100)}% (${Math.round(colorSim * 100)}% color, ${Math.round(hashSim * 100)}% structure via ${method === 'gemini_vision' ? 'Gemini Vision' : 'Perceptual Hash + RGB Fallback'}).`,
  };
}
