import { Injectable } from '@angular/core';

/**
 * Stockage clé/valeur. Pour les clés connues (séances, réglages) il utilise
 * l'API de persistance ; sinon (ou si l'API est indisponible) il se rabat sur
 * localStorage. localStorage sert toujours de cache/repli, donc l'app reste
 * fonctionnelle hors-ligne ou sans serveur.
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly apiBase = 'http://localhost:3001';
  private readonly endpoints: Record<string, string> = {
    'serene-sessions': '/api/sessions',
    'serene-settings': '/api/settings',
  };

  async get<T>(key: string): Promise<T | null> {
    const ep = this.endpoints[key];
    if (ep) {
      try {
        const res = await fetch(this.apiBase + ep);
        if (res.ok) {
          const data = (await res.json()) as T | null;
          this.cacheSet(key, data);   // garde le repli localStorage à jour
          return data;
        }
      } catch {
        /* API indisponible → repli localStorage */
      }
    }
    return this.cacheGet<T>(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.cacheSet(key, value);        // toujours écrit en repli/cache
    const ep = this.endpoints[key];
    if (ep) {
      try {
        await fetch(this.apiBase + ep, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(value),
        });
      } catch {
        /* API indisponible → déjà persisté en localStorage */
      }
    }
  }

  async remove(key: string): Promise<void> {
    localStorage.removeItem(key);
  }

  private cacheGet<T>(key: string): T | null {
    const val = localStorage.getItem(key);
    return val ? (JSON.parse(val) as T) : null;
  }

  private cacheSet(key: string, value: unknown): void {
    localStorage.setItem(key, JSON.stringify(value));
  }
}
