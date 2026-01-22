import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SongData, AppState, AnalysisResult, SessionLog } from './types';
import { generateVocalExercise, analyzePerformance } from './services/geminiService';
import { audioEngine } from './services/audioEngine';
import PitchVisualizer from './components/PitchVisualizer';
import AdMobBanner from './components/AdMobBanner';

// --- Helpers for Note Parsing ---
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const noteToMidi = (noteStr: string): number => {
  const regex = /^([A-Ga-g])(#|b)?(\d)$/;
  const match = noteStr.match(regex);
  if (!match) return -1;

  let note = match[1].toUpperCase();
  const accidental = match[2] || '';
  const octave = parseInt(match[3], 10);

  let noteIndex = NOTE_NAMES.indexOf(note);
  if (accidental === '#') noteIndex++;
  if (accidental === 'b') noteIndex--;

  return 12 + (octave * 12) + noteIndex;
};

const midiToNote = (midi: number): string => {
  const noteIndex = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
};

// --- Icons ---
const PlayIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" />
    </svg>
);

const PauseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
    </svg>
);

const FastForwardIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 4.5l7.5 7.5-7.5 7.5m-6-15l7.5 7.5-7.5 7.5" />
    </svg>
);

const RewindIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 4.5l-7.5 7.5 7.5 7.5m-6-15l-7.5 7.5 7.5 7.5" />
    </svg>
);

const PlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
);

const MinusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
  </svg>
);

const ChartBarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
  </svg>
);

const HomeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
  </svg>
);

const MicIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
    </svg>
);


// --- Exercise Data ---
const EXERCISE_CATEGORIES = [
  {
    category: "The Daily Dozen",
    color: "text-yellow-400",
    description: "The essential daily regimen for vocal mastery.",
    exercises: [
        { title: "1. Breath Activation", desc: "Hissing and humming to engage support." },
        { title: "2. The Siren (Lip Trill)", desc: "Smooth octave slide to connect registers." },
        { title: "3. Sustained Root (Messa di Voce)", desc: "Single note dynamic swell < >." },
        { title: "4. The 5-Note Scale", desc: "Basic major scale agility (1-2-3-4-5-4-3-2-1)." },
        { title: "5. Major Triad Arpeggio", desc: "Precision tuning on 1-3-5." },
        { title: "6. Staccato Bounce", desc: "Diaphragm activation with short, detached notes." },
        { title: "7. Octave Leap", desc: "Clean jumps from low to high." },
        { title: "8. The Minor Mood", desc: "Minor scale proficiency for emotional range." },
        { title: "9. Interval Jumps (Thirds)", desc: "1-3, 2-4, 3-5 pattern for ear training." },
        { title: "10. The Nasal Resonance", desc: "'Nay Nay Nay' for forward placement." },
        { title: "11. Rapid Agility Turn", desc: "Fast neighbor tone decoration." },
        { title: "12. The Cool Down Slide", desc: "Gentle descending glides to relax." }
    ]
  },
  {
    category: "Basic",
    color: "text-emerald-500",
    description: "Fundamental stability and pitch matching.",
    exercises: [
      { title: "Sustained Root", desc: "Unwavering pitch stability on a single note (Sa)." },
      { title: "The Perfect Fifth", desc: "Tuning the fundamental interval (Sa-Pa) for grounding." },
      { title: "Major Triad Lock", desc: "Basic 1-3-5 arpeggio to establish key center." },
      { title: "The 5-Note Scale", desc: "Simple stepwise motion (Sa-Re-Ga-Ma-Pa)." },
      { title: "Gentle Octave", desc: "Low to high root jump to wake up the range." }
    ]
  },
  {
    category: "Lip Trills",
    color: "text-blue-400",
    description: "Breath management and warm-up.",
    exercises: [
      { title: "The Engine Start", desc: "Short rumbles to engage breath support." },
      { title: "Triad Bubbles", desc: "Bouncing on the major triad with consistent airflow." },
      { title: "The Siren Glide", desc: "Smooth continuous slide up and down." }
    ]
  },
  {
    category: "Resonance Point Search",
    color: "text-purple-400",
    description: "Finding placement: Mask, Chest, Head, Mix.",
    exercises: [
      { title: "The Hum (Mask)", desc: "Forward placement using 'Mmm' sound." },
      { title: "The Ng Ring (Nasal)", desc: "Brightening tone with nasopharyngeal resonance." },
      { title: "The Ah Open (Chest)", desc: "Deep, warm resonance in the chest cavity." },
      { title: "The Oo Focus (Head)", desc: "Narrow, focused beam for upper register." },
      { title: "The Nay Nasty (Mix)", desc: "Pharyngeal 'witchy' sound to connect registers." }
    ]
  },
  {
    category: "Throat Relaxation",
    color: "text-teal-400",
    description: "Releasing tension.",
    exercises: [
      { title: "The Yawn-Sigh", desc: "Descending slide with a lowered larynx." },
      { title: "Vocal Fry Onset", desc: "Relaxing the cords with low frequency creaks." }
    ]
  },
  {
    category: "Fine Vocals Technique",
    color: "text-amber-400",
    description: "Dynamics and articulation.",
    exercises: [
      { title: "Messa di Voce", desc: "Swell from soft to loud and back on one note." },
      { title: "Vowel Morphing", desc: "Smooth transition (Ah-Eh-Ee) without changing tone." },
      { title: "The Gruppetto Turn", desc: "Rapid ornamentation around a target note." }
    ]
  },
  {
    category: "Slides",
    color: "text-pink-400",
    description: "Portamento and smooth connection.",
    exercises: [
      { title: "Semitone Micro-Slide", desc: "Precise minimal movement." },
      { title: "Whole Tone Slide", desc: "Controlled short glides." },
      { title: "Third Slide", desc: "Connecting intervals without steps." },
      { title: "Fifth Glide", desc: "Wider smooth movement." },
      { title: "Octave Portamento", desc: "Full register connection." },
      { title: "The Rollercoaster", desc: "1.5 Octave rapid ascent and descent." }
    ]
  },
  {
    category: "Expanding Range",
    color: "text-red-400",
    description: "Safely stretching high and low limits.",
    exercises: [
      { title: "Slow Siren Ascent", desc: "Careful stretching to the top." },
      { title: "Fast Siren Oscillations", desc: "Flexible elasticity work." },
      { title: "Arpeggio 1-3-5-8", desc: "Standard octave extension." },
      { title: "Arpeggio 1-3-5-8-10", desc: "Pushing beyond the octave." },
      { title: "Descending Cascade", desc: "Starting high to bring head voice down." },
      { title: "Passaggio Sustain", desc: "Holding notes in the break area." },
      { title: "Chromatic Crawl", desc: "Semitone steps to the edge of range." },
      { title: "Full Sweep", desc: "Lowest growl to highest whistle." }
    ]
  },
  {
    category: "Extra Challenges",
    color: "text-white",
    description: "Advanced stylistic workouts.",
    exercises: [
      { title: "The Omkara Stabilizer", desc: "Meditative Hindustani endurance." },
      { title: "The Alankar Accelerator", desc: "Rapid Indian pitch permutations." },
      { title: "The Mercury Belting", desc: "Queen-style high energy stamina." }
    ]
  }
];

const App: React.FC = () => {
  // State
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [currentCategory, setCurrentCategory] = useState('');
  const [songData, setSongData] = useState<SongData | null>(null);
  const [transpose, setTranspose] = useState(0); // Semitones
  
  // History State
  const [history, setHistory] = useState<SessionLog[]>([]);

  // Audio Control
  const [currentBPM, setCurrentBPM] = useState(60);
  const [metronomeEnabled, setMetronomeEnabled] = useState(true);
  const [micBoost, setMicBoost] = useState(false);

  // User Profile State
  const [userRangeMin, setUserRangeMin] = useState('C3');
  const [userRangeMax, setUserRangeMax] = useState('C4');

  // Session Control State
  const [isSessionActive, setIsSessionActive] = useState(false); // If the engine is technically running
  const [isPaused, setIsPaused] = useState(false); // If time is manually paused
  const [isReady, setIsReady] = useState(false); // For the overlay
  
  const [currentTime, setCurrentTime] = useState(0);
  const [userPitchHistory, setUserPitchHistory] = useState<{ time: number; pitch: number }[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentChord, setCurrentChord] = useState<string>('');

  // Refs for Game Loop (Source of Truth)
  const requestRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const accumulatedTimeRef = useRef<number>(0);
  const lastPitchTimeRef = useRef<number>(0);
  const lastChordIndexRef = useRef<number>(-1);
  const lastBeatRef = useRef<number>(-1);
  const playbackSpeedRef = useRef(1.0);
  const currentPitchRef = useRef<number>(-1);
  const metronomeEnabledRef = useRef(true);
  
  // Critical flags as refs to avoid closure staleness in loop
  const isSessionActiveRef = useRef(false);
  const isPausedRef = useRef(false);

  // Sync ref with state
  useEffect(() => {
    // Logic: If song is 90 BPM, and current is 90 BPM, speed is 1.0.
    // If current is 45 BPM, speed is 0.5.
    if (songData?.bpm) {
      playbackSpeedRef.current = currentBPM / songData.bpm;
    } else {
      playbackSpeedRef.current = 1.0;
    }
  }, [currentBPM, songData]);

  useEffect(() => {
    metronomeEnabledRef.current = metronomeEnabled;
  }, [metronomeEnabled]);

  // Handle Mic Boost
  useEffect(() => {
      audioEngine.setMicBoost(micBoost);
  }, [micBoost]);

  // Load preferences & History
  useEffect(() => {
    const savedMin = localStorage.getItem('userRangeMin');
    const savedMax = localStorage.getItem('userRangeMax');
    const savedHistory = localStorage.getItem('vocalHistory');
    
    if (savedMin) setUserRangeMin(savedMin);
    if (savedMax) setUserRangeMax(savedMax);
    if (savedHistory) {
        try {
            setHistory(JSON.parse(savedHistory));
        } catch (e) {
            console.error("Failed to load history", e);
        }
    }
  }, []);

  // Save preferences
  const saveRange = (min: string, max: string) => {
    setUserRangeMin(min);
    setUserRangeMax(max);
    localStorage.setItem('userRangeMin', min);
    localStorage.setItem('userRangeMax', max);
  };

  // Save History
  const saveSessionLog = (log: SessionLog) => {
      const updated = [log, ...history];
      setHistory(updated);
      localStorage.setItem('vocalHistory', JSON.stringify(updated));
  };

  // Derived song stats for visualizer with Transpose logic
  const transposedNotes = React.useMemo(() => {
    if (!songData) return [];
    return songData.notes.map(n => ({
      ...n,
      pitch: n.pitch + transpose
    }));
  }, [songData, transpose]);

  const minPitch = transposedNotes.length > 0 ? Math.min(...transposedNotes.map(n => n.pitch)) - 5 : 40;
  const maxPitch = transposedNotes.length > 0 ? Math.max(...transposedNotes.map(n => n.pitch)) + 5 : 80;

  // --- Keyboard Shortcuts ---
  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
          if (appState !== AppState.PLAYING && appState !== AppState.READY) return;
          
          if (e.code === 'Space') {
              e.preventDefault();
              handlePlayPause();
          } else if (e.code === 'ArrowRight') {
              seek(5);
          } else if (e.code === 'ArrowLeft') {
              seek(-5);
          }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appState, isPaused]);

  // --- Handlers ---

  const handleStartExercise = async (title: string, desc: string, category: string) => {
    const fullName = `${title} (${desc})`;
    setSelectedExercise(fullName);
    setCurrentCategory(category);
    setAppState(AppState.GENERATING);
    setErrorMsg(null);
    setTranspose(0);
    try {
      const data = await generateVocalExercise(fullName);
      
      // --- START BUFFER (BREATH TIME) ---
      const START_BUFFER = 4.0;
      data.notes = data.notes.map(n => ({...n, startTime: n.startTime + START_BUFFER}));
      data.chords = data.chords.map(c => ({...c, time: c.time + START_BUFFER}));

      // --- Auto Transpose Logic ---
      const minMidi = noteToMidi(userRangeMin) || 48; // Default C3
      const maxMidi = noteToMidi(userRangeMax) || 60; // Default C4
      const userCenter = (minMidi + maxMidi) / 2;

      // Calculate song range
      if (data.notes.length > 0) {
          const songPitches = data.notes.map(n => n.pitch);
          const songMin = Math.min(...songPitches);
          const songMax = Math.max(...songPitches);
          const songCenter = (songMin + songMax) / 2;

          let shift = Math.round(userCenter - songCenter);
          if (shift > 24) shift = 24;
          if (shift < -24) shift = -24;
          
          setTranspose(shift);
      }

      setSongData(data);
      setCurrentBPM(data.bpm); // Set slider to default song BPM
      setAppState(AppState.READY);
      setIsReady(true);
    } catch (e) {
      console.error(e);
      setErrorMsg("Failed to generate exercise. Please try again.");
      setAppState(AppState.IDLE);
    }
  };

  const startSession = async () => {
    try {
      await audioEngine.startMicrophone();
      // Apply existing boost state
      audioEngine.setMicBoost(micBoost);
      
      // Update Refs first (Synchronous for loop)
      isSessionActiveRef.current = true;
      isPausedRef.current = false;

      // Update State (Asynchronous, triggers render)
      setIsSessionActive(true);
      setIsPaused(false);
      setIsReady(false);
      
      lastFrameTimeRef.current = performance.now();
      accumulatedTimeRef.current = 0;
      lastChordIndexRef.current = -1;
      lastBeatRef.current = -1;
      setUserPitchHistory([]);
      
      setAppState(AppState.PLAYING);
      
      // Start loop
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      requestRef.current = requestAnimationFrame(gameLoop);
    } catch (e) {
      console.error(e);
      setErrorMsg("Microphone access denied.");
    }
  };

  const togglePause = () => {
      setIsPaused(prev => {
          const newVal = !prev;
          isPausedRef.current = newVal; // Sync ref immediately
          
          if (!newVal) {
              // Resuming
              lastFrameTimeRef.current = performance.now();
          } else {
              // Pausing
              audioEngine.stopBackingTrack();
              lastChordIndexRef.current = -1;
          }
          return newVal;
      });
  };

  const handlePlayPause = () => {
      if (appState === AppState.READY) {
          startSession();
      } else {
          togglePause();
      }
  };

  const seek = (amount: number) => {
      accumulatedTimeRef.current = Math.max(0, accumulatedTimeRef.current + amount);
      setCurrentTime(accumulatedTimeRef.current);
      // Reset chord indexing so we pick up correct chord
      lastChordIndexRef.current = -1; 
      // Reset beat to avoid spamming clicks
      if (songData) {
        const beatDuration = 60 / songData.bpm;
        lastBeatRef.current = Math.floor(accumulatedTimeRef.current / beatDuration);
      }
      audioEngine.stopBackingTrack();
  };

  const stopSession = useCallback(async () => {
    isSessionActiveRef.current = false;
    setIsSessionActive(false);
    
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    audioEngine.stopMicrophone();
    audioEngine.stopBackingTrack();
    
    setAppState(AppState.ANALYZING);
    
    if (!songData) return;

    // Calculate Stats
    let hits = 0;
    let totalSamples = 0;
    let totalDeviation = 0;

    userPitchHistory.forEach(sample => {
        // Find target note at this time in TRANSPOSED set
        const targetNote = transposedNotes.find(n => sample.time >= n.startTime && sample.time <= (n.startTime + n.duration));
        
        if (targetNote && sample.pitch > 0) {
            totalSamples++;
            const diff = sample.pitch - targetNote.pitch;
            totalDeviation += diff;
            if (Math.abs(diff) < 1.0) { // fairly lenient for demo
                hits++;
            }
        }
    });

    const accuracy = totalSamples > 0 ? (hits / totalSamples) * 100 : 0;
    const avgDev = totalSamples > 0 ? totalDeviation / totalSamples : 0;

    // --- Save to History ---
    const sessionLog: SessionLog = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        exerciseTitle: songData.title,
        category: currentCategory,
        accuracy: accuracy,
        avgDeviation: avgDev
    };
    saveSessionLog(sessionLog);

    const result = await analyzePerformance(songData, accuracy, avgDev);
    setAnalysis(result);
    setAppState(AppState.FINISHED);

  }, [songData, transposedNotes, userPitchHistory, currentCategory]);

  const gameLoop = useCallback(() => {
    if (!isSessionActiveRef.current || !songData) return;

    const now = performance.now();
    const delta = (now - lastFrameTimeRef.current) / 1000;
    lastFrameTimeRef.current = now;

    if (delta > 0.1) {
        requestRef.current = requestAnimationFrame(gameLoop);
        return;
    }

    // 1. Audio Pitch Detection
    if (now - lastPitchTimeRef.current > 40) { 
         const pitch = audioEngine.getPitch();
         currentPitchRef.current = pitch;
         setUserPitchHistory(prev => [...prev, { time: accumulatedTimeRef.current, pitch: pitch }]);
         lastPitchTimeRef.current = now;
    }

    // 2. Time Accumulation
    if (!isPausedRef.current) {
        accumulatedTimeRef.current += delta * playbackSpeedRef.current;
    }

    const elapsed = accumulatedTimeRef.current;
    setCurrentTime(elapsed);

    // 3. Metronome
    if (metronomeEnabledRef.current && !isPausedRef.current) {
         const beatDuration = 60 / songData.bpm; 
         const currentBeat = Math.floor(elapsed / beatDuration);
         
         if (currentBeat > lastBeatRef.current) {
             audioEngine.playMetronomeClick();
             lastBeatRef.current = currentBeat;
         }
    }

    // 4. Play Backing Chords
    if (!isPausedRef.current) {
        if (songData.chords) {
            const chordIndex = songData.chords.findIndex((c, i) => {
                const nextTime = songData.chords[i+1]?.time || 9999;
                return elapsed >= c.time && elapsed < nextTime;
            });

            if (chordIndex !== -1 && chordIndex !== lastChordIndexRef.current) {
                const chord = songData.chords[chordIndex];
                const realDuration = chord.duration / playbackSpeedRef.current;
                audioEngine.playChord(chord.name, realDuration);
                setCurrentChord(chord.name);
                lastChordIndexRef.current = chordIndex;
            }
        }
    }

    // 5. End condition
    const lastNote = songData.notes[songData.notes.length - 1];
    const duration = Math.max(lastNote.startTime + lastNote.duration, songData.chords?.[songData.chords.length-1]?.time || 0) + 2;
    
    if (elapsed > duration) {
        stopSession();
        return;
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  }, [songData, transposedNotes, stopSession]);


  // Clean up
  useEffect(() => {
    return () => {
        isSessionActiveRef.current = false;
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        audioEngine.stopMicrophone();
    };
  }, []);


  // --- Render Helpers ---

  const renderDashboard = () => {
      // 1. Calculate Stats
      const totalSessions = history.length;
      const totalAccuracy = history.reduce((acc, curr) => acc + curr.accuracy, 0);
      const averageAccuracy = totalSessions > 0 ? totalAccuracy / totalSessions : 0;
      
      // Determine Tier
      let tier = "Beginner";
      if (totalSessions > 10) tier = "Apprentice";
      if (totalSessions > 50) tier = "Vocalist";
      if (totalSessions > 100) tier = "Virtuoso";

      // 2. Recommendations Logic
      // Group by category average
      const categoryStats: {[key:string]: {sum: number, count: number}} = {};
      history.forEach(h => {
          if (!categoryStats[h.category]) categoryStats[h.category] = { sum: 0, count: 0 };
          categoryStats[h.category].sum += h.accuracy;
          categoryStats[h.category].count += 1;
      });

      let weakestCategory = "";
      let minAvg = 101;

      Object.keys(categoryStats).forEach(cat => {
          const avg = categoryStats[cat].sum / categoryStats[cat].count;
          if (avg < minAvg) {
              minAvg = avg;
              weakestCategory = cat;
          }
      });

      // Default recommendation if no history
      if (!weakestCategory) weakestCategory = "The Daily Dozen";

      // Find an exercise in that category
      const recCategory = EXERCISE_CATEGORIES.find(c => c.category === weakestCategory) || EXERCISE_CATEGORIES[0];
      const recExercise = recCategory.exercises[Math.floor(Math.random() * recCategory.exercises.length)];

      return (
          <div className="flex flex-col h-full max-w-5xl mx-auto p-6 animate-fade-in w-full overflow-y-auto">
              <div className="flex items-center justify-between mb-8 mt-8">
                  <h1 className="text-3xl font-black text-white tracking-tighter">PROGRESS DASHBOARD</h1>
                  <button 
                      onClick={() => setAppState(AppState.IDLE)}
                      className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm font-bold transition"
                  >
                      <HomeIcon /> LIBRARY
                  </button>
              </div>

              {/* Stats Overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                  <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl">
                      <div className="text-zinc-500 text-xs font-mono uppercase tracking-widest mb-1">Total Sessions</div>
                      <div className="text-4xl font-black text-white">{totalSessions}</div>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl">
                      <div className="text-zinc-500 text-xs font-mono uppercase tracking-widest mb-1">Avg Accuracy</div>
                      <div className={`text-4xl font-black ${averageAccuracy >= 80 ? 'text-success' : 'text-warning'}`}>
                          {averageAccuracy.toFixed(1)}%
                      </div>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl relative overflow-hidden">
                      <div className="text-zinc-500 text-xs font-mono uppercase tracking-widest mb-1">Vocal Tier</div>
                      <div className="text-4xl font-black text-secondary-accent">{tier}</div>
                      <div className="absolute -right-4 -bottom-4 opacity-10 text-9xl font-black text-white">{totalSessions}</div>
                  </div>
              </div>

              {/* Recommendation Engine */}
              <div className="bg-gradient-to-r from-zinc-900 to-zinc-800 border border-zinc-700 p-8 rounded-2xl mb-8 relative overflow-hidden">
                  <div className="relative z-10">
                    <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                        <svg className="w-5 h-5 text-primary-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                        RECOMMENDED FOCUS
                    </h3>
                    <p className="text-zinc-400 mb-6 text-sm max-w-2xl">
                        Based on your performance data, your accuracy in <span className="text-white font-bold">{weakestCategory}</span> is lower than your average. 
                        We recommend targeting this skill to balance your technique.
                    </p>
                    <button 
                        onClick={() => handleStartExercise(recExercise.title, recExercise.desc, weakestCategory)}
                        className="bg-primary-accent hover:bg-cyan-400 text-black font-bold py-3 px-8 rounded-lg transition shadow-lg hover:shadow-cyan-500/20"
                    >
                        START: {recExercise.title}
                    </button>
                  </div>
                  {/* Decorative bg */}
                  <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-primary-accent/10 to-transparent"></div>
              </div>

              {/* Recent History Chart (Simple Bar Visualization) */}
              <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl mb-8">
                  <h3 className="text-sm font-bold text-zinc-400 mb-6 uppercase tracking-widest">Performance Trend (Last 7 Sessions)</h3>
                  <div className="flex items-end gap-4 h-32 w-full">
                      {history.length === 0 && <div className="text-zinc-600 text-sm w-full text-center self-center">No data yet. Complete a session!</div>}
                      {history.slice(0, 7).reverse().map((log, i) => (
                          <div key={log.id} className="flex-1 flex flex-col items-center gap-2 group">
                              <div className="w-full bg-zinc-800 rounded-t-sm relative h-full flex items-end overflow-hidden">
                                  <div 
                                    className={`w-full transition-all duration-1000 ${log.accuracy > 80 ? 'bg-success' : log.accuracy > 60 ? 'bg-warning' : 'bg-error'}`} 
                                    style={{ height: `${log.accuracy}%` }}
                                  ></div>
                              </div>
                              <div className="text-[10px] text-zinc-500 font-mono truncate w-full text-center group-hover:text-white transition-colors">{new Date(log.timestamp).toLocaleDateString(undefined, {month:'numeric', day:'numeric'})}</div>
                          </div>
                      ))}
                  </div>
              </div>

              {/* History List */}
              <div className="space-y-4">
                  <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest">Recent Activity</h3>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                      {history.slice(0, 20).map((log, i) => (
                          <div key={log.id} className="flex items-center justify-between p-4 border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 transition">
                              <div>
                                  <div className="font-bold text-white text-sm">{log.exerciseTitle}</div>
                                  <div className="text-xs text-zinc-500">{log.category} • {new Date(log.timestamp).toLocaleDateString()}</div>
                              </div>
                              <div className="text-right">
                                  <div className={`font-mono font-bold ${log.accuracy > 80 ? 'text-success' : 'text-zinc-400'}`}>
                                      {log.accuracy.toFixed(0)}%
                                  </div>
                              </div>
                          </div>
                      ))}
                      {history.length === 0 && (
                          <div className="p-8 text-center text-zinc-600 text-sm">No history available.</div>
                      )}
                  </div>
              </div>
          </div>
      );
  };

  const renderInitialState = () => (
    <div className="flex flex-col h-full max-w-6xl mx-auto p-6 animate-fade-in w-full overflow-y-auto">
      {/* Header Section */}
      <div className="text-center space-y-4 mb-6 mt-8 relative">
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-primary-accent via-white to-secondary-accent">
          ULTRALEARNING // VOICE
        </h1>
        <p className="text-zinc-400 font-mono text-xs max-w-xl mx-auto">
          Combined Hindustani & Western Pedagogy
        </p>

        {/* Dashboard Button */}
        <div className="absolute right-0 top-0 hidden md:block">
            <button 
                onClick={() => setAppState(AppState.DASHBOARD)}
                className="flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-lg"
            >
                <ChartBarIcon /> DASHBOARD
            </button>
        </div>

        {/* Mobile Dashboard Button */}
        <div className="md:hidden flex justify-center mt-4">
             <button 
                onClick={() => setAppState(AppState.DASHBOARD)}
                className="flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white transition bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-lg"
            >
                <ChartBarIcon /> VIEW PROGRESS
            </button>
        </div>

        {/* Quick Range Config */}
        <div className="flex items-center justify-center gap-4 mt-4">
             <div className="flex items-center gap-2 bg-zinc-900/80 px-4 py-2 rounded-full border border-zinc-800">
                 <span className="text-xs text-zinc-500 font-mono">RANGE</span>
                 <input 
                    type="text" 
                    value={userRangeMin} 
                    onChange={(e) => saveRange(e.target.value.toUpperCase(), userRangeMax)}
                    className="w-8 bg-transparent text-center font-mono text-white focus:outline-none text-sm font-bold"
                 />
                 <span className="text-zinc-600">-</span>
                 <input 
                    type="text" 
                    value={userRangeMax} 
                    onChange={(e) => saveRange(userRangeMin, e.target.value.toUpperCase())}
                    className="w-8 bg-transparent text-center font-mono text-white focus:outline-none text-sm font-bold"
                 />
             </div>
        </div>
      </div>

      {/* Exercise Library Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-20">
         {EXERCISE_CATEGORIES.map((category, idx) => (
             <div key={idx} className="space-y-3">
                 <div className={`text-sm font-bold uppercase tracking-widest ${category.color} border-b border-zinc-800 pb-2 mb-4`}>
                    {category.category}
                 </div>
                 <div className="space-y-2">
                     {category.exercises.map((ex, i) => (
                         <button 
                            key={i}
                            onClick={() => handleStartExercise(ex.title, ex.desc, category.category)}
                            className="w-full text-left p-3 rounded-lg bg-zinc-900/40 border border-zinc-800/50 hover:bg-zinc-800 hover:border-zinc-600 transition group"
                         >
                            <div className="font-semibold text-zinc-200 text-sm group-hover:text-white mb-0.5">{ex.title}</div>
                            <div className="text-[10px] text-zinc-500 line-clamp-1">{ex.desc}</div>
                         </button>
                     ))}
                 </div>
             </div>
         ))}
      </div>
    </div>
  );

  const renderLoading = () => (
    <div className="flex flex-col items-center justify-center h-full space-y-6">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 border-t-2 border-l-2 border-primary-accent rounded-full animate-spin"></div>
        <div className="absolute inset-2 border-r-2 border-b-2 border-secondary-accent rounded-full animate-spin-reverse"></div>
      </div>
      <p className="text-primary-accent font-mono animate-pulse">GENERATING EXERCISE ROUTINE...</p>
      <p className="text-zinc-500 text-xs">Synthesizing Musical Pattern</p>
    </div>
  );

  const renderReadyOverlay = () => (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-zinc-900 p-8 rounded-2xl border border-zinc-800 text-center max-w-md shadow-2xl">
              <h3 className="text-2xl font-bold text-white mb-2">Ready to Train?</h3>
              <p className="text-zinc-400 mb-6 text-sm">
                  Protocol: <span className="text-primary-accent">{songData?.title}</span><br/>
                  Target: {songData?.artist}<br/>
                  <span className="text-xs text-zinc-500 mt-2 block">(Auto-transposed to your range)</span>
              </p>
              
              <div className="space-y-3">
                  <button 
                    onClick={startSession}
                    className="w-full bg-primary-accent hover:bg-cyan-400 text-black font-bold py-3 rounded-lg transition transform hover:scale-105"
                  >
                      INITIATE SESSION
                  </button>
                  <button 
                    onClick={() => setIsReady(false)}
                    className="w-full bg-transparent hover:bg-zinc-800 text-zinc-400 py-3 rounded-lg transition"
                  >
                      Cancel
                  </button>
              </div>
          </div>
      </div>
  );

  const renderSession = () => (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto p-4 gap-4 relative">
      {/* Ready Overlay */}
      {isReady && renderReadyOverlay()}

      {/* Header */}
      <div className="flex flex-wrap justify-between items-center bg-system-gray/50 p-4 rounded-lg border border-zinc-800 backdrop-blur-sm gap-4">
        <div>
           <h2 className="text-xl font-bold text-white">{songData?.title}</h2>
           <div className="flex items-center gap-2">
               <span className="text-sm text-primary-accent font-mono">GOAL: {songData?.artist}</span>
           </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-6">
           {/* Current Chord Display */}
           <div className="hidden md:flex flex-col items-end mr-4">
              <span className="text-[10px] text-zinc-500 uppercase">Chord</span>
              <span className="text-xl font-black text-secondary-accent">{currentChord || '--'}</span>
           </div>
           
           {/* Tempo Control (BPM) */}
           <div className="flex items-center gap-3 bg-black/40 px-3 py-1.5 rounded-md border border-zinc-800">
             <span className="text-xs font-mono text-zinc-500 uppercase">BPM</span>
             <input 
               type="range" 
               min="40" 
               max="200" 
               step="5" 
               value={currentBPM}
               onChange={(e) => setCurrentBPM(parseInt(e.target.value, 10))}
               className="w-32 h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-primary-accent"
             />
             <span className="text-xs font-mono font-bold w-12 text-right text-primary-accent">
               {currentBPM}
             </span>
           </div>

           {/* Key Transpose Control */}
           <div className="flex items-center gap-2 bg-black/40 px-3 py-1.5 rounded-md border border-zinc-800">
              <span className="text-xs font-mono text-zinc-500 uppercase mr-2">Key</span>
              <button 
                onClick={() => setTranspose(t => t - 1)} 
                className="p-1 hover:bg-zinc-700 rounded text-zinc-300 transition"
              >
                <MinusIcon />
              </button>
              <span className={`font-mono w-8 text-center text-sm font-bold ${transpose !== 0 ? 'text-primary-accent' : 'text-zinc-400'}`}>
                {transpose > 0 ? '+' : ''}{transpose}
              </span>
              <button 
                onClick={() => setTranspose(t => t + 1)} 
                className="p-1 hover:bg-zinc-700 rounded text-zinc-300 transition"
              >
                <PlusIcon />
              </button>
           </div>
        </div>
      </div>

      {/* Main Visualizer */}
      <div className="flex-grow min-h-0 relative">
         <PitchVisualizer
            notes={transposedNotes}
            currentTime={currentTime}
            userPitchHistory={userPitchHistory}
            isPlaying={appState === AppState.PLAYING}
            isPaused={isPaused || appState === AppState.READY}
            isWaiting={false}
            minPitch={minPitch}
            maxPitch={maxPitch}
         />
      </div>

      {/* Transport Controls */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
         
         {/* Left: Metronome & Mic Boost Toggle */}
         <div className="flex items-center gap-3 order-2 md:order-1">
            <button 
                onClick={() => setMetronomeEnabled(!metronomeEnabled)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold transition ${metronomeEnabled ? 'bg-primary-accent/20 text-primary-accent border border-primary-accent/50' : 'bg-zinc-800 text-zinc-500 border border-transparent'}`}
            >
                <div className={`w-2 h-2 rounded-full ${metronomeEnabled ? 'bg-primary-accent animate-pulse' : 'bg-zinc-600'}`}></div>
                METRONOME
            </button>

            <button 
                onClick={() => setMicBoost(!micBoost)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold transition ${micBoost ? 'bg-error/20 text-error border border-error/50' : 'bg-zinc-800 text-zinc-500 border border-transparent'}`}
                title="Use if input is too quiet"
            >
                <MicIcon />
                {micBoost ? 'BOOST ON' : 'MIC BOOST'}
            </button>
         </div>

         {/* Center: Play/Seek Controls */}
         <div className="flex items-center gap-4 order-1 md:order-2">
            <button 
               onClick={() => seek(-5)}
               className="p-3 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
               title="Rewind 5s (Left Arrow)"
            >
               <RewindIcon />
            </button>
            
            <button 
               onClick={handlePlayPause}
               className="p-4 rounded-full bg-white text-black hover:bg-zinc-200 transition transform hover:scale-105 shadow-lg"
               title={isPaused || appState === AppState.READY ? "Play (Space)" : "Pause (Space)"}
            >
               {isPaused || appState === AppState.READY ? <PlayIcon /> : <PauseIcon />}
            </button>
            
            <button 
               onClick={() => seek(5)}
               className="p-3 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
               title="Forward 5s (Right Arrow)"
            >
               <FastForwardIcon />
            </button>
         </div>

         {/* Right: End Button */}
         <div className="order-3">
             <button 
              onClick={stopSession}
              className="px-6 py-2 bg-red-600/10 hover:bg-red-600/30 text-red-500 rounded-lg text-sm font-bold border border-red-600/20 hover:border-red-600 transition"
            >
              FINISH
            </button>
         </div>
      </div>
    </div>
  );

  const renderResults = () => (
    <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto p-6 animate-fade-in-up">
       <div className="bg-system-gray border border-zinc-800 rounded-2xl p-8 w-full shadow-2xl space-y-8">
          
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-black text-white">TECHNIQUE ANALYSIS</h2>
            <p className="text-zinc-500 font-mono text-sm">{songData?.title}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="bg-black/40 p-6 rounded-xl border border-zinc-800 text-center">
                <div className="text-zinc-400 text-xs font-mono uppercase tracking-widest mb-2">Consistency</div>
                <div className={`text-4xl font-black ${analysis && analysis.accuracy > 80 ? 'text-success' : 'text-warning'}`}>
                   {analysis?.accuracy.toFixed(1)}%
                </div>
             </div>
             <div className="bg-black/40 p-6 rounded-xl border border-zinc-800 text-center">
                <div className="text-zinc-400 text-xs font-mono uppercase tracking-widest mb-2">Center Offset</div>
                <div className="text-4xl font-black text-primary-accent">
                   {analysis?.avgDeviation > 0 ? '+' : ''}{analysis?.avgDeviation.toFixed(2)}
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">SEMITONES</div>
             </div>
          </div>

          <div className="bg-zinc-900/50 p-6 rounded-xl border-l-4 border-secondary-accent">
            <h3 className="text-secondary-accent font-bold mb-2 flex items-center gap-2">
               <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" /></svg>
               PHYSIOLOGY CHECK
            </h3>
            <p className="text-zinc-300 leading-relaxed text-sm">
               {analysis?.feedback || "Processing data..."}
            </p>
          </div>

          <div className="flex gap-4 pt-4">
             <button 
               onClick={() => { setAppState(AppState.READY); setIsReady(true); }} 
               className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-3 rounded-lg transition"
             >
               REPEAT ROUTINE
             </button>
             <button 
               onClick={() => setAppState(AppState.DASHBOARD)}
               className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-3 rounded-lg transition"
             >
               VIEW PROGRESS
             </button>
             <button 
               onClick={() => { setAppState(AppState.IDLE); setSelectedExercise(''); setUserPitchHistory([]); }}
               className="flex-1 bg-white hover:bg-zinc-200 text-black font-bold py-3 rounded-lg transition"
             >
               LIBRARY
             </button>
          </div>

       </div>
    </div>
  );

  return (
    <div className="h-screen w-screen bg-system-black text-zinc-100 font-sans selection:bg-primary-accent selection:text-black flex flex-col">
      {/* Background Grid Pattern */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-20" 
           style={{ backgroundImage: 'linear-gradient(#333 1px, transparent 1px), linear-gradient(90deg, #333 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
      </div>

      <div className="relative z-10 flex-grow min-h-0 overflow-hidden">
         {errorMsg && (
           <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-error text-white px-6 py-3 rounded-full shadow-lg font-bold text-sm animate-bounce z-50">
              ERROR: {errorMsg}
           </div>
         )}

         {appState === AppState.IDLE && renderInitialState()}
         {appState === AppState.GENERATING && renderLoading()}
         {(appState === AppState.READY || appState === AppState.PLAYING) && renderSession()}
         {appState === AppState.ANALYZING && renderLoading()}
         {appState === AppState.FINISHED && renderResults()}
         {appState === AppState.DASHBOARD && renderDashboard()}
      </div>

      {/* Persistent Ad Banner */}
      <AdMobBanner />
    </div>
  );
};

export default App;