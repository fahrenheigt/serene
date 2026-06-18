// Types partagés avec le front (cf. src/app/models/session.model.ts).

export interface Session {
  id: string;
  startTime: string;
  endTime: string;
  duration: number;
  completed: boolean;
  sound: string;
}

export interface CompositionLayer {
  id: string;
  volume: number;
}

export interface Settings {
  defaultDuration: number;
  defaultComposition: CompositionLayer[];
  intervalMinutes: number;
  theme: string;
  pickerStyle: string;
  showDurationPicker: boolean;
  showSoundPicker: boolean;
  breathCycle: number;
  showBreathGuide: boolean;
  userName: string;
  chimeStyle: string;
}

export interface Feedback {
  id: string;
  createdAt: string;
  rating: number;   // 1–5
  message: string;
}

// Contenu du fichier de persistance.
export interface DB {
  sessions: Session[];
  settings: Settings | null;
  feedback: Feedback[];
}
