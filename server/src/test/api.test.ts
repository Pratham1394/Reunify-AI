import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { createDatabase } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';

describe('Reunify AI API & Security Integration', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    app = createApp(db);
  });

  it('never leaks private verification answers or hashes in public endpoints', async () => {
    const itemsRes = await request(app).get('/api/items');
    expect(itemsRes.status).toBe(200);
    expect(itemsRes.body.items.length).toBeGreaterThan(0);

    for (const item of itemsRes.body.items) {
      expect(item.private_attributes_answer_hash).toBeUndefined();
      expect(item.private_attributes_tokens).toBeUndefined();
      expect(item.private_attributes_question).toBeNull();
      expect(item.approximate_location).toContain('Approx.');
    }

    const matchesRes = await request(app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    for (const m of matchesRes.body.matches) {
      expect(m.lostItem.private_attributes_answer_hash).toBeUndefined();
      expect(m.lostItem.private_attributes_tokens).toBeUndefined();
    }
  });

  it('enforces supervisor RBAC on admin claim endpoints', async () => {
    const forbidden = await request(app).get('/api/admin/claims').set('x-user-id', 'user-alex');
    expect(forbidden.status).toBe(403);

    const allowed = await request(app).get('/api/admin/claims').set('x-user-id', 'user-sam');
    expect(allowed.status).toBe(200);
  });

  it('runs end-to-end verification, admin review, recovery, and atomic case closure', async () => {
    const matchesRes = await request(app).get('/api/matches');
    const walletMatch = matchesRes.body.matches.find(
      (m: { lostItem: { id: string } }) => m.lostItem.id === 'item-lost-1'
    );
    expect(walletMatch).toBeDefined();

    // Partial answer -> routed to human admin review
    const verifyRes = await request(app)
      .post(`/api/matches/${walletMatch.id}/verify`)
      .set('x-user-id', 'user-alex')
      .send({ answer: 'library sticker' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.decision).toBe('NEEDS_HUMAN_REVIEW');

    // Supervisor approves claim
    const reviewRes = await request(app)
      .post(`/api/admin/claims/${verifyRes.body.verificationId}/review`)
      .set('x-user-id', 'user-sam')
      .send({ decision: 'APPROVED', reviewNotes: 'Confirmed in person' });

    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.decision).toBe('APPROVED');

    // Fetch recovery handoff code
    const updatedMatches = await request(app).get('/api/matches');
    const updatedWallet = updatedMatches.body.matches.find((m: { id: string }) => m.id === walletMatch.id);
    const handoffCode = updatedWallet.recoveryCase.handoff_code;
    expect(handoffCode).toMatch(/^RF-/);

    // Staff confirms handover -> closes match and both items atomically
    const closeRes = await request(app)
      .post(`/api/recovery/${walletMatch.id}/confirm`)
      .set('x-user-id', 'user-sam')
      .send({ handoffCode, role: 'staff' });

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.matchStatus).toBe('CLOSED');
  });

  it('blocks verification brute-force after 3 attempts', async () => {
    const matchesRes = await request(app).get('/api/matches');
    const matchId = matchesRes.body.matches[0].id;

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post(`/api/matches/${matchId}/verify`)
        .set('x-user-id', 'user-alex')
        .send({ answer: `wrong guess ${i}` });
      expect(res.status).toBe(200);
    }

    const fourth = await request(app)
      .post(`/api/matches/${matchId}/verify`)
      .set('x-user-id', 'user-alex')
      .send({ answer: 'wrong guess 4' });
    expect(fourth.status).toBe(429);
  });

  it('supports report flagging, admin moderation, and impact dashboard metrics', async () => {
    const flagRes = await request(app)
      .post('/api/items/item-lost-1/flag')
      .set('x-user-id', 'user-alex')
      .send({ reason: 'Duplicate listing' });
    expect(flagRes.status).toBe(200);

    const flaggedRes = await request(app).get('/api/admin/flagged').set('x-user-id', 'user-sam');
    expect(flaggedRes.status).toBe(200);
    expect(flaggedRes.body.items.some((i: { id: string }) => i.id === 'item-lost-1')).toBe(true);

    const clearRes = await request(app)
      .post('/api/admin/items/item-lost-1/clear-flag')
      .set('x-user-id', 'user-sam');
    expect(clearRes.status).toBe(200);

    const dashRes = await request(app).get('/api/dashboard');
    expect(dashRes.status).toBe(200);
    expect(typeof dashRes.body.stats.recoverySuccessRate).toBe('number');
    expect(dashRes.body.stats.demoItemsCount).toBeGreaterThan(0);
  });

  it('blocks non-supervisors from staff handover confirmation and cross-user notification tampering', async () => {
    const matchesRes = await request(app).get('/api/matches');
    const walletMatch = matchesRes.body.matches.find(
      (m: { lostItem: { id: string } }) => m.lostItem.id === 'item-lost-1'
    );

    // Exact verification -> auto-verifies and creates recovery case
    const verifyRes = await request(app)
      .post(`/api/matches/${walletMatch.id}/verify`)
      .set('x-user-id', 'user-alex')
      .send({ answer: 'blue library sticker' });
    expect(verifyRes.body.decision).toBe('AUTO_VERIFIED');

    // Non-supervisor attempting staff handover confirmation must receive 403
    const staffAttempt = await request(app)
      .post(`/api/recovery/${walletMatch.id}/confirm`)
      .set('x-user-id', 'user-alex')
      .send({ handoffCode: 'RF-ANY', role: 'staff' });
    expect(staffAttempt.status).toBe(403);

    // Wrong handoff code as supervisor must receive 400
    const badCode = await request(app)
      .post(`/api/recovery/${walletMatch.id}/confirm`)
      .set('x-user-id', 'user-sam')
      .send({ handoffCode: 'RF-WRONG', role: 'staff' });
    expect(badCode.status).toBe(400);

    // User-priya cannot mark user-alex's notification as read
    const alexNotifs = await request(app).get('/api/notifications').set('x-user-id', 'user-alex');
    const notifId = alexNotifs.body.notifications[0].id;
    const idorRes = await request(app)
      .patch(`/api/notifications/${notifId}/read`)
      .set('x-user-id', 'user-priya');
    expect(idorRes.status).toBe(404);
  });
});
