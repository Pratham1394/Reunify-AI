import { describe, expect, it } from 'vitest';
import { compareImageFingerprints, type ImageFingerprint } from '../services/imageFingerprint.js';
import {
  computeDescriptionSimilarity,
  computeLocationProximity,
  computeTimeProximity,
  evaluateMatch,
  type MatchableItem,
} from '../services/matchingEngine.js';

describe('Matching Engine', () => {
  it('scores semantically similar descriptions with synonyms higher than unrelated items', () => {
    const lost = {
      title: 'White AirPods Case',
      category: 'Electronics',
      description: 'White wireless earbuds charging case in silicone sleeve',
    };
    const foundMatch = {
      title: 'Found White Earphones Case',
      category: 'Electronics',
      description: 'White wireless headphones charging case picked up near cafe',
    };
    const foundUnrelated = {
      title: 'Red Umbrella',
      category: 'Other',
      description: 'Foldable red rain umbrella with wooden handle',
    };

    const high = computeDescriptionSimilarity(lost, foundMatch);
    const low = computeDescriptionSimilarity(lost, foundUnrelated);

    expect(high.score).toBeGreaterThan(low.score);
    expect(high.score).toBeGreaterThan(0.6);
  });

  it('penalizes impossible timelines where found precedes lost by >2 hours', () => {
    const lostAt = '2026-12-10T10:00:00.000Z';
    const foundAfter = '2026-12-10T11:30:00.000Z';
    const foundBefore = '2026-12-10T05:00:00.000Z';

    const valid = computeTimeProximity(lostAt, foundAfter);
    const invalid = computeTimeProximity(lostAt, foundBefore);

    expect(valid.score).toBeGreaterThan(0.9);
    expect(invalid.score).toBeLessThan(0.2);
    expect(invalid.detail).toContain('Timeline warning');
  });

  it('scores nearby locations higher than distant locations', () => {
    const near = computeLocationProximity(
      { latitude: 28.545, longitude: 77.1926, location_name: 'Main Library' },
      { latitude: 28.5452, longitude: 77.1927, location_name: 'Main Library' }
    );
    const far = computeLocationProximity(
      { latitude: 28.545, longitude: 77.1926, location_name: 'Main Library' },
      { latitude: 28.61, longitude: 77.25, location_name: 'Downtown' }
    );

    expect(near.score).toBe(1);
    expect(far.score).toBeLessThan(0.5);
  });

  it('produces an explainable weighted score breakdown', () => {
    const lostItem: MatchableItem = {
      id: 'l1',
      type: 'lost',
      title: 'Brown Leather Wallet',
      category: 'Wallets & Bags',
      description: 'Dark brown leather wallet with metro card',
      extracted_tags: '[]',
      image_fingerprint: null,
      location_name: 'Main Library',
      latitude: 28.545,
      longitude: 77.1926,
      occurred_at: '2026-12-10T08:00:00.000Z',
    };
    const foundItem: MatchableItem = {
      id: 'f1',
      type: 'found',
      title: 'Found Brown Leather Wallet',
      category: 'Wallets & Bags',
      description: 'Brown leather wallet with metro card found on 2nd floor',
      extracted_tags: '[]',
      image_fingerprint: null,
      location_name: 'Main Library',
      latitude: 28.545,
      longitude: 77.1926,
      occurred_at: '2026-12-10T09:00:00.000Z',
    };

    const result = evaluateMatch(lostItem, foundItem);
    expect(result.totalScore).toBeGreaterThan(70);
    expect(result.explanation).toHaveLength(4);
    expect(result.explanation.map((e) => e.weight).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('compares image fingerprints accurately and handles missing images', () => {
    const fpA: ImageFingerprint = {
      dhash: '10101010'.repeat(8),
      rgbHist: [0.5, 0.3, 0.2, 0, 0.4, 0.4, 0.2, 0, 0.1, 0.2, 0.7, 0],
      aspectRatio: 1.33,
      method: 'perceptual_hash_rgb_fallback',
    };
    const fpDiff: ImageFingerprint = {
      dhash: '01010101'.repeat(8),
      rgbHist: [0, 0, 0.1, 0.9, 0, 0.1, 0.2, 0.7, 0.8, 0.2, 0, 0],
      aspectRatio: 0.75,
      method: 'perceptual_hash_rgb_fallback',
    };

    const identical = compareImageFingerprints(fpA, fpA);
    const different = compareImageFingerprints(fpA, fpDiff);
    const missing = compareImageFingerprints(fpA, null);

    expect(identical.score).toBe(1);
    expect(different.score).toBeLessThan(0.4);
    expect(missing.method).toBe('no_image_neutral');
    expect(missing.score).toBe(0.4);
  });
});
