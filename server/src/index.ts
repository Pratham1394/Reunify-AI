import 'dotenv/config';
import { createDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);

async function main() {
  const db = createDatabase();
  await seedDatabase(db);

  const app = createApp(db);
  app.listen(PORT, () => {
    console.log(`Reunify AI server listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
