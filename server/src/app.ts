import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { attachUser, requireSupervisor } from './middleware/auth.js';
import { uploadImage, UPLOADS_DIR } from './middleware/upload.js';
import {
  adminReviewSchema,
  createItemSchema,
  handoverConfirmSchema,
  PRESET_LOCATIONS,
  recoveryScheduleSchema,
  verifyClaimSchema,
} from './utils/validation.js';
import { extractSecretTokens, hashSecretAnswer, sanitizeItemForClient } from './utils/security.js';
import {
  ensureRecoveryCase,
  logAgentRun,
  runIntakeAndMatchingPipeline,
  runOwnershipVerificationAgent,
} from './services/agentOrchestrator.js';
import { createNotification } from './services/notificationService.js';
const require = createRequire(import.meta.url);
const helmet = require('helmet') as (
  options?: Record<string, unknown>
) => import('express').RequestHandler;

export function createApp(db: Database.Database) {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use('/api', attachUser(db));

  // Health check (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      visionMode: process.env.GEMINI_API_KEY ? 'gemini_vision' : 'perceptual_hash_rgb_fallback',
      timestamp: new Date().toISOString(),
    });
  });

  // Demo users list for role switcher
  app.get('/api/users', (_req, res) => {
    const users = db.prepare('SELECT id, name, email, role FROM users ORDER BY role, name').all();
    res.json({ users });
  });

  // Dashboard statistics & overview
  app.get('/api/dashboard', (req, res) => {
    const totalLost = (db.prepare("SELECT COUNT(*) as c FROM items WHERE type = 'lost'").get() as { c: number }).c;
    const totalFound = (db.prepare("SELECT COUNT(*) as c FROM items WHERE type = 'found'").get() as { c: number }).c;
    const activeMatches = (
      db.prepare("SELECT COUNT(*) as c FROM matches WHERE status NOT IN ('REJECTED', 'CLOSED')").get() as { c: number }
    ).c;
    const pendingClaims = (
      db.prepare("SELECT COUNT(*) as c FROM verifications WHERE status = 'PENDING_ADMIN'").get() as { c: number }
    ).c;
    const recoveredCount = (
      db.prepare("SELECT COUNT(*) as c FROM matches WHERE status = 'CLOSED'").get() as { c: number }
    ).c;
    const demoItemsCount = (
      db.prepare('SELECT COUNT(*) as c FROM items WHERE is_demo = 1').get() as { c: number }
    ).c;
    const liveItemsCount = (
      db.prepare('SELECT COUNT(*) as c FROM items WHERE is_demo = 0').get() as { c: number }
    ).c;
    const flaggedItemsCount = (
      db.prepare('SELECT COUNT(*) as c FROM items WHERE is_flagged = 1').get() as { c: number }
    ).c;
    const recoverySuccessRate =
      totalLost > 0 ? Math.min(100, Math.round((recoveredCount / totalLost) * 100)) : 0;

    const recentItemsRaw = db
      .prepare('SELECT * FROM items ORDER BY created_at DESC LIMIT 8')
      .all() as Array<Record<string, unknown>>;
    const recentItems = recentItemsRaw.map((item) => sanitizeItemForClient(item));

    const recentAgentRuns = db
      .prepare('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 16')
      .all();

    const unreadNotifications = req.user
      ? (
          db
            .prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0')
            .get(req.user.id) as { c: number }
        ).c
      : 0;

    res.json({
      stats: {
        totalLost,
        totalFound,
        activeMatches,
        pendingClaims,
        recoveredCount,
        verifiedRecoveries: recoveredCount,
        recoverySuccessRate,
        demoItemsCount,
        liveItemsCount,
        flaggedItemsCount,
        unreadNotifications,
      },
      recentItems,
      recentAgentRuns,
      visionMode: process.env.GEMINI_API_KEY ? 'gemini_vision' : 'perceptual_hash_rgb_fallback',
    });
  });

  // List items (sanitized: never leaks private_attributes_answer_hash or tokens)
  app.get('/api/items', (req, res) => {
    const type = req.query.type as string | undefined;
    const rows =
      type === 'lost' || type === 'found'
        ? (db.prepare('SELECT * FROM items WHERE type = ? ORDER BY created_at DESC').all(type) as Array<
            Record<string, unknown>
          >)
        : (db.prepare('SELECT * FROM items ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

    res.json({ items: rows.map((item) => sanitizeItemForClient(item)) });
  });

  // Flag a report for moderation
  app.post('/api/items/:id/flag', (req, res) => {
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 3
      ? req.body.reason.trim().slice(0, 240)
      : 'Flagged for suspicious or inaccurate details';
    const existing = db.prepare('SELECT id, title FROM items WHERE id = ?').get(req.params.id) as
      | { id: string; title: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    db.prepare('UPDATE items SET is_flagged = 1, flag_reason = ? WHERE id = ?').run(reason, existing.id);
    const supervisors = db.prepare("SELECT id FROM users WHERE role = 'supervisor'").all() as Array<{ id: string }>;
    for (const sup of supervisors) {
      createNotification(db, {
        userId: sup.id,
        itemId: existing.id,
        type: 'ADMIN_REVIEW',
        title: 'Report Flagged for Moderation',
        message: `"${existing.title}" was flagged: ${reason}`,
      });
    }
    res.json({ ok: true, id: existing.id, flagReason: reason });
  });

  // Create Lost or Found item
  app.post('/api/items', uploadImage.single('image'), async (req, res, next) => {
    try {
      const parsed = createItemSchema.safeParse(req.body);
      if (!parsed.success) {
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
        res.status(400).json({
          error: 'Validation failed',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;
      const preset = PRESET_LOCATIONS[data.locationName];
      const latitude = data.latitude ?? preset?.lat ?? 28.545;
      const longitude = data.longitude ?? preset?.lng ?? 77.1926;

      const id = crypto.randomUUID();
      const reporterId = req.user?.id ?? 'user-alex';
      const imagePath = req.file ? `/uploads/${req.file.filename}` : null;
      const absoluteImagePath = req.file ? path.join(UPLOADS_DIR, req.file.filename) : null;

      const hasSecret = Boolean(data.privateQuestion && data.privateAnswer);
      const answerHash = hasSecret && data.privateAnswer ? hashSecretAnswer(data.privateAnswer) : null;
      const answerTokens =
        hasSecret && data.privateAnswer ? JSON.stringify(extractSecretTokens(data.privateAnswer)) : null;

      db.prepare(
        `INSERT INTO items (
          id, type, reporter_id, title, category, description, extracted_tags,
          image_path, image_alt, location_name, latitude, longitude, occurred_at,
          status, private_attributes_question, private_attributes_answer_hash,
          private_attributes_tokens, is_demo, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, 0, ?)`
      ).run(
        id,
        data.type,
        reporterId,
        data.title,
        data.category,
        data.description,
        imagePath,
        data.imageAlt || data.title,
        data.locationName,
        latitude,
        longitude,
        new Date(data.occurredAt).toISOString(),
        data.privateQuestion ?? null,
        answerHash,
        answerTokens,
        new Date().toISOString()
      );

      const pipelineResult = await runIntakeAndMatchingPipeline(db, id, absoluteImagePath);
      const created = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as Record<string, unknown>;

      res.status(201).json({
        item: sanitizeItemForClient(created),
        pipelineResult,
      });
    } catch (err) {
      next(err);
    }
  });

  // List matches with sanitized item pairs, latest verification, and recovery info (batched, no N+1)
  app.get('/api/matches', (_req, res) => {
    const matches = db.prepare('SELECT * FROM matches ORDER BY total_score DESC, created_at DESC').all() as Array<
      Record<string, unknown>
    >;

    const itemsById = new Map<string, Record<string, unknown>>();
    for (const row of db.prepare('SELECT * FROM items').all() as Array<Record<string, unknown>>) {
      itemsById.set(row.id as string, row);
    }

    const latestVerificationByMatch = new Map<string, Record<string, unknown>>();
    for (const v of db
      .prepare(
        'SELECT id, match_id, claimant_id, confidence, decision, attempt_number, status, review_notes, created_at FROM verifications ORDER BY created_at DESC'
      )
      .all() as Array<Record<string, unknown>>) {
      const mId = v.match_id as string;
      if (!latestVerificationByMatch.has(mId)) {
        latestVerificationByMatch.set(mId, v);
      }
    }

    const recoveryByMatch = new Map<string, Record<string, unknown>>();
    for (const rc of db.prepare('SELECT * FROM recovery_cases').all() as Array<Record<string, unknown>>) {
      recoveryByMatch.set(rc.match_id as string, rc);
    }

    const enriched = matches.map((m) => {
      const lostRaw = itemsById.get(m.lost_item_id as string);
      const foundRaw = itemsById.get(m.found_item_id as string);

      return {
        ...m,
        explanation: JSON.parse((m.explanation as string) || '[]'),
        lostItem: lostRaw ? sanitizeItemForClient(lostRaw, { includeVerificationQuestion: true }) : null,
        foundItem: foundRaw ? sanitizeItemForClient(foundRaw) : null,
        latestVerification: latestVerificationByMatch.get(m.id as string) ?? null,
        recoveryCase: recoveryByMatch.get(m.id as string) ?? null,
      };
    });

    res.json({ matches: enriched });
  });

  // Submit ownership verification answer for a match
  app.post('/api/matches/:id/verify', (req, res) => {
    const parsed = verifyClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification answer', details: parsed.error.flatten() });
      return;
    }

    try {
      const result = runOwnershipVerificationAgent(db, {
        matchId: req.params.id,
        claimantId: req.user?.id ?? 'user-alex',
        submittedAnswer: parsed.data.answer,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification error';
      const status = msg.includes('Maximum') ? 429 : msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  });

  // Admin / Supervisor: list pending & recent claims
  app.get('/api/admin/claims', requireSupervisor, (_req, res) => {
    const claims = db
      .prepare(
        `SELECT v.*, m.total_score, m.lost_item_id, m.found_item_id, m.status as match_status,
                u.name as claimant_name, u.email as claimant_email,
                li.title as lost_title, li.private_attributes_question as secret_question,
                fi.title as found_title
         FROM verifications v
         JOIN matches m ON m.id = v.match_id
         JOIN users u ON u.id = v.claimant_id
         JOIN items li ON li.id = m.lost_item_id
         JOIN items fi ON fi.id = m.found_item_id
         ORDER BY CASE WHEN v.status = 'PENDING_ADMIN' THEN 0 ELSE 1 END, v.created_at DESC`
      )
      .all();
    res.json({ claims });
  });

  // Admin / Supervisor: list flagged reports
  app.get('/api/admin/flagged', requireSupervisor, (_req, res) => {
    const flagged = db
      .prepare('SELECT * FROM items WHERE is_flagged = 1 ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    res.json({ items: flagged.map((item) => sanitizeItemForClient(item)) });
  });

  // Admin / Supervisor: clear flag on a report
  app.post('/api/admin/items/:id/clear-flag', requireSupervisor, (req, res) => {
    db.prepare('UPDATE items SET is_flagged = 0, flag_reason = NULL WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Admin / Supervisor: approve or reject claim
  app.post('/api/admin/claims/:verificationId/review', requireSupervisor, (req, res) => {
    const parsed = adminReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review payload' });
      return;
    }

    const verification = db
      .prepare('SELECT * FROM verifications WHERE id = ?')
      .get(req.params.verificationId) as
      | { id: string; match_id: string; claimant_id: string; status: string }
      | undefined;

    if (!verification) {
      res.status(404).json({ error: 'Verification record not found' });
      return;
    }

    const { decision, reviewNotes, pickupLocation } = parsed.data;
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(verification.match_id) as {
      id: string;
      lost_item_id: string;
      found_item_id: string;
    };

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE verifications SET status = ?, reviewed_by = ?, review_notes = ? WHERE id = ?`
      ).run(decision, req.user!.id, reviewNotes ?? null, verification.id);

      if (decision === 'APPROVED') {
        db.prepare(`UPDATE matches SET status = 'VERIFIED' WHERE id = ?`).run(match.id);
        db.prepare(`UPDATE items SET status = 'VERIFIED' WHERE id IN (?, ?)`).run(
          match.lost_item_id,
          match.found_item_id
        );
        ensureRecoveryCase(db, match.id, pickupLocation || 'Campus Security & Lost-Found Desk (Main Gate)');
      } else {
        db.prepare(`UPDATE matches SET status = 'REJECTED' WHERE id = ?`).run(match.id);
      }

      logAgentRun(db, {
        matchId: match.id,
        agentName: 'Ownership Verification Agent',
        status: 'COMPLETED',
        summary: `Supervisor ${req.user!.name} ${decision.toLowerCase()} claim.`,
        details: { reviewedBy: req.user!.id, decision, reviewNotes },
      });

      createNotification(db, {
        userId: verification.claimant_id,
        matchId: match.id,
        type: 'ADMIN_REVIEW',
        title: decision === 'APPROVED' ? 'Claim Approved by Supervisor' : 'Claim Rejected by Supervisor',
        message:
          decision === 'APPROVED'
            ? 'Your ownership claim was approved! Proceed to Recovery to schedule pickup.'
            : `Your claim was rejected. ${reviewNotes ?? ''}`.trim(),
      });
    });

    tx();
    res.json({ ok: true, decision });
  });

  // Schedule or update recovery pickup
  app.post('/api/recovery/:matchId/schedule', (req, res) => {
    const parsed = recoveryScheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule data', details: parsed.error.flatten() });
      return;
    }

    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(req.params.matchId) as
      | { id: string; lost_item_id: string; found_item_id: string; status: string }
      | undefined;

    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    ensureRecoveryCase(db, match.id, parsed.data.pickupLocation);
    db.prepare(
      `UPDATE recovery_cases SET pickup_location = ?, scheduled_at = ?, notes = ? WHERE match_id = ?`
    ).run(
      parsed.data.pickupLocation,
      new Date(parsed.data.scheduledAt).toISOString(),
      parsed.data.notes ?? null,
      match.id
    );

    db.prepare(`UPDATE matches SET status = 'RECOVERY_SCHEDULED' WHERE id = ?`).run(match.id);
    db.prepare(`UPDATE items SET status = 'RECOVERY_SCHEDULED' WHERE id IN (?, ?)`).run(
      match.lost_item_id,
      match.found_item_id
    );

    logAgentRun(db, {
      matchId: match.id,
      agentName: 'Recovery Agent',
      status: 'COMPLETED',
      summary: `Scheduled pickup at ${parsed.data.pickupLocation} for ${new Date(parsed.data.scheduledAt).toLocaleString()}.`,
    });

    const lostReporter = db.prepare('SELECT reporter_id, title FROM items WHERE id = ?').get(match.lost_item_id) as
      | { reporter_id: string; title: string }
      | undefined;
    if (lostReporter) {
      createNotification(db, {
        userId: lostReporter.reporter_id,
        matchId: match.id,
        type: 'RECOVERY_UPDATE',
        title: 'Recovery Pickup Scheduled',
        message: `Pickup for "${lostReporter.title}" scheduled at ${parsed.data.pickupLocation}.`,
      });
    }

    const recovery = db.prepare('SELECT * FROM recovery_cases WHERE match_id = ?').get(match.id);
    res.json({ recoveryCase: recovery });
  });

  // Confirm final handover and close case atomically
  app.post('/api/recovery/:matchId/confirm', (req, res) => {
    const parsed = handoverConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid handover confirmation payload' });
      return;
    }

    if (parsed.data.role === 'staff' && req.user?.role !== 'supervisor') {
      res.status(403).json({ error: 'Forbidden: Supervisor privileges required for staff handover confirmation.' });
      return;
    }

    const recovery = db
      .prepare('SELECT * FROM recovery_cases WHERE match_id = ?')
      .get(req.params.matchId) as
      | {
          id: string;
          match_id: string;
          handoff_code: string;
          handover_confirmed_by_owner: number;
          handover_confirmed_by_staff: number;
        }
      | undefined;

    if (!recovery) {
      res.status(404).json({ error: 'Recovery case not found' });
      return;
    }

    if (parsed.data.handoffCode.toUpperCase() !== recovery.handoff_code.toUpperCase()) {
      res.status(400).json({ error: 'Handoff code does not match.' });
      return;
    }

    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(req.params.matchId) as {
      id: string;
      lost_item_id: string;
      found_item_id: string;
    };

    const tx = db.transaction(() => {
      if (parsed.data.role === 'owner') {
        db.prepare('UPDATE recovery_cases SET handover_confirmed_by_owner = 1 WHERE id = ?').run(recovery.id);
      } else {
        db.prepare('UPDATE recovery_cases SET handover_confirmed_by_staff = 1, supervisor_id = ? WHERE id = ?').run(
          req.user?.id ?? 'user-sam',
          recovery.id
        );
      }

      const updated = db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(recovery.id) as {
        handover_confirmed_by_owner: number;
        handover_confirmed_by_staff: number;
      };

      // Close case when both owner & staff confirm, OR when staff confirms with valid code
      if (updated.handover_confirmed_by_staff === 1 || (updated.handover_confirmed_by_owner === 1 && updated.handover_confirmed_by_staff === 1)) {
        const closedAt = new Date().toISOString();
        db.prepare('UPDATE recovery_cases SET closed_at = ? WHERE id = ?').run(closedAt, recovery.id);
        db.prepare(`UPDATE matches SET status = 'CLOSED' WHERE id = ?`).run(match.id);
        db.prepare(`UPDATE items SET status = 'CLOSED' WHERE id IN (?, ?)`).run(
          match.lost_item_id,
          match.found_item_id
        );

        logAgentRun(db, {
          matchId: match.id,
          agentName: 'Recovery Agent',
          status: 'COMPLETED',
          summary: `Handover confirmed with code ${recovery.handoff_code}. Case closed atomically.`,
        });

        const lostReporter = db.prepare('SELECT reporter_id, title FROM items WHERE id = ?').get(match.lost_item_id) as
          | { reporter_id: string; title: string }
          | undefined;
        if (lostReporter) {
          createNotification(db, {
            userId: lostReporter.reporter_id,
            matchId: match.id,
            type: 'RECOVERY_UPDATE',
            title: 'Item Recovered & Case Closed',
            message: `Handover confirmed for "${lostReporter.title}" (code ${recovery.handoff_code}). Case is now closed.`,
          });
        }
      }
    });

    tx();
    const finalRecovery = db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(recovery.id);
    const finalMatch = db.prepare('SELECT status FROM matches WHERE id = ?').get(match.id) as { status: string };
    res.json({ recoveryCase: finalRecovery, matchStatus: finalMatch.status });
  });

  // Notifications
  app.get('/api/notifications', (req, res) => {
    const userId = req.user?.id ?? 'user-alex';
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(userId);
    res.json({ notifications });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const userId = req.user?.id ?? 'user-alex';
    const info = db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(req.params.id, userId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Notification not found for current user' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', (req, res) => {
    const userId = req.user?.id ?? 'user-alex';
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
    res.json({ ok: true });
  });

  // Agent activity log
  app.get('/api/agents/runs', (_req, res) => {
    const runs = db.prepare('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 40').all();
    res.json({ runs });
  });

  // One-click live demo: creates a matching Lost + Found pair and runs all agents
  app.post('/api/demo/one-click', async (_req, res, next) => {
    try {
      const now = Date.now();
      const lostId = crypto.randomUUID();
      const foundId = crypto.randomUUID();
      const loc = PRESET_LOCATIONS['Science Auditorium'];

      db.prepare(
        `INSERT INTO items (
          id, type, reporter_id, title, category, description, extracted_tags,
          image_path, image_alt, location_name, latitude, longitude, occurred_at,
          status, private_attributes_question, private_attributes_answer_hash,
          private_attributes_tokens, is_demo, created_at
        ) VALUES (?, 'lost', 'user-alex', ?, 'Electronics', ?, '[]', '/uploads/samples/lost-airpods.png', 'Silver MacBook Pro 14-inch', 'Science Auditorium', ?, ?, ?, 'OPEN', ?, ?, ?, 1, ?)`
      ).run(
        lostId,
        'Silver MacBook Pro 14-inch',
        'Silver MacBook Pro 14 laptop in a dark grey felt sleeve, left in Science Auditorium row C.',
        loc.lat,
        loc.lng,
        new Date(now - 3 * 3600 * 1000).toISOString(),
        'What sticker is on the bottom-right corner of the laptop?',
        hashSecretAnswer('github octocat'),
        JSON.stringify(extractSecretTokens('github octocat')),
        new Date(now - 2.5 * 3600 * 1000).toISOString()
      );

      db.prepare(
        `INSERT INTO items (
          id, type, reporter_id, title, category, description, extracted_tags,
          image_path, image_alt, location_name, latitude, longitude, occurred_at,
          status, is_demo, created_at
        ) VALUES (?, 'found', 'user-priya', ?, 'Electronics', ?, '[]', '/uploads/samples/found-airpods.png', 'Found Silver MacBook Laptop', 'Science Auditorium', ?, ?, ?, 'OPEN', 1, ?)`
      ).run(
        foundId,
        'Found Silver MacBook Laptop (Grey Sleeve)',
        'Found a silver MacBook 14-inch inside a dark grey felt sleeve near row C of Science Auditorium.',
        loc.lat + 0.0001,
        loc.lng - 0.0001,
        new Date(now - 1.5 * 3600 * 1000).toISOString(),
        new Date(now - 1.2 * 3600 * 1000).toISOString()
      );

      await runIntakeAndMatchingPipeline(db, lostId, path.join(UPLOADS_DIR, 'samples/lost-airpods.png'));
      const result = await runIntakeAndMatchingPipeline(
        db,
        foundId,
        path.join(UPLOADS_DIR, 'samples/found-airpods.png')
      );

      res.status(201).json({
        ok: true,
        lostId,
        foundId,
        pipelineResult: result,
      });
    } catch (err) {
      next(err);
    }
  });

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(400).json({ error: message });
  });

  return app;
}
