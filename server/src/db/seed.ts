import { Jimp } from 'jimp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type Database from 'better-sqlite3';
import { createDatabase } from './database.js';
import { extractSecretTokens, hashSecretAnswer } from '../utils/security.js';
import { runIntakeAndMatchingPipeline } from '../services/agentOrchestrator.js';
import { PRESET_LOCATIONS } from '../utils/validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createSampleImage(
  filename: string,
  bgColor: number,
  accentColor: number,
  pattern: 'rect' | 'band' | 'circle'
): Promise<string> {
  const uploadsDir = path.resolve(__dirname, '../../uploads/samples');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const filePath = path.join(uploadsDir, filename);

  const img = new Jimp({ width: 240, height: 180, color: bgColor });
  for (let y = 0; y < 180; y++) {
    for (let x = 0; x < 240; x++) {
      let drawAccent = false;
      if (pattern === 'rect' && x >= 50 && x <= 190 && y >= 40 && y <= 140) {
        drawAccent = true;
      } else if (pattern === 'band' && y >= 70 && y <= 110) {
        drawAccent = true;
      } else if (pattern === 'circle') {
        const dx = x - 120;
        const dy = y - 90;
        if (dx * dx + dy * dy <= 45 * 45) drawAccent = true;
      }
      if (drawAccent) {
        img.setPixelColor(accentColor, x, y);
      }
    }
  }

  await img.write(filePath as `${string}.${string}`);
  return filePath;
}

export async function seedDatabase(db: Database.Database): Promise<{ seeded: boolean }> {
  const existingUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (existingUsers > 0) {
    return { seeded: false };
  }

  const now = Date.now();
  const iso = (offsetHours: number) => new Date(now + offsetHours * 3600 * 1000).toISOString();

  // Seed demo users
  const insertUser = db.prepare(
    `INSERT INTO users (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)`
  );
  insertUser.run('user-alex', 'Alex Rivera', 'alex@campus.edu', 'user', iso(-72));
  insertUser.run('user-priya', 'Priya Sharma', 'priya@campus.edu', 'user', iso(-72));
  insertUser.run('user-sam', 'Sam Chen (Staff)', 'supervisor@campus.edu', 'supervisor', iso(-72));

  // Generate sample images
  const walletLostImg = await createSampleImage('lost-wallet.png', 0x2b1d14ff, 0x5c3a21ff, 'rect');
  const walletFoundImg = await createSampleImage('found-wallet.png', 0x2f2016ff, 0x623e24ff, 'rect');
  const earbudsLostImg = await createSampleImage('lost-airpods.png', 0xe2e8f0ff, 0xffffffff, 'circle');
  const earbudsFoundImg = await createSampleImage('found-airpods.png', 0xdbeafeff, 0xf8fafcff, 'circle');
  const bottleLostImg = await createSampleImage('lost-bottle.png', 0x0f172aff, 0x3b82f6ff, 'band');

  const insertItem = db.prepare(
    `INSERT INTO items (
      id, type, reporter_id, title, category, description, extracted_tags,
      image_path, image_alt, location_name, latitude, longitude, occurred_at,
      status, private_attributes_question, private_attributes_answer_hash,
      private_attributes_tokens, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, 1, ?)`
  );

  const lib = PRESET_LOCATIONS['Main Library - 2nd Floor'];
  const cafe = PRESET_LOCATIONS['Student Union Cafeteria'];
  const eng = PRESET_LOCATIONS['Engineering Block A'];
  const gym = PRESET_LOCATIONS['Sports Complex & Gym'];

  // Lost Item 1: Brown Leather Wallet (with private verification)
  insertItem.run(
    'item-lost-1',
    'lost',
    'user-alex',
    'Brown Leather Bifold Wallet',
    'Wallets & Bags',
    'Dark brown leather bifold wallet with a small scratch on the front corner. Contains student ID and metro card.',
    '/uploads/samples/lost-wallet.png',
    'Dark brown leather bifold wallet',
    'Main Library - 2nd Floor',
    lib.lat,
    lib.lng,
    iso(-6),
    'What sticker or card is tucked behind the clear ID slot?',
    hashSecretAnswer('blue library sticker'),
    JSON.stringify(extractSecretTokens('blue library sticker')),
    iso(-5.5)
  );

  // Found Item 1: Matching Brown Wallet
  insertItem.run(
    'item-found-1',
    'found',
    'user-priya',
    'Found Brown Leather Wallet',
    'Wallets & Bags',
    'Found a dark brown leather wallet near the quiet study desks on 2nd floor library. Has a metro card inside.',
    '/uploads/samples/found-wallet.png',
    'Found dark brown leather wallet',
    'Main Library - 2nd Floor',
    lib.lat + 0.0002,
    lib.lng - 0.0001,
    iso(-4.5),
    null,
    null,
    null,
    iso(-4.2)
  );

  // Lost Item 2: White Wireless Earbuds Case
  insertItem.run(
    'item-lost-2',
    'lost',
    'user-alex',
    'White Wireless Earbuds Charging Case',
    'Electronics',
    'White AirPods Pro charging case in a matte silicone sleeve. Dropped near the cafeteria seating area.',
    '/uploads/samples/lost-airpods.png',
    'White wireless earbuds case',
    'Student Union Cafeteria',
    cafe.lat,
    cafe.lng,
    iso(-14),
    'What initials are engraved on the inside lid?',
    hashSecretAnswer('AR 2026'),
    JSON.stringify(extractSecretTokens('AR 2026')),
    iso(-13.5)
  );

  // Found Item 2: Matching Earbuds Case
  insertItem.run(
    'item-found-2',
    'found',
    'user-priya',
    'White Earphones Case (Silicone Sleeve)',
    'Electronics',
    'Picked up white wireless earphones charging case left on a table outside the cafeteria.',
    '/uploads/samples/found-airpods.png',
    'White earphones charging case',
    'Student Union Cafeteria',
    cafe.lat + 0.0003,
    cafe.lng + 0.0002,
    iso(-12),
    null,
    null,
    null,
    iso(-11.8)
  );

  // Lost Item 3: Blue Insulated Water Bottle
  insertItem.run(
    'item-lost-3',
    'lost',
    'user-alex',
    'Cobalt Blue Insulated Flask',
    'Other',
    '750ml cobalt blue stainless steel insulated water bottle with a silver carabiner clip.',
    '/uploads/samples/lost-bottle.png',
    'Cobalt blue insulated water bottle',
    'Sports Complex & Gym',
    gym.lat,
    gym.lng,
    iso(-20),
    'What brand sticker is on the bottom of the bottle?',
    hashSecretAnswer('nasa rocket'),
    JSON.stringify(extractSecretTokens('nasa rocket')),
    iso(-19)
  );

  // Found Item 4: Unmatched Silver Laptop Charger
  insertItem.run(
    'item-found-4',
    'found',
    'user-priya',
    'USB-C 65W Laptop Charger',
    'Electronics',
    'Black USB-C laptop power adapter with velcro cable tie left in Engineering Block A lab.',
    null,
    'USB-C laptop charger',
    'Engineering Block A',
    eng.lat,
    eng.lng,
    iso(-8),
    null,
    null,
    null,
    iso(-7.5)
  );

  // Run the full 8-agent pipeline on seeded items so matches, agent_runs, and notifications are real
  await runIntakeAndMatchingPipeline(db, 'item-lost-1', walletLostImg);
  await runIntakeAndMatchingPipeline(db, 'item-found-1', walletFoundImg);
  await runIntakeAndMatchingPipeline(db, 'item-lost-2', earbudsLostImg);
  await runIntakeAndMatchingPipeline(db, 'item-found-2', earbudsFoundImg);
  await runIntakeAndMatchingPipeline(db, 'item-lost-3', bottleLostImg);
  await runIntakeAndMatchingPipeline(db, 'item-found-4', null);

  return { seeded: true };
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  const db = createDatabase();
  seedDatabase(db)
    .then((res) => {
      console.log(res.seeded ? 'Database seeded successfully.' : 'Database already contains data.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
