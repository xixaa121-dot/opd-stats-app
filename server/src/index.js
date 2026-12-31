import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import apiRouter from './routes/api.js';
import authRouter from './routes/auth.js';
import { attachUser } from './middleware/auth.js';
import { ensureSeedUsers } from './services/authService.js';
import {
  startDailyNotificationScheduler,
  stopDailyNotificationScheduler
} from './services/notificationService.js';
import { closePool } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

ensureSeedUsers();

const app = express();
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(attachUser);

app.use('/api/auth', authRouter);
app.use('/api', apiRouter);

const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const server = app.listen(PORT, HOST, () => {
  console.log(`[OPD Stats] Server running at http://localhost:${PORT} (bound to ${HOST})`);
  startDailyNotificationScheduler();
});

async function shutdown() {
  console.log('\n[OPD Stats] Shutting down...');
  stopDailyNotificationScheduler();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
