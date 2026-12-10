import { compareImageFingerprints, type ImageFingerprint } from './imageFingerprint.js';

export interface MatchableItem {
  id: string;
  type: 'lost' | 'found';
  title: string;
  category: string;
  description: string;
  extracted_tags: string; // JSON string[]
  image_fingerprint: string | null; // JSON ImageFingerprint | null
  location_name: string;
  latitude: number;
  longitude: number;
  occurred_at: string;
}

export interface ExplanationFactor {
  factor: 'Description' | 'Vision' | 'Location' | 'Time';
  score: number; // 0..100
  weight: number; // percentage e.g. 35
  detail: string;
}

export interface MatchResult {
  totalScore: number; // 0..100
  visionScore: number; // 0..100
  visionMethod: string;
  descriptionScore: number; // 0..100
  timeScore: number; // 0..100
  locationScore: number; // 0..100
  explanation: ExplanationFactor[];
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'it', 'my', 'i', 'near', 'around', 'left',
  'found', 'lost', 'item', 'has', 'have', 'this', 'that',
]);

const SYNONYMS: Record<string, string> = {
  earbuds: 'headphones',
  airpods: 'headphones',
  earphones: 'headphones',
  cellphone: 'phone',
  smartphone: 'phone',
  iphone: 'phone',
  mobile: 'phone',
  billfold: 'wallet',
  purse: 'wallet',
  rucksack: 'backpack',
  bagpack: 'backpack',
  knapsack: 'backpack',
  notebook: 'laptop',
  macbook: 'laptop',
  spectacles: 'glasses',
  eyeglasses: 'glasses',
  specs: 'glasses',
  flask: 'bottle',
  thermos: 'bottle',
  hydroflask: 'bottle',
  keys: 'keychain',
  key: 'keychain',
};

export function extractSemanticTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .map((w) => SYNONYMS[w] ?? w);
}

export function extractItemTags(title: string, description: string, category: string): string[] {
  const tokens = extractSemanticTokens(`${title} ${description}`);
  const unique = Array.from(new Set(tokens));
  return [category.toLowerCase(), ...unique].slice(0, 15);
}

export function computeDescriptionSimilarity(
  a: Pick<MatchableItem, 'title' | 'description' | 'category'>,
  b: Pick<MatchableItem, 'title' | 'description' | 'category'>
): { score: number; detail: string } {
  const tokensA = new Set(extractSemanticTokens(`${a.title} ${a.description}`));
  const tokensB = new Set(extractSemanticTokens(`${b.title} ${b.description}`));

  const shared = Array.from(tokensA).filter((t) => tokensB.has(t));
  const unionSize = new Set([...tokensA, ...tokensB]).size;

  const jaccard = unionSize > 0 ? shared.length / unionSize : 0;
  const categoryBonus = a.category === b.category ? 0.3 : 0;
  // Boost when multiple meaningful tokens overlap
  const overlapBoost = Math.min(0.45, shared.length * 0.12);
  const rawScore = Math.min(1, categoryBonus + jaccard * 0.55 + overlapBoost);

  const sharedText = shared.length > 0 ? `Shared terms: ${shared.slice(0, 5).join(', ')}.` : 'No direct keyword overlap.';
  const catText = a.category === b.category ? `Same category (${a.category}).` : `Different categories (${a.category} vs ${b.category}).`;

  return {
    score: Number(rawScore.toFixed(4)),
    detail: `${catText} ${sharedText}`,
  };
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeLocationProximity(
  a: Pick<MatchableItem, 'latitude' | 'longitude' | 'location_name'>,
  b: Pick<MatchableItem, 'latitude' | 'longitude' | 'location_name'>
): { score: number; detail: string } {
  const distKm = haversineDistanceKm(a.latitude, a.longitude, b.latitude, b.longitude);
  const sameName = a.location_name.toLowerCase() === b.location_name.toLowerCase();

  let score: number;
  if (sameName || distKm < 0.05) {
    score = 1.0;
  } else if (distKm <= 0.5) {
    score = 0.85;
  } else if (distKm <= 1.5) {
    score = 0.65;
  } else if (distKm <= 5) {
    score = 0.4;
  } else {
    score = Math.max(0.05, Math.exp(-distKm / 10));
  }

  return {
    score: Number(score.toFixed(4)),
    detail: sameName
      ? `Exact location match (${a.location_name}).`
      : `${distKm.toFixed(2)} km apart (${a.location_name} vs ${b.location_name}).`,
  };
}

export function computeTimeProximity(lostIso: string, foundIso: string): { score: number; detail: string } {
  const lostMs = Date.parse(lostIso);
  const foundMs = Date.parse(foundIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 0.5, detail: 'Insufficient timestamp data.' };
  }

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);

  // Found more than 2 hours BEFORE it was reported lost -> likely timeline mismatch
  if (diffHours < -2) {
    return {
      score: 0.1,
      detail: `Timeline warning: found ${Math.abs(diffHours).toFixed(1)} hrs before reported lost time.`,
    };
  }

  const absHours = Math.abs(diffHours);
  let score: number;
  if (absHours <= 2) score = 0.98;
  else if (absHours <= 12) score = 0.88;
  else if (absHours <= 24) score = 0.75;
  else if (absHours <= 72) score = 0.55;
  else if (absHours <= 168) score = 0.35;
  else score = 0.15;

  const timingLabel =
    diffHours < 0
      ? `Found ${absHours.toFixed(1)} hrs around reported time (minor clock skew).`
      : `Found ${diffHours.toFixed(1)} hrs after item was lost.`;

  return {
    score: Number(score.toFixed(4)),
    detail: timingLabel,
  };
}

export function evaluateMatch(lostItem: MatchableItem, foundItem: MatchableItem): MatchResult {
  const desc = computeDescriptionSimilarity(lostItem, foundItem);
  const loc = computeLocationProximity(lostItem, foundItem);
  const time = computeTimeProximity(lostItem.occurred_at, foundItem.occurred_at);

  const fpA = lostItem.image_fingerprint ? (JSON.parse(lostItem.image_fingerprint) as ImageFingerprint) : null;
  const fpB = foundItem.image_fingerprint ? (JSON.parse(foundItem.image_fingerprint) as ImageFingerprint) : null;
  const vision = compareImageFingerprints(fpA, fpB);

  const weights = {
    description: 0.35,
    vision: 0.25,
    location: 0.2,
    time: 0.2,
  };

  const total =
    desc.score * weights.description +
    vision.score * weights.vision +
    loc.score * weights.location +
    time.score * weights.time;

  const toPct = (v: number) => Math.round(v * 100);

  return {
    totalScore: toPct(total),
    visionScore: toPct(vision.score),
    visionMethod: vision.method,
    descriptionScore: toPct(desc.score),
    timeScore: toPct(time.score),
    locationScore: toPct(loc.score),
    explanation: [
      { factor: 'Description', score: toPct(desc.score), weight: 35, detail: desc.detail },
      { factor: 'Vision', score: toPct(vision.score), weight: 25, detail: vision.detail },
      { factor: 'Location', score: toPct(loc.score), weight: 20, detail: loc.detail },
      { factor: 'Time', score: toPct(time.score), weight: 20, detail: time.detail },
    ],
  };
}
