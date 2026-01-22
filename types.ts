
export interface Note {
  pitch: number; // MIDI note number (e.g., 60 is Middle C)
  startTime: number; // Start time in seconds
  duration: number; // Duration in seconds
  lyric: string; // The syllable or word
}

export interface Chord {
  time: number;
  name: string; // e.g. "C", "Am", "G7"
  duration: number;
}

export interface SongData {
  title: string;
  artist: string;
  bpm: number;
  notes: Note[];
  chords: Chord[];
}

export interface AnalysisResult {
  accuracy: number; // 0-100
  avgDeviation: number; // Semitones
  streak: number;
  feedback: string;
}

export interface SessionLog {
  id: string;
  timestamp: number;
  exerciseTitle: string;
  category: string;
  accuracy: number;
  avgDeviation: number;
}

export enum AppState {
  IDLE = 'IDLE',
  GENERATING = 'GENERATING',
  READY = 'READY',
  PLAYING = 'PLAYING',
  FINISHED = 'FINISHED',
  ANALYZING = 'ANALYZING',
  DASHBOARD = 'DASHBOARD'
}
