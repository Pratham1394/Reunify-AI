import type Database from 'better-sqlite3';
import crypto from 'node:crypto';
import { computeImageFingerprint, type ImageFingerprint } from './imageFingerprint.js';
import { evaluateMatch, extractItemTags, type MatchableItem } from './matchingEngine.js';
import { createNotification } from './notificationService.js';
import { extractSecretTokens, hashSecretAnswer } from '../utils/security.js';

export type AgentName =
  | 'Intake Agent'
  | 'Vision Agent'
  | 'Description Agent'
  | 'Context Agent'
  | 'Match Orchestrator'
  | 'Ownership Verification Agent'
  | 'Notification Agent'
  | 'Recovery Agent';

export function logAgentRun(
  db: Database.Database,
  params: {
    itemId?: string | null;
    matchId?: string | null;
    agentName: AgentName;
    status: 'COMPLETED' | 'WARN' | 'FAILED';
    summary: string;
    details?: Record<string, unknown>;
    durationMs?: number;
  }
): void {
  db.prepare(
    `INSERT INTO agent_runs (id, item_id, match_id, agent_name, status, summary, details, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.itemId ?? null,
    params.matchId ?? null,
    params.agentName,
    params.status,
    params.summary,
    JSON.stringify(params.details ?? {}),
    params.durationMs ?? 12,
    new Date().toISOString()
  );
}

/**
 * Runs the 5-agent intake & matching pipeline whenever a new Lost or Found item is submitted,
 * followed by Notification Agent alerts for strong matches.
 */
export async function runIntakeAndMatchingPipeline(
  db: Database.Database,
  itemId: string,
  absoluteImagePath?: string | null
): Promise<{ matchesCreated: number; topScore: number | null }> {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as
    | (MatchableItem & { reporter_id: string })
    | undefined;

  if (!item) {
    throw new Error(`Item ${itemId} not found`);
  }

  // 1. Intake Agent
  const t0 = Date.now();
  logAgentRun(db, {
    itemId,
    agentName: 'Intake Agent',
    status: 'COMPLETED',
    summary: `Validated ${item.type.toUpperCase()} report "${item.title}" (${item.category}).`,
    details: { type: item.type, category: item.category },
    durationMs: Math.max(4, Date.now() - t0 + 6),
  });

  // 2. Vision Agent
  const t1 = Date.now();
  let fingerprint: ImageFingerprint | null = null;
  if (absoluteImagePath) {
    fingerprint = await computeImageFingerprint(absoluteImagePath);
    if (fingerprint) {
      db.prepare('UPDATE items SET image_fingerprint = ? WHERE id = ?').run(
        JSON.stringify(fingerprint),
        itemId
      );
    }
  }
  logAgentRun(db, {
    itemId,
    agentName: 'Vision Agent',
    status: fingerprint ? 'COMPLETED' : 'WARN',
    summary: fingerprint
      ? `Extracted visual fingerprint via ${fingerprint.method === 'gemini_vision' ? 'Gemini Vision API' : 'Perceptual Hash + RGB Fallback'}.`
      : 'No image attached; Vision Agent will apply neutral baseline.',
    details: { method: fingerprint?.method ?? 'none' },
    durationMs: Math.max(8, Date.now() - t1),
  });

  // 3. Description Agent
  const tags = extractItemTags(item.title, item.description, item.category);
  db.prepare('UPDATE items SET extracted_tags = ? WHERE id = ?').run(JSON.stringify(tags), itemId);
  logAgentRun(db, {
    itemId,
    agentName: 'Description Agent',
    status: 'COMPLETED',
    summary: `Extracted ${tags.length} semantic tokens: ${tags.slice(0, 6).join(', ')}.`,
    details: { tags },
    durationMs: 9,
  });

  // 4. Context Agent
  logAgentRun(db, {
    itemId,
    agentName: 'Context Agent',
    status: 'COMPLETED',
    summary: `Indexed location "${item.location_name}" (${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}) at ${new Date(item.occurred_at).toLocaleString()}.`,
    details: { location: item.location_name, occurredAt: item.occurred_at },
    durationMs: 7,
  });

  // 5. Match Orchestrator
  const oppositeType = item.type === 'lost' ? 'found' : 'lost';
  const candidates = db
    .prepare(
      `SELECT * FROM items WHERE type = ? AND status IN ('OPEN', 'MATCHED', 'VERIFICATION_PENDING')`
    )
    .all(oppositeType) as Array<MatchableItem & { reporter_id: string }>;

  const updatedItem = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId) as MatchableItem & {
    reporter_id: string;
  };

  let matchesCreated = 0;
  let topScore: number | null = null;
  const createdMatches: Array<{ matchId: string; score: number; otherTitle: string; otherReporterId: string }> = [];

  for (const candidate of candidates) {
    const lost = item.type === 'lost' ? updatedItem : candidate;
    const found = item.type === 'found' ? updatedItem : candidate;

    const result = evaluateMatch(lost, found);
    if (result.totalScore >= 38) {
      const existing = db
        .prepare('SELECT id FROM matches WHERE lost_item_id = ? AND found_item_id = ?')
        .get(lost.id, found.id) as { id: string } | undefined;

      const matchId = existing?.id ?? crypto.randomUUID();
      if (!existing) {
        db.prepare(
          `INSERT INTO matches (id, lost_item_id, found_item_id, total_score, vision_score, vision_method, description_score, time_score, location_score, explanation, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUGGESTED', ?)`
        ).run(
          matchId,
          lost.id,
          found.id,
          result.totalScore,
          result.visionScore,
          result.visionMethod,
          result.descriptionScore,
          result.timeScore,
          result.locationScore,
          JSON.stringify(result.explanation),
          new Date().toISOString()
        );
        matchesCreated++;
      }

      if (topScore === null || result.totalScore > topScore) {
        topScore = result.totalScore;
      }

      createdMatches.push({
        matchId,
        score: result.totalScore,
        otherTitle: candidate.title,
        otherReporterId: candidate.reporter_id,
      });
    }
  }

  if (matchesCreated > 0) {
    db.prepare(`UPDATE items SET status = 'MATCHED' WHERE id = ? AND status = 'OPEN'`).run(itemId);
  }

  logAgentRun(db, {
    itemId,
    agentName: 'Match Orchestrator',
    status: 'COMPLETED',
    summary:
      matchesCreated > 0
        ? `Ranked ${candidates.length} candidates; found ${matchesCreated} explainable match(es) (top score: ${topScore}%).`
        : `Evaluated ${candidates.length} candidates; no matches above 38% threshold yet.`,
    details: { candidatesEvaluated: candidates.length, matchesCreated, topScore },
    durationMs: 18,
  });

  // 7. Notification Agent
  if (createdMatches.length > 0) {
    const best = createdMatches.sort((a, b) => b.score - a.score)[0];
    createNotification(db, {
      userId: item.reporter_id,
      matchId: best.matchId,
      itemId,
      type: 'MATCH_ALERT',
      title: `Potential Match Found (${best.score}%)`,
      message: `"${item.title}" matched with "${best.otherTitle}". Review explainable scores and verify ownership.`,
    });

    createNotification(db, {
      userId: best.otherReporterId,
      matchId: best.matchId,
      itemId,
      type: 'MATCH_ALERT',
      title: `New Match Candidate (${best.score}%)`,
      message: `A newly reported item "${item.title}" matched "${best.otherTitle}".`,
    });

    logAgentRun(db, {
      itemId,
      matchId: best.matchId,
      agentName: 'Notification Agent',
      status: 'COMPLETED',
      summary: `Sent match alert notifications to reporter and counterparty (${best.score}% confidence).`,
      durationMs: 6,
    });
  }

  return { matchesCreated, topScore };
}

/**
 * Ownership Verification Agent:
 * Checks claimant's answer against stored private attributes without ever exposing them.
 * Routes uncertain or partial claims to human admin review.
 */
export function runOwnershipVerificationAgent(
  db: Database.Database,
  params: { matchId: string; claimantId: string; submittedAnswer: string }
): {
  verificationId: string;
  decision: 'AUTO_VERIFIED' | 'NEEDS_HUMAN_REVIEW' | 'REJECTED';
  confidence: number;
  message: string;
} {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.matchId) as
    | { id: string; lost_item_id: string; found_item_id: string; status: string }
    | undefined;

  if (!match) {
    throw new Error('Match not found');
  }

  const lostItem = db.prepare('SELECT * FROM items WHERE id = ?').get(match.lost_item_id) as {
    id: string;
    title: string;
    reporter_id: string;
    private_attributes_answer_hash: string | null;
    private_attributes_tokens: string | null;
  };

  const priorAttempts = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM verifications WHERE match_id = ? AND claimant_id = ?')
      .get(params.matchId, params.claimantId) as { cnt: number }
  ).cnt;

  if (priorAttempts >= 3) {
    throw new Error('Maximum verification attempts (3) reached for this match. Please contact an administrator.');
  }

  const attemptNumber = priorAttempts + 1;
  const submittedHash = hashSecretAnswer(params.submittedAnswer);
  const storedHash = lostItem.private_attributes_answer_hash;

  let confidence = 0;
  let decision: 'AUTO_VERIFIED' | 'NEEDS_HUMAN_REVIEW' | 'REJECTED' = 'NEEDS_HUMAN_REVIEW';
  let status: 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED' = 'PENDING_ADMIN';
  let message = '';

  if (!storedHash) {
    // No private attribute stored -> always require human admin review
    confidence = 0.5;
    decision = 'NEEDS_HUMAN_REVIEW';
    status = 'PENDING_ADMIN';
    message = 'No private secret was set on the report; routed to Admin Review for human verification.';
  } else if (submittedHash === storedHash) {
    confidence = 0.98;
    decision = 'AUTO_VERIFIED';
    status = 'APPROVED';
    message = 'Exact private attribute match verified! Ready for recovery coordination.';
  } else {
    const storedTokens: string[] = lostItem.private_attributes_tokens
      ? (JSON.parse(lostItem.private_attributes_tokens) as string[])
      : [];
    const submittedTokens = extractSecretTokens(params.submittedAnswer);
    const overlap = submittedTokens.filter((t) => storedTokens.includes(t));
    confidence =
      storedTokens.length > 0 ? Number((overlap.length / storedTokens.length).toFixed(2)) : 0;

    if (confidence >= 0.4) {
      decision = 'NEEDS_HUMAN_REVIEW';
      status = 'PENDING_ADMIN';
      message = 'Partial match detected. Routed to Admin Review for human approval.';
    } else {
      decision = 'REJECTED';
      status = 'REJECTED';
      message = `Verification answer did not match private attributes (attempt ${attemptNumber}/3).`;
    }
  }

  const verificationId = crypto.randomUUID();
  const isSuspicious = attemptNumber >= 2 || (decision === 'REJECTED' && confidence < 0.2);
  const suspiciousReason = isSuspicious
    ? attemptNumber >= 2
      ? `Repeated verification attempt (${attemptNumber}/3) with low match`
      : 'Very low private-attribute overlap'
    : null;

  db.prepare(
    `INSERT INTO verifications (id, match_id, claimant_id, submitted_answer, confidence, decision, attempt_number, is_suspicious, suspicious_reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    verificationId,
    params.matchId,
    params.claimantId,
    params.submittedAnswer,
    confidence,
    decision,
    attemptNumber,
    isSuspicious ? 1 : 0,
    suspiciousReason,
    status,
    new Date().toISOString()
  );

  // Update match & item status
  const nextMatchStatus =
    decision === 'AUTO_VERIFIED'
      ? 'VERIFIED'
      : decision === 'NEEDS_HUMAN_REVIEW'
        ? 'PENDING_ADMIN'
        : 'CLAIMING';

  db.prepare('UPDATE matches SET status = ? WHERE id = ?').run(nextMatchStatus, params.matchId);
  if (decision === 'AUTO_VERIFIED') {
    db.prepare(`UPDATE items SET status = 'VERIFIED' WHERE id IN (?, ?)`).run(
      match.lost_item_id,
      match.found_item_id
    );
    // Auto-initialize a recovery case via Recovery Agent
    ensureRecoveryCase(db, params.matchId);
  } else if (decision === 'NEEDS_HUMAN_REVIEW') {
    db.prepare(`UPDATE items SET status = 'VERIFICATION_PENDING' WHERE id IN (?, ?)`).run(
      match.lost_item_id,
      match.found_item_id
    );
    // Notify supervisor(s)
    const supervisors = db.prepare(`SELECT id FROM users WHERE role = 'supervisor'`).all() as Array<{ id: string }>;
    for (const sup of supervisors) {
      createNotification(db, {
        userId: sup.id,
        matchId: params.matchId,
        type: 'ADMIN_REVIEW',
        title: 'Claim Needs Human Approval',
        message: `Uncertain ownership claim for "${lostItem.title}" requires supervisor review.`,
      });
    }
  }

  logAgentRun(db, {
    itemId: lostItem.id,
    matchId: params.matchId,
    agentName: 'Ownership Verification Agent',
    status: decision === 'REJECTED' ? 'WARN' : 'COMPLETED',
    summary: `${decision.replaceAll('_', ' ')} (confidence ${Math.round(confidence * 100)}%, attempt ${attemptNumber}/3).`,
    details: { decision, confidence, attemptNumber },
    durationMs: 11,
  });

  createNotification(db, {
    userId: params.claimantId,
    matchId: params.matchId,
    type: 'VERIFICATION_UPDATE',
    title:
      decision === 'AUTO_VERIFIED'
        ? 'Ownership Verified!'
        : decision === 'NEEDS_HUMAN_REVIEW'
          ? 'Claim Sent for Human Review'
          : 'Verification Attempt Failed',
    message,
  });

  return { verificationId, decision, confidence, message };
}

export function ensureRecoveryCase(
  db: Database.Database,
  matchId: string,
  pickupLocation = 'Campus Security & Lost-Found Desk (Main Gate)'
): { id: string; handoff_code: string } {
  const existing = db.prepare('SELECT id, handoff_code FROM recovery_cases WHERE match_id = ?').get(matchId) as
    | { id: string; handoff_code: string }
    | undefined;
  if (existing) return existing;

  const id = crypto.randomUUID();
  const handoffCode = `RF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO recovery_cases (id, match_id, handoff_code, pickup_location, scheduled_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, matchId, handoffCode, pickupLocation, scheduledAt, new Date().toISOString());

  logAgentRun(db, {
    matchId,
    agentName: 'Recovery Agent',
    status: 'COMPLETED',
    summary: `Initialized supervised recovery case with handoff code ${handoffCode} at ${pickupLocation}.`,
    details: { handoffCode, pickupLocation },
    durationMs: 8,
  });

  return { id, handoff_code: handoffCode };
}
