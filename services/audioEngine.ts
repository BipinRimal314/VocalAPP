/**
 * A lightweight audio engine for pitch detection and synthesis.
 * Uses Web Audio API.
 */

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphoneStream: MediaStream | null = null;
  private isListening: boolean = false;
  
  // Backing Track State
  private activeOscillators: AudioNode[] = [];
  private masterGain: GainNode | null = null;
  
  // Buffer for pitch detection
  private bufferLength: number = 2048;
  private dataArray: Float32Array = new Float32Array(this.bufferLength);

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
        this.masterGain.gain.value = 0.3; // Lower volume for backing track
        this.masterGain.connect(this.audioContext.destination);
    }

    try {
      // Fix: Cast audio constraints to any because 'latency' is not always in the TS definition for MediaTrackConstraints
      this.microphoneStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
          latency: 0
        } as any, 
        video: false 
      });
      const source = this.audioContext.createMediaStreamSource(this.microphoneStream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      // Decouple analysis from hardware sample rate if possible, 
      // but Web Audio usually forces hardware rate (often 44.1k or 48k).
      source.connect(this.analyser);
      this.isListening = true;
    } catch (err) {
      console.error("Error accessing microphone:", err);
      throw err;
    }
  }

  stopMicrophone() {
    this.isListening = false;
    this.stopBackingTrack(); // Ensure music stops
    
    if (this.microphoneStream) {
      this.microphoneStream.getTracks().forEach(track => track.stop());
      this.microphoneStream = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
       this.audioContext.suspend();
    }
  }

  async resumeContext() {
     if (this.audioContext && this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
     }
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
          
          // Use sawtooth for a synth-pad sound, filtered
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);
          
          // Envelope
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.05, now + 0.1); // Attack
          gain.gain.setValueAtTime(0.05, now + duration - 0.1); // Sustain
          gain.gain.linearRampToValueAtTime(0, now + duration); // Release

          // Low pass filter to make it warm, not harsh
          const filter = this.audioContext!.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 800;

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain!);

          osc.start(now);
          osc.stop(now + duration + 0.1);

          this.activeOscillators.push(osc);
          this.activeOscillators.push(gain); // Keep ref to disconnect if needed
          
          // Cleanup
          setTimeout(() => {
              const idx = this.activeOscillators.indexOf(osc);
              if (idx > -1) this.activeOscillators.splice(idx, 1);
          }, (duration + 0.2) * 1000);
      });
  }

  private getNotesForChord(name: string): number[] {
      // Basic parser for roots and qualities
      // E.g. "C", "Am", "G7", "F#m"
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

      // Normalize flats to sharps
      if (root.endsWith('b')) {
          const flatMap: {[key:string]: string} = {'Db':'C#', 'Eb':'D#', 'Gb':'F#', 'Ab':'G#', 'Bb':'A#'};
          if (flatMap[root]) root = flatMap[root];
      }

      let rootIndex = notes.indexOf(root);
      if (rootIndex === -1) return [440]; // Fallback

      // Base MIDI for octave 3 (roughly center of keyboard accompaniment)
      // C3 = 48
      const baseMidi = 48 + rootIndex; 

      let intervals = [0, 4, 7]; // Major default
      
      if (quality.startsWith('m')) {
          intervals = [0, 3, 7]; // Minor
      } 
      if (quality.includes('7')) {
          intervals.push(10); // Dominant 7
      }
      if (quality.includes('maj7')) {
          intervals[3] = 11; // Maj 7
      }

      return intervals.map(interval => {
          const midi = baseMidi + interval;
          return 440 * Math.pow(2, (midi - 69) / 12);
      });
  }

  // --- Pitch Detection ---
  getPitch(): number {
    if (!this.analyser || !this.isListening || !this.audioContext) return -1;

    this.analyser.getFloatTimeDomainData(this.dataArray);
    const sampleRate = this.audioContext.sampleRate;
    
    // 1. RMS Threshold
    let rms = 0;
    for (let i = 0; i < this.bufferLength; i++) {
        rms += this.dataArray[i] * this.dataArray[i];
    }
    rms = Math.sqrt(rms / this.bufferLength);
    if (rms < 0.02) return -1; 

    // 2. Autocorrelation (optimized for voice range)
    const minOffset = Math.floor(sampleRate / 1200);
    const maxOffset = Math.floor(sampleRate / 70);

    let bestOffset = -1;
    let bestCorrelation = -1;
    
    const correlationLength = this.bufferLength - maxOffset;
    
    let currentEnergy = 0;
    for (let i = 0; i < correlationLength; i++) {
        currentEnergy += this.dataArray[i] * this.dataArray[i];
    }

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

    if (bestCorrelation > 0.6) {
       return sampleRate / bestOffset;
    }

    return -1;
  }

  freqToMidi(freq: number): number {
    if (freq <= 0) return 0;
    return 69 + 12 * Math.log2(freq / 440);
  }

  playTone(midiNote: number, duration: number) {
    // Legacy guide tone if needed, currently unused in favor of backing track
    if (!this.audioContext) return;
  }
}

export const audioEngine = new AudioEngine();