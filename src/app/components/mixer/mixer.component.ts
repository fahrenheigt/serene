import { Component, Input, Output, EventEmitter } from '@angular/core';
import { LAYERS, LayerId } from '../../services/audio.service';
import { CompositionLayer } from '../../models/session.model';

@Component({
  selector: 'app-mixer',
  standalone: true,
  template: `
    @if (!inline) {
      <button class="sound-btn" (click)="open = true">
        <span class="sound-current">{{ summary }}</span>
        <svg class="sound-chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
      </button>
      @if (open) {
        <div class="backdrop" (click)="open = false"></div>
      }
    }

    @if (open || inline) {
      <div class="sheet" [class.inline]="inline">
        <div class="sheet-title">Composition</div>

        @if (showMaster) {
          <div class="master-row">
            <span class="master-label">Volume général</span>
            <input type="range" min="0" max="1" step="0.05"
              [value]="masterVolume"
              (input)="masterVolumeChange.emit(+$any($event.target).value)" />
          </div>
        }

        @for (l of layers; track l.id) {
          <div class="layer-row" [class.on]="isOn(l.id)">
            <button class="layer-head" (click)="layerToggle.emit({ id: l.id, on: !isOn(l.id) })">
              <div class="layer-info">
                <span class="layer-name">{{ l.label }}</span>
                <span class="layer-desc">{{ l.desc }}</span>
              </div>
              <div class="toggle" [class.checked]="isOn(l.id)"><div class="knob"></div></div>
            </button>
            @if (isOn(l.id)) {
              <input class="layer-vol" type="range" min="0" max="1" step="0.05"
                [value]="volumeOf(l.id)"
                (input)="layerVolumeChange.emit({ id: l.id, volume: +$any($event.target).value })" />
            }
          </div>
        }
      </div>
    }
  `,
  styleUrls: ['./mixer.component.scss'],
})
export class MixerComponent {
  readonly layers = LAYERS;
  @Input() composition: CompositionLayer[] = [];
  @Input() masterVolume = 0.5;
  @Input() showMaster = true;
  @Input() inline = false;
  @Output() layerToggle = new EventEmitter<{ id: LayerId; on: boolean }>();
  @Output() layerVolumeChange = new EventEmitter<{ id: LayerId; volume: number }>();
  @Output() masterVolumeChange = new EventEmitter<number>();
  open = false;

  isOn(id: LayerId): boolean {
    return this.composition.some(c => c.id === id);
  }

  volumeOf(id: LayerId): number {
    return this.composition.find(c => c.id === id)?.volume ?? 0.8;
  }

  get summary(): string {
    const on = this.composition
      .map(c => this.layers.find(l => l.id === c.id)?.label)
      .filter((x): x is string => !!x);
    if (on.length === 0) return 'Silence';
    if (on.length <= 2) return on.join(' + ');
    return `${on.length} sons`;
  }
}
