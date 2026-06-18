import { Component, inject } from '@angular/core';
import { IonContent, ViewWillEnter } from '@ionic/angular/standalone';
import { RouterLink } from '@angular/router';
import { SettingsService } from '../../services/session.service';
import { AudioService, LayerId } from '../../services/audio.service';
import { FeedbackService } from '../../services/feedback.service';
import { Settings, CompositionLayer } from '../../models/session.model';
import { MixerComponent } from '../../components/mixer/mixer.component';

interface PickerOption { value: string | number; label: string; }

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [IonContent, RouterLink, MixerComponent],
  template: `
    <header class="page-head">
      <span class="eyebrow anim" style="--i:0">Préférences</span>
      <h1 class="page-title anim" style="--i:1">Réglages</h1>
    </header>

    <ion-content>
      <div class="settings-wrap">
        <div class="section anim" style="--i:2">
          <div class="section-label">Session</div>
          <div class="option-group">
            <div class="option" (click)="openPicker('defaultDuration', 'Durée par défaut', durationOptions)">
              <div class="option-text">
                <div class="option-title">Durée par défaut</div>
                <div class="option-val">{{ cfg.defaultDuration }} minutes</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="defaultMixerOpen = true">
              <div class="option-text">
                <div class="option-title">Composition par défaut</div>
                <div class="option-val">{{ compositionLabel }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="openChimePicker()">
              <div class="option-text">
                <div class="option-title">Son de carillon</div>
                <div class="option-val">{{ chimeLabel }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="openPicker('pickerStyle', 'Sélection du temps', pickerStyleOptions)">
              <div class="option-text">
                <div class="option-title">Sélection du temps</div>
                <div class="option-val">{{ cfg.pickerStyle === 'buttons' ? 'Boutons' : 'Curseur' }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="openPicker('breathCycle', 'Rythme de respiration', breathOptions)">
              <div class="option-text">
                <div class="option-title">Rythme de respiration</div>
                <div class="option-val">{{ breathLabel }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="toggle('showDurationPicker')">
              <div class="option-text">
                <div class="option-title">Afficher sélection du temps</div>
              </div>
              <div class="toggle" [class.on]="cfg.showDurationPicker">
                <div class="toggle-knob"></div>
              </div>
            </div>
            <div class="option" (click)="toggle('showSoundPicker')">
              <div class="option-text">
                <div class="option-title">Afficher sélection d'ambiance</div>
              </div>
              <div class="toggle" [class.on]="cfg.showSoundPicker">
                <div class="toggle-knob"></div>
              </div>
            </div>
            <div class="option" (click)="toggle('showBreathGuide')">
              <div class="option-text">
                <div class="option-title">Guide de respiration</div>
              </div>
              <div class="toggle" [class.on]="cfg.showBreathGuide">
                <div class="toggle-knob"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="section anim" style="--i:3">
          <div class="section-label">Apparence</div>
          <div class="option-group">
            <div class="option" (click)="openNameEditor()">
              <div class="option-text">
                <div class="option-title">Votre prénom</div>
                <div class="option-val">{{ cfg.userName || 'Non défini' }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="openPicker('theme', 'Thème', themeOptions)">
              <div class="option-text">
                <div class="option-title">Thème</div>
                <div class="option-val">{{ themeLabel }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
          </div>
        </div>

        <div class="section anim" style="--i:4">
          <div class="section-label">Application</div>
          <div class="option-group">
            <div class="option" routerLink="/about">
              <div class="option-text">
                <div class="option-title">À propos</div>
                <div class="option-val">Version 0.0.1</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
            <div class="option" (click)="openFeedback()">
              <div class="option-text">
                <div class="option-title">Donner mon avis</div>
                <div class="option-val">Votre avis nous intéresse</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
          </div>
        </div>
      </div>
    </ion-content>

    @if (picker) {
      <div class="modal-backdrop" (click)="closePicker()"></div>
      <div class="modal-sheet">
        <div class="modal-title">{{ picker.title }}</div>
        @for (opt of picker.options; track opt.value) {
          <button class="modal-option" [class.selected]="opt.value === picker.current"
            (click)="selectOption(opt.value)">
            <span>{{ opt.label }}</span>
            @if (opt.value === picker.current) {
              <svg class="check" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
            }
          </button>
        }
      </div>
    }

    @if (nameEditorOpen) {
      <div class="modal-backdrop" (click)="closeName()"></div>
      <div class="modal-sheet">
        <div class="modal-title">Votre prénom</div>
        <input class="name-input" type="text"
          [value]="nameDraft"
          (input)="nameDraft = $any($event.target).value"
          (keydown.enter)="saveName()"
          placeholder="Entrez votre prénom"
          autofocus />
        <button class="name-save" (click)="saveName()">Enregistrer</button>
      </div>
    }

    @if (chimePickerOpen) {
      <div class="modal-backdrop" (click)="chimePickerOpen = false"></div>
      <div class="modal-sheet">
        <div class="modal-title">Son de carillon</div>
        @for (opt of chimeOptions; track opt.value) {
          <div class="modal-option chime-row" [class.selected]="opt.value === cfg.chimeStyle"
            (click)="selectChime('' + opt.value)">
            <span>{{ opt.label }}</span>
            <div class="chime-actions">
              <button class="chime-preview" (click)="previewChime('' + opt.value); $event.stopPropagation()">
                <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              </button>
              @if (opt.value === cfg.chimeStyle) {
                <svg class="check" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
              }
            </div>
          </div>
        }
      </div>
    }

    @if (defaultMixerOpen) {
      <div class="modal-backdrop" (click)="defaultMixerOpen = false"></div>
      <div class="modal-sheet">
        <app-mixer
          [composition]="cfg.defaultComposition"
          [inline]="true"
          [showMaster]="false"
          (layerToggle)="onDefaultToggle($event)"
          (layerVolumeChange)="onDefaultVolume($event)" />
      </div>
    }

    @if (feedbackOpen) {
      <div class="modal-backdrop" (click)="closeFeedback()"></div>
      <div class="modal-sheet">
        @if (!feedbackSent) {
          <div class="modal-title">Votre avis nous intéresse</div>
          <div class="rating-row">
            @for (s of stars; track s) {
              <button class="star" [class.on]="s <= feedbackRating" (click)="feedbackRating = s">
                <svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17.3 5.8 20.7l1.6-6.7L2.2 8.9l6.9-.6z"/></svg>
              </button>
            }
          </div>
          <textarea class="feedback-input" rows="3"
            [value]="feedbackMessage"
            (input)="feedbackMessage = $any($event.target).value"
            placeholder="Un commentaire ? (facultatif)"></textarea>
          <button class="name-save" [disabled]="feedbackRating === 0" (click)="sendFeedback()">Envoyer</button>
        } @else {
          <div class="modal-title">Merci !</div>
          <p class="feedback-thanks">Votre avis a bien été enregistré.</p>
          <button class="name-save" (click)="closeFeedback()">Fermer</button>
        }
      </div>
    }
  `,
  styleUrls: ['./settings.page.scss'],
})
export class SettingsPage implements ViewWillEnter {
  private readonly settingsService = inject(SettingsService);
  private readonly audio = inject(AudioService);
  private readonly feedbackService = inject(FeedbackService);
  cfg: Settings = this.settingsService.current;

  picker: { key: string; title: string; options: PickerOption[]; current: string | number } | null = null;

  readonly durationOptions: PickerOption[] = [5, 10, 15, 20, 30].map(d => ({ value: d, label: `${d} minutes` }));
  readonly pickerStyleOptions: PickerOption[] = [
    { value: 'buttons', label: 'Boutons' },
    { value: 'slider', label: 'Curseur' },
  ];
  readonly breathOptions: PickerOption[] = [
    { value: 4, label: '4s — Rapide (2s / 2s)' },
    { value: 6, label: '6s — Cohérence (3s / 3s)' },
    { value: 8, label: '8s — Calme (4s / 4s)' },
    { value: 10, label: '10s — Profond (5s / 5s)' },
    { value: 14, label: '14s — 4-7-8 relaxation' },
  ];
  readonly themeOptions: PickerOption[] = [
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
    { value: 'midnight', label: 'Minuit (AMOLED)' },
    { value: 'warm', label: 'Chaleureux' },
    { value: 'forest', label: 'Forêt' },
    { value: 'dusk', label: 'Crépuscule' },
    { value: 'mist', label: 'Brume' },
  ];

  ionViewWillEnter(): void {
    this.cfg = this.settingsService.current;
  }

  get breathLabel(): string {
    return this.breathOptions.find(b => b.value === this.cfg.breathCycle)?.label ?? `${this.cfg.breathCycle}s`;
  }

  get themeLabel(): string {
    return this.themeOptions.find(t => t.value === this.cfg.theme)?.label ?? 'Sombre';
  }

  toggle(key: 'showDurationPicker' | 'showSoundPicker' | 'showBreathGuide'): void {
    this.settingsService.update({ [key]: !this.cfg[key] });
    this.cfg = this.settingsService.current;
  }

  openPicker(key: string, title: string, options: PickerOption[]): void {
    this.picker = { key, title, options, current: (this.cfg as any)[key] };
  }

  selectOption(value: string | number): void {
    if (!this.picker) return;
    this.settingsService.update({ [this.picker.key]: value });
    this.cfg = this.settingsService.current;
    this.closePicker();
  }

  closePicker(): void {
    this.picker = null;
  }

  // --- Default composition ---

  defaultMixerOpen = false;

  get compositionLabel(): string {
    const n = this.cfg.defaultComposition.length;
    return n === 0 ? 'Silence' : n === 1 ? '1 son' : `${n} sons`;
  }

  private setDefaultComposition(comp: CompositionLayer[]): void {
    this.settingsService.update({ defaultComposition: comp });
    this.cfg = this.settingsService.current;
  }

  onDefaultToggle(e: { id: LayerId; on: boolean }): void {
    const comp = this.cfg.defaultComposition.filter(c => c.id !== e.id);
    if (e.on) comp.push({ id: e.id, volume: 0.8 });
    this.setDefaultComposition(comp);
  }

  onDefaultVolume(e: { id: LayerId; volume: number }): void {
    const comp = this.cfg.defaultComposition.map(c =>
      c.id === e.id ? { ...c, volume: e.volume } : c);
    this.setDefaultComposition(comp);
  }

  nameEditorOpen = false;
  nameDraft = '';

  openNameEditor(): void {
    this.nameDraft = this.cfg.userName;
    this.nameEditorOpen = true;
  }

  saveName(): void {
    this.settingsService.update({ userName: this.nameDraft.trim() });
    this.cfg = this.settingsService.current;
    this.nameEditorOpen = false;
  }

  closeName(): void {
    this.nameEditorOpen = false;
  }

  // --- Chime picker ---

  chimePickerOpen = false;
  readonly chimeOptions: PickerOption[] = [
    { value: 'crystal', label: 'Cristal' },
    { value: 'tibetan', label: 'Bol tibétain' },
    { value: 'wood', label: 'Bois' },
    { value: 'wind', label: 'Carillon éolien' },
    { value: 'bell', label: 'Cloche' },
  ];

  get chimeLabel(): string {
    return this.chimeOptions.find(c => c.value === this.cfg.chimeStyle)?.label ?? 'Cristal';
  }

  openChimePicker(): void {
    this.chimePickerOpen = true;
  }

  selectChime(value: string): void {
    this.settingsService.update({ chimeStyle: value });
    this.cfg = this.settingsService.current;
    this.chimePickerOpen = false;
  }

  previewChime(style: string): void {
    this.audio.previewChime(style);
  }

  // --- Feedback ---

  readonly stars = [1, 2, 3, 4, 5];
  feedbackOpen = false;
  feedbackSent = false;
  feedbackRating = 0;
  feedbackMessage = '';

  openFeedback(): void {
    this.feedbackRating = 0;
    this.feedbackMessage = '';
    this.feedbackSent = false;
    this.feedbackOpen = true;
  }

  closeFeedback(): void {
    this.feedbackOpen = false;
  }

  async sendFeedback(): Promise<void> {
    if (this.feedbackRating === 0) return;
    await this.feedbackService.submit(this.feedbackRating, this.feedbackMessage.trim());
    this.feedbackSent = true;
  }
}
