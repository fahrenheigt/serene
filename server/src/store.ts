// Persistance simple sur fichier JSON (server/data/db.json).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { DB, Feedback, Session, Settings } from './types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const DB_FILE = join(DATA_DIR, 'db.json');

const EMPTY: DB = { sessions: [], settings: null, feedback: [] };

function read(): DB {
  if (!existsSync(DB_FILE)) return { ...EMPTY };
  try {
    return { ...EMPTY, ...JSON.parse(readFileSync(DB_FILE, 'utf-8')) };
  } catch {
    return { ...EMPTY };
  }
}

function write(db: DB): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// --- Sessions ---

export function getSessions(): Session[] {
  return read().sessions;
}

export function addSession(input: Omit<Session, 'id'>): Session {
  const db = read();
  const session: Session = { ...input, id: randomUUID() };
  db.sessions = [session, ...db.sessions]; // plus récentes en tête (comme le front)
  write(db);
  return session;
}

export function deleteSession(id: string): boolean {
  const db = read();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.id !== id);
  write(db);
  return db.sessions.length < before;
}

// Remplace tout le tableau (utilisé par le StorageService générique du front).
export function setSessions(sessions: Session[]): Session[] {
  const db = read();
  db.sessions = sessions;
  write(db);
  return sessions;
}

// --- Réglages ---

export function getSettings(): Settings | null {
  return read().settings;
}

export function setSettings(settings: Settings): Settings {
  const db = read();
  db.settings = settings;
  write(db);
  return settings;
}

// --- Avis (feedback) ---

export function getFeedback(): Feedback[] {
  return read().feedback;
}

export function addFeedback(input: Omit<Feedback, 'id'>): Feedback {
  const db = read();
  const fb: Feedback = { ...input, id: randomUUID() };
  db.feedback = [...db.feedback, fb];
  write(db);
  return fb;
}
