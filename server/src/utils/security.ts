import crypto from 'node:crypto';

/**
 * Normalize text for comparison and hashing (lowercase, strip punctuation, collapse whitespace).
 */
export function normalizeSecretText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Hash a secret answer with SHA-256 so raw answers are never stored in plaintext.
 */
export function hashSecretAnswer(answer: string): string {
  const normalized = normalizeSecretText(answer);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Tokenize a secret answer into meaningful keywords for fuzzy similarity checks
 * when an exact hash match fails (used to route uncertain claims to human review).
 */
export function extractSecretTokens(answer: string): string[] {
  const stopWords = new Set(['the', 'a', 'an', 'is', 'on', 'in', 'with', 'and', 'or', 'of', 'to', 'my', 'has']);
  return normalizeSecretText(answer)
    .split(' ')
    .filter((token) => token.length >= 2 && !stopWords.has(token));
}

/**
 * Convert an exact location name into an approximate public zone (strips room/street numbers).
 */
export function toApproximateLocation(locationName: string): string {
  const zone = locationName.split('-')[0].trim();
  return zone ? `${zone} (Approx. Area)` : 'Campus Area (Approx.)';
}

/**
 * Strip private verification fields and approximate coordinates before sending item data to clients.
 */
export function sanitizeItemForClient<T extends Record<string, unknown>>(
  item: T,
  options: { includeVerificationQuestion?: boolean } = {}
): Omit<
  T,
  'private_attributes_answer_hash' | 'private_attributes_tokens' | 'private_attributes_question'
> & {
  private_attributes_question: string | null;
  has_private_verification: boolean;
  approximate_location: string;
} {
  const {
    private_attributes_answer_hash: hash,
    private_attributes_tokens: _tokens,
    private_attributes_question: question,
    latitude,
    longitude,
    location_name,
    ...publicFields
  } = item;

  const approxLat = typeof latitude === 'number' ? Number(latitude.toFixed(2)) : latitude;
  const approxLng = typeof longitude === 'number' ? Number(longitude.toFixed(2)) : longitude;
  const approxLoc =
    typeof location_name === 'string' ? toApproximateLocation(location_name) : 'Campus Area (Approx.)';

  return {
    ...(publicFields as unknown as Omit<
      T,
      'private_attributes_answer_hash' | 'private_attributes_tokens' | 'private_attributes_question'
    >),
    location_name: approxLoc,
    approximate_location: approxLoc,
    latitude: approxLat,
    longitude: approxLng,
    private_attributes_question: options.includeVerificationQuestion ? ((question as string | null) ?? null) : null,
    has_private_verification: Boolean(hash),
  };
}
