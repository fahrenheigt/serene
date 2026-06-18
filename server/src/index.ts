import express from 'express';
import cors from 'cors';
import * as store from './store';
import type { Session, Settings } from './types';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env['PORT']) || 3001;

// --- Santé ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// --- Séances ---
app.get('/api/sessions', (_req, res) => {
  res.json(store.getSessions());
});

app.post('/api/sessions', (req, res) => {
  const b = req.body ?? {};
  if (typeof b.startTime !== 'string' || typeof b.endTime !== 'string' || typeof b.duration !== 'number') {
    res.status(400).json({ error: 'Séance invalide (startTime, endTime, duration requis)' });
    return;
  }
  const session = store.addSession({
    startTime: b.startTime,
    endTime: b.endTime,
    duration: b.duration,
    completed: Boolean(b.completed),
    sound: typeof b.sound === 'string' ? b.sound : '',
  });
  res.status(201).json(session);
});

app.put('/api/sessions', (req, res) => {
  if (!Array.isArray(req.body)) {
    res.status(400).json({ error: 'Tableau de séances attendu' });
    return;
  }
  res.json(store.setSessions(req.body as Session[]));
});

app.delete('/api/sessions/:id', (req, res) => {
  const deleted = store.deleteSession(req.params.id);
  res.status(deleted ? 204 : 404).end();
});

// --- Réglages ---
app.get('/api/settings', (_req, res) => {
  res.json(store.getSettings());
});

app.put('/api/settings', (req, res) => {
  if (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Réglages invalides (objet attendu)' });
    return;
  }
  res.json(store.setSettings(req.body as Settings));
});

// --- Avis (feedback) ---
app.get('/api/feedback', (_req, res) => {
  res.json(store.getFeedback());
});

app.post('/api/feedback', (req, res) => {
  const b = req.body ?? {};
  const rating = Number(b.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Note invalide (1 à 5 attendue)' });
    return;
  }
  const fb = store.addFeedback({
    rating: Math.round(rating),
    message: typeof b.message === 'string' ? b.message : '',
    createdAt: typeof b.createdAt === 'string' ? b.createdAt : new Date().toISOString(),
  });
  res.status(201).json(fb);
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`API de persistance Serene sur http://localhost:${PORT}`);
});
