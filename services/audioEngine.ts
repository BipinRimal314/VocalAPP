/**
 * A lightweight audio engine for pitch detection and synthesis.
 * Uses Web Audio API.
 * 
 * V2.0: Added Physics Stabilization Chain (Median Filter + Inertial Smoothing)
 * V2.1: Added Metronome Click
 * V2.2: Added Input Gain (Mic Boost) and lowered thresholds for breathy vocals
 * V2.3: Reduced Output Volume to prevent mic bleed
 */

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphoneStream: MediaStream | null = null;
  private inputGainNode: GainNode | null = null;
  private isListening: boolean = false;
  
  // Backing Track State
  private activeOscillators: AudioNode[] = [];
  private masterGain: GainNode | null = null;
  private metronomeGain: GainNode | null = null;
  
  // Pitch Detection State
  private bufferLength: number = 2048;
  private dataArray: Float32Array = new Float32Array(this.bufferLength);
  
  // Stabilization Chain
  private pitchBuffer: number[] = []; // For median filtering (jitter removal)
  private readonly medianBufferSize = 5;
  private smoothedPitch: number = -1; // Current physics state
  private smoothingFactor = 0.15; // Lower = "Heavier" feel (0.0 - 1.0)
  
  // Config
  private silenceThreshold = 0.001; // -60dB (Lowered to catch quiet breath/hums)
  private correlationThreshold = 0.75; // More permissive for breathy/noise-heavy tones

  constructor() {
    // Lazy init in start to adhere to browser autoplay policies
  }

  async startMicrophone(): Promise<void> {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    
    // Ensure context is running
    await this.resumeContext();

    if (!this.masterGain) {
        this.masterGain = this.audioContext.createGain();
        this.masterGain.gain.value = 0.1; // Reduced from 0.3 to prevent bleed
        this.masterGain.connect(this.audioContext.destination);
    }

    if (!this.metronomeGain) {
        this.metronomeGain = this.audioContext.createGain();
        this.metronomeGain.gain.value = 0.2; // Reduced from 0.6 to prevent bleed
        this.metronomeGain.connect(this.audioContext.destination);
    }

    try {
      this.microphoneStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: false, // Turn off OS processing for raw input
          autoGainControl: false,
          noiseSuppression: false,
          latency: 0
        } as any, 
        video: false 
      });
      
      const source = this.audioContext.createMediaStreamSource(this.microphoneStream);
      
      // Input Gain Chain for Sensitivity Boost
      this.inputGainNode = this.audioContext.createGain();
      this.inputGainNode.gain.value = 1.0; // Default to normal
      
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0; // We do our own physics smoothing
      
      source.connect(this.inputGainNode);
      this.inputGainNode.connect(this.analyser);
      
      this.isListening = true;
    } catch (err) {
      console.error("Error accessing microphone:", err);
      throw err;
    }
  }

  setMicBoost(enabled: boolean) {
      if (this.inputGainNode && this.audioContext) {
          // 3x gain (~ +9.5dB) for quiet sources
          const targetGain = enabled ? 3.0 : 1.0; 
          this.inputGainNode.gain.setTargetAtTime(targetGain, this.audioContext.currentTime, 0.1);
      }
  }

  stopMicrophone() {
    this.isListening = false;
    this.stopBackingTrack();
    
    if (this.microphoneStream) {
      this.microphoneStream.getTracks().forEach(track => track.stop());
      this.microphoneStream = null;
    }
    
    if (this.inputGainNode) {
        this.inputGainNode.disconnect();
        this.inputGainNode = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
       this.audioContext.suspend();
    }
    // Reset Physics
    this.smoothedPitch = -1;
    this.pitchBuffer = [];
  }

  async resumeContext() {
     if (this.audioContext && this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
     }
  }

  // --- Metronome ---
  playMetronomeClick() {
      if (!this.audioContext || !this.metronomeGain) return;
      const now = this.audioContext.currentTime;

      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      // Sharp woodblock-like tick
      osc.type = 'square';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

      gain.gain.setValueAtTime(1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(this.metronomeGain);

      osc.start(now);
      osc.stop(now + 0.06);
  }

  // --- Backing Track Synth ---

  stopBackingTrack() {
    this.activeOscillators.forEach(node => {
        try { (node as any).stop(); } catch(e){}
        node.disconnect();
    });
    this.activeOscillators = [];
  }

  playChord(chordName: string, duration: number) {
      if (!this.audioContext || !this.masterGain) return;

      const notes = this.getNotesForChord(chordName);
      const now = this.audioContext.currentTime;

      notes.forEach((freq, index) => {
          const osc = this.audioContext!.createOscillator();
          const gain = this.audioContext!.createGain();
          
          osc.type = 'sawtooth'; // Rich harmonic content
          osc.frequency.setValueAtTime(freq, now);
          
          // Envelope: Soft attack, full sustain, long release (Pad style)
          gain.gain.setValueAtTime(0, now);
          gain.gain.exponentialRampToValueAtTime(0.05, now + 0.05); 
          gain.gain.setValueAtTime(0.05, now + duration - 0.1); 
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.5); 

          // Filter: Warm Lowpass
          const filter = this.audioContext!.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(600, now);
          filter.frequency.linearRampToValueAtTime(400, now + duration); // Slight filter movement

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain!);

          osc.start(now);
          osc.stop(now + duration + 1.0);

          this.activeOscillators.push(osc);
          this.activeOscillators.push(gain); 
          
          setTimeout(() => {
              const idx = this.activeOscillators.indexOf(osc);
              if (idx > -1) this.activeOscillators.splice(idx, 1);
          }, (duration + 1.2) * 1000);
      });
  }

  private getNotesForChord(name: string): number[] {
      const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      
      let root = '';
      let quality = '';
      
      if (name.length > 1 && (name[1] === '#' || name[1] === 'b')) {
          root = name.substring(0, 2);
          quality = name.substring(2);
      } else {
          root = name.substring(0, 1);
          quality = name.substring(1);
      }

      if (root.endsWith('b')) {
          const flatMap: {[key:string]: string} = {'Db':'C#', 'Eb':'D#', 'Gb':'F#', 'Ab':'G#', 'Bb':'A#'};
          if (flatMap[root]) root = flatMap[root];
      }

      let rootIndex = notes.indexOf(root);
      if (rootIndex === -1) return [440];

      const baseMidi = 48 + rootIndex; // C3 range

      let intervals = [0, 4, 7]; // Major
      if (quality.startsWith('m')) intervals = [0, 3, 7]; 
      if (quality.includes('7')) intervals.push(10);
      if (quality.includes('maj7')) intervals[3] = 11; 

      return intervals.map(interval => {
          const midi = baseMidi + interval;
          return 440 * Math.pow(2, (midi - 69) / 12);
      });
  }

  // --- Pitch Detection with Physics Engine ---
  getPitch(): number {
    if (!this.analyser || !this.isListening || !this.audioContext) return -1;

    this.analyser.getFloatTimeDomainData(this.dataArray);
    const sampleRate = this.audioContext.sampleRate;
    
    // 1. RMS Gate (Noise Floor)
    let rms = 0;
    for (let i = 0; i < this.bufferLength; i++) {
        rms += this.dataArray[i] * this.dataArray[i];
    }
    rms = Math.sqrt(rms / this.bufferLength);
    
    // Hard gate: If silent, reset physics and return
    if (rms < this.silenceThreshold) {
        this.pitchBuffer = []; 
        return -1; 
    }

    // 2. Autocorrelation
    const minOffset = Math.floor(sampleRate / 1200);
    const maxOffset = Math.floor(sampleRate / 70);
    let bestOffset = -1;
    let bestCorrelation = -1;
    const correlationLength = this.bufferLength - maxOffset;
    
    let currentEnergy = 0;
    for (let i = 0; i < correlationLength; i++) currentEnergy += this.dataArray[i] * this.dataArray[i];
    if (currentEnergy < 0.001) return -1;

    for (let offset = minOffset; offset <= maxOffset; offset++) {
      let correlation = 0;
      for (let i = 0; i < correlationLength; i++) {
        correlation += this.dataArray[i] * this.dataArray[i + offset];
      }
      const normalizedCorrelation = correlation / currentEnergy;
      if (normalizedCorrelation > bestCorrelation) {
        bestCorrelation = normalizedCorrelation;
        bestOffset = offset;
      }
    }

    let rawPitch = -1;
    // Lowered from 0.85 to 0.75 to accept breathy tones / hums
    if (bestCorrelation > this.correlationThreshold) { 
       rawPitch = this.freqToMidi(sampleRate / bestOffset);
    } else {
        return -1; // Unsure of pitch, treat as noise
    }

    // --- PHYSICS STABILIZATION CHAIN ---

    // 3. Median Filter (De-jitter)
    // Add to buffer
    this.pitchBuffer.push(rawPitch);
    if (this.pitchBuffer.length > this.medianBufferSize) {
        this.pitchBuffer.shift();
    }
    
    // Get median
    const sorted = [...this.pitchBuffer].sort((a, b) => a - b);
    const medianPitch = sorted[Math.floor(sorted.length / 2)];

    // 4. Inertial Smoothing (Weighted Average)
    if (this.smoothedPitch === -1) {
        this.smoothedPitch = medianPitch;
    } else {
        // If the jump is massive (> 5 semitones), snap instantly (new note), otherwise glide
        if (Math.abs(medianPitch - this.smoothedPitch) > 5) {
            this.smoothedPitch = medianPitch;
            this.pitchBuffer = []; // Reset buffer on huge jump
        } else {
            // LERP: moves 'smoothingFactor' amount towards target per frame
            this.smoothedPitch = this.smoothedPitch + (medianPitch - this.smoothedPitch) * this.smoothingFactor;
        }
    }

    return this.smoothedPitch;
  }

  freqToMidi(freq: number): number {
    if (freq <= 0) return 0;
    return 69 + 12 * Math.log2(freq / 440);
  }
}

export const audioEngine = new AudioEngine();