import { Injectable, inject } from '@angular/core';
import { StorageService } from './storage.service';

export interface Feedback {
  rating: number;   // 1–5
  message: string;
  createdAt: string;
}

/**
 * Envoi des avis utilisateurs à l'API de persistance. Si l'API est indisponible,
 * l'avis est mis en file d'attente dans localStorage et renvoyé au prochain envoi
 * réussi.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly apiBase = 'http://localhost:3001';
  private readonly pendingKey = 'serene-feedback-pending';
  private readonly storage = inject(StorageService);

  async submit(rating: number, message: string): Promise<boolean> {
    const entry: Feedback = { rating, message, createdAt: new Date().toISOString() };
    if (await this.post(entry)) {
      void this.flushPending();
      return true;
    }
    const pending = (await this.storage.get<Feedback[]>(this.pendingKey)) ?? [];
    pending.push(entry);
    await this.storage.set(this.pendingKey, pending);
    return false;
  }

  private async post(entry: Feedback): Promise<boolean> {
    try {
      const res = await fetch(this.apiBase + '/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  private async flushPending(): Promise<void> {
    const pending = (await this.storage.get<Feedback[]>(this.pendingKey)) ?? [];
    if (pending.length === 0) return;
    const remaining: Feedback[] = [];
    for (const e of pending) {
      if (!(await this.post(e))) remaining.push(e);
    }
    await this.storage.set(this.pendingKey, remaining);
  }
}
