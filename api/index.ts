
import { createDatabase } from '../src/db/database.js';
import { createApp } from '../src/app.js';

const db = createDatabase('/tmp/reunify.db');

const app = createApp(db);

export default app;
