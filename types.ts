export enum NoteDuration {
  Whole = 4,
  Half = 2,
  Quarter = 1,
  Eighth = 0.5,
  Sixteenth = 0.25,
}

export enum AppMode {
  Edit = 'EDIT',
  Play = 'PLAY',
  Enjoy = 'ENJOY',
}

export enum NotationType {
  Staff = 'STAFF',
  Jianpu = 'JIANPU', // Numbered notation
}

export interface Note {
  id: string;
  pitch: string; // Scientific pitch notation e.g., "C4", "D#5"
  duration: NoteDuration;
  lyric?: string;
  isRest?: boolean;
}

export interface Score {
  id?: string; // Unique identifier
  lastModified?: number; // Timestamp
  title: string;
  bpm: number;
  timeSignature: [number, number]; // e.g., [4, 4]
  notes: Note[];
  keySignature: string; // e.g., "C", "G"
}

export enum InstrumentType {
  GrandPiano = 'grand-piano',
  SynthPad = 'synth-pad',
  Violin = 'violin',
  Flute = 'flute',
}

export interface PlaybackState {
  isPlaying: boolean;
  currentNoteIndex: number;
  tempoMultiplier: number;
}

export interface MidiState {
  connected: boolean;
  lastPlayedNote: string | null;
  correctNoteCount: number;
  wrongNoteCount: number;
}
