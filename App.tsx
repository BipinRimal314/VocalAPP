import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SongData, AppState, AnalysisResult } from './types';
import { generateVocalExercise, analyzePerformance } from './services/geminiService';
import { audioEngine } from './services/audioEngine';
import PitchVisualizer from './components/PitchVisualizer';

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
const MicIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
  </svg>
);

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

const SparklesIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 9l2.846-.813a4.5 4.5 0 003.09-3.09L9 2.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 9l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
  </svg>
);

const App: React.FC = () => {
  // State
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [songData, setSongData] = useState<SongData | null>(null);
  const [transpose, setTranspose] = useState(0); // Semitones
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0); // 0.5 to 1.5
  
  // User Profile State
  const [userRangeMin, setUserRangeMin] = useState('C3');
  const [userRangeMax, setUserRangeMax] = useState('C4');

  // Session Control State
  const [isSessionActive, setIsSessionActive] = useState(false); // If the engine is technically running
  const [isPaused, setIsPaused] = useState(false); // If time is manually paused
  const [isReady, setIsReady] = useState(false); // For the overlay
  const [waitMode, setWaitMode] = useState(false); // "Wait for Note" mode
  const [isWaitingForNote, setIsWaitingForNote] = useState(false); // Visual feedback for wait mode
  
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
  const playbackSpeedRef = useRef(1.0);
  const currentPitchRef = useRef<number>(-1);
  
  // Critical flags as refs to avoid closure staleness in loop
  const isSessionActiveRef = useRef(false);
  const isPausedRef = useRef(false);

  // Sync ref with state
  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Load preferences
  useEffect(() => {
    const savedMin = localStorage.getItem('userRangeMin');
    const savedMax = localStorage.getItem('userRangeMax');
    if (savedMin) setUserRangeMin(savedMin);
    if (savedMax) setUserRangeMax(savedMax);
  }, []);

  // Save preferences
  const saveRange = (min: string, max: string) => {
    setUserRangeMin(min);
    setUserRangeMax(max);
    localStorage.setItem('userRangeMin', min);
    localStorage.setItem('userRangeMax', max);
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

  const handleStartExercise = async (exerciseName: string) => {
    setSelectedExercise(exerciseName);
    setAppState(AppState.GENERATING);
    setErrorMsg(null);
    setTranspose(0);
    setPlaybackSpeed(1.0);
    setWaitMode(false);
    try {
      const data = await generateVocalExercise(exerciseName);
      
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

          // Shift song center to match user center
          let shift = Math.round(userCenter - songCenter);
          // Keep it reasonable (within +/- 2 octaves)
          if (shift > 24) shift = 24;
          if (shift < -24) shift = -24;
          
          setTranspose(shift);
      }

      setSongData(data);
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

    const result = await analyzePerformance(songData, accuracy, avgDev);
    setAnalysis(result);
    setAppState(AppState.FINISHED);

  }, [songData, transposedNotes, userPitchHistory]);

  const gameLoop = useCallback(() => {
    // Check refs instead of state to avoid stale closures
    if (!isSessionActiveRef.current || !songData) return;

    const now = performance.now();
    const delta = (now - lastFrameTimeRef.current) / 1000;
    lastFrameTimeRef.current = now;

    // Guard against large deltas (e.g. switching tabs)
    if (delta > 0.1) {
        requestRef.current = requestAnimationFrame(gameLoop);
        return;
    }

    // 1. Audio Pitch Detection (Always runs, even if paused)
    if (now - lastPitchTimeRef.current > 40) { // ~25fps update
         const freq = audioEngine.getPitch();
         const midi = audioEngine.freqToMidi(freq);
         currentPitchRef.current = midi;
         
         // Only record history if pitch is valid or we want to show gaps
         setUserPitchHistory(prev => [...prev, { time: accumulatedTimeRef.current, pitch: midi }]);
         lastPitchTimeRef.current = now;
    }

    // 2. Time Accumulation Logic
    if (!isPausedRef.current) {
        let shouldAdvance = true;

        // WAIT MODE LOGIC (RELAXED - VOICE ACTIVATION)
        if (waitMode) {
             const elapsed = accumulatedTimeRef.current;
             // Check if we are inside a note
             const currentNote = transposedNotes.find(n => elapsed >= n.startTime && elapsed <= (n.startTime + n.duration));
             
             if (currentNote) {
                 // Relaxed Check: Only wait if the user is completely silent (pitch <= 0).
                 if (currentPitchRef.current <= 0) {
                     shouldAdvance = false;
                     setIsWaitingForNote(true);
                 } else {
                     setIsWaitingForNote(false);
                 }
             } else {
                 setIsWaitingForNote(false);
             }
        } else {
             setIsWaitingForNote(false);
        }

        if (shouldAdvance) {
            accumulatedTimeRef.current += delta * playbackSpeedRef.current;
        }
    }

    const elapsed = accumulatedTimeRef.current;
    setCurrentTime(elapsed);

    // 3. Play Backing Chords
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

    // 4. End condition
    const lastNote = songData.notes[songData.notes.length - 1];
    const duration = Math.max(lastNote.startTime + lastNote.duration, songData.chords?.[songData.chords.length-1]?.time || 0) + 2;
    
    if (elapsed > duration) {
        stopSession();
        return;
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  }, [songData, transposedNotes, stopSession, waitMode]);


  // Clean up
  useEffect(() => {
    return () => {
        isSessionActiveRef.current = false;
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        audioEngine.stopMicrophone();
    };
  }, []);


  // --- Render Helpers ---

  const ExerciseCard = ({ title, desc, focus, color, icon }: { title: string, desc: string, focus: string, color: string, icon: React.ReactNode }) => (
    <button 
      onClick={() => handleStartExercise(title + " " + desc)}
      className="group relative flex flex-col items-start text-left p-6 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-600 transition-all duration-300 hover:transform hover:-translate-y-1 hover:shadow-xl w-full overflow-hidden"
    >
       <div className={`absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition duration-500 ${color} scale-150 transform translate-x-4 -translate-y-4`}>
          {icon}
       </div>
       <div className="relative z-10">
         <h3 className="text-xl font-bold text-white mb-2 group-hover:text-primary-accent transition-colors">{title}</h3>
         <p className="text-zinc-400 text-sm mb-4 leading-relaxed pr-8">{desc}</p>
         <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 border border-zinc-800 px-2 py-1 rounded group-hover:border-primary-accent/50 group-hover:text-primary-accent transition-colors">
           Skill: {focus}
         </span>
       </div>
    </button>
  );

  const renderInitialState = () => (
    <div className="flex flex-col items-center justify-center h-full max-w-5xl mx-auto p-6 animate-fade-in w-full overflow-y-auto">
      <div className="text-center space-y-6 mb-8 mt-12 md:mt-0">
        <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-primary-accent via-white to-secondary-accent">
          ULTRALEARNING // VOICE
        </h1>
        <p className="text-zinc-400 font-mono text-sm max-w-xl mx-auto leading-relaxed">
          From Beginner to Freddie Mercury. <br/>
          Combining <span className="text-primary-accent">Indian Classical Intelligence</span> with <span className="text-secondary-accent">Rock Power Physiology</span>.
        </p>
      </div>

      {/* Vocal Range Profile */}
      <div className="w-full max-w-xl bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 mb-12 backdrop-blur-sm">
         <div className="flex items-center justify-between mb-4">
            <h3 className="text-white font-bold text-sm flex items-center gap-2">
               <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 text-primary-accent">
                 <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z" />
                 <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z" />
               </svg>
               VOCAL RANGE PROFILE
            </h3>
            <span className="text-[10px] text-zinc-500 uppercase">Auto-Transpose Enabled</span>
         </div>
         
         <div className="grid grid-cols-2 gap-6">
             <div className="space-y-2">
                 <label className="text-xs text-zinc-400 font-mono uppercase">Lowest Note</label>
                 <input 
                    type="text" 
                    value={userRangeMin} 
                    onChange={(e) => saveRange(e.target.value.toUpperCase(), userRangeMax)}
                    className="w-full bg-black border border-zinc-700 rounded p-2 text-center font-mono text-white focus:border-primary-accent focus:outline-none placeholder-zinc-700"
                    placeholder="e.g. C3"
                 />
             </div>
             <div className="space-y-2">
                 <label className="text-xs text-zinc-400 font-mono uppercase">Highest Note</label>
                 <input 
                    type="text" 
                    value={userRangeMax} 
                    onChange={(e) => saveRange(userRangeMin, e.target.value.toUpperCase())}
                    className="w-full bg-black border border-zinc-700 rounded p-2 text-center font-mono text-white focus:border-primary-accent focus:outline-none placeholder-zinc-700"
                    placeholder="e.g. C5"
                 />
             </div>
         </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6 w-full">
        <ExerciseCard 
          title="1. The Omkara Stabilizer" 
          desc="Fundamental Hindustani 'Swar Sadhana'. Long, steady tones on Root and 5th to master breath support and intonation." 
          focus="Foundation & Breath"
          color="text-emerald-500"
          icon={<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-24 h-24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-2h2v2zm0-4H9V8h2v4zm4 4h-2v-2h2v2zm0-4h-2V8h2v4z"/></svg>} // Abstract logic icon
        />
        <ExerciseCard 
          title="2. The Alankar Accelerator" 
          desc="Indian 'Sargam' permutations (e.g. Sa-Re-Ga, Re-Ga-Ma). Rewires the brain for absolute pitch precision and rapid agility." 
          focus="Neuro-Agility & Pitch"
          color="text-primary-accent"
          icon={<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-24 h-24"><path d="M16.05 3.029a.75.75 0 01.924.924l-3.5 17a.75.75 0 01-1.465-.302l1.69-8.196-4.654.957a.75.75 0 01-.892-.892l3.5-17a.75.75 0 011.465.302l-1.69 8.196 4.622-.999z" /></svg>}
        />
        <ExerciseCard 
          title="3. The Mercury Belting" 
          desc="Queen-style operatic power. Wide interval jumps and 'Aakar' open vowels to unlock upper chest and mixed voice." 
          focus="Power & Range"
          color="text-secondary-accent"
          icon={<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-24 h-24"><path fillRule="evenodd" d="M9 4.5a.75.75 0 01.721.544l.813 2.846a3.75 3.75 0 002.576 2.576l2.846.813a.75.75 0 010 1.442l-2.846.813a3.75 3.75 0 00-2.576 2.576l-.813 2.846a.75.75 0 01-1.442 0l-.813-2.846a3.75 3.75 0 00-2.576-2.576l-2.846-.813a.75.75 0 010-1.442l2.846-.813a3.75 3.75 0 002.576-2.576L8.279 5.044A.75.75 0 019 4.5zM18 1.5a.75.75 0 01.728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 010 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 01-1.456 0l-.258-1.036a2.625 2.625 0 00-1.91-1.91l-1.036-.258a.75.75 0 010-1.456l1.036-.258a2.625 2.625 0 001.91-1.91l.258-1.036A.75.75 0 0118 1.5z" clipRule="evenodd" /></svg>}
        />
      </div>
      
      {/* Footer Info */}
      <div className="grid grid-cols-3 gap-4 text-xs text-zinc-600 font-mono w-full max-w-lg pt-12 border-t border-zinc-900 mt-12 mx-auto text-center pb-8">
         <div>[MODE: ULTRALEARNING]</div>
         <div>[VER: 3.0.0]</div>
         <div>[AI: ACTIVE]</div>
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
      <p className="text-zinc-500 text-xs">Synthesizing Hindustani & Western Scales</p>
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
               {waitMode && <span className="text-[10px] bg-yellow-500/20 text-yellow-500 px-2 py-0.5 rounded border border-yellow-500/50">WAIT FOR VOICE</span>}
           </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-6">
           {/* Current Chord Display */}
           <div className="hidden md:flex flex-col items-end mr-4">
              <span className="text-[10px] text-zinc-500 uppercase">Chord</span>
              <span className="text-xl font-black text-secondary-accent">{currentChord || '--'}</span>
           </div>
           
           {/* Tempo Control */}
           <div className="flex items-center gap-3 bg-black/40 px-3 py-1.5 rounded-md border border-zinc-800">
             <span className="text-xs font-mono text-zinc-500 uppercase">Tempo</span>
             <input 
               type="range" 
               min="0.5" 
               max="1.5" 
               step="0.1" 
               value={playbackSpeed}
               onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
               className="w-24 h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-primary-accent"
             />
             <span className="text-xs font-mono font-bold w-8 text-right text-primary-accent">
               {playbackSpeed.toFixed(1)}x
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
            isWaiting={isWaitingForNote}
            minPitch={minPitch}
            maxPitch={maxPitch}
         />
      </div>

      {/* Transport Controls */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
         
         {/* Left: Wait Mode Toggle */}
         <div className="flex items-center gap-2 order-2 md:order-1">
            <label className="flex items-center cursor-pointer group">
                <div className="relative">
                    <input type="checkbox" className="sr-only" checked={waitMode} onChange={() => setWaitMode(!waitMode)} />
                    <div className={`block w-10 h-6 rounded-full transition ${waitMode ? 'bg-primary-accent' : 'bg-zinc-700'}`}></div>
                    <div className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition transform ${waitMode ? 'translate-x-4' : ''}`}></div>
                </div>
                <div className="ml-3 text-sm text-zinc-400 font-medium group-hover:text-white transition">Wait for Voice</div>
            </label>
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
               onClick={() => { setAppState(AppState.IDLE); setSelectedExercise(''); setUserPitchHistory([]); }}
               className="flex-1 bg-white hover:bg-zinc-200 text-black font-bold py-3 rounded-lg transition"
             >
               SELECT NEW EXERCISE
             </button>
          </div>

       </div>
    </div>
  );

  return (
    <div className="h-screen w-screen bg-system-black text-zinc-100 font-sans selection:bg-primary-accent selection:text-black">
      {/* Background Grid Pattern */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-20" 
           style={{ backgroundImage: 'linear-gradient(#333 1px, transparent 1px), linear-gradient(90deg, #333 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
      </div>

      <div className="relative z-10 h-full">
         {errorMsg && (
           <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-error text-white px-6 py-3 rounded-full shadow-lg font-bold text-sm animate-bounce">
              ERROR: {errorMsg}
           </div>
         )}

         {appState === AppState.IDLE && renderInitialState()}
         {appState === AppState.GENERATING && renderLoading()}
         {(appState === AppState.READY || appState === AppState.PLAYING) && renderSession()}
         {appState === AppState.ANALYZING && renderLoading()}
         {appState === AppState.FINISHED && renderResults()}
      </div>
    </div>
  );
};

export default App;