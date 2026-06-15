import { Component, Input, Output, EventEmitter } from '@angular/core';
import { AmbientSound, AMBIENT_SOUNDS } from '../../services/audio.service';

@Component({
  selector: 'app-sound-picker',
  standalone: true,
  template: `
    <button class="sound-btn" (click)="open = true">
      <span class="sound-current">{{ activeLabel }}</span>
      <svg class="sound-chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
    </button>

    @if (open) {
      <div class="backdrop" (click)="open = false"></div>
      <div class="sheet">
        <div class="sheet-title">Ambiance sonore</div>
        @for (s of sounds; track s.id) {
          <button class="sheet-option" [class.selected]="s.id === active"
            (click)="pick(s.id)">
            <div class="option-info">
              <span class="option-name">{{ s.label }}</span>
              <span class="option-desc">{{ s.desc }}</span>
            </div>
            @if (s.id === active) {
              <svg class="check" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
            }
          </button>
        }
      </div>
    }
  `,
  styleUrls: ['./sound-picker.component.scss'],
})
export class SoundPickerComponent {
  readonly sounds = AMBIENT_SOUNDS;
  @Input() active: AmbientSound = 'silence';
  @Output() select = new EventEmitter<AmbientSound>();
  open = false;

  get activeLabel(): string {
    return this.sounds.find(s => s.id === this.active)?.label ?? 'Silence';
  }

  pick(id: AmbientSound): void {
    this.select.emit(id);
    this.open = false;
  }
}
