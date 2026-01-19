import React, { useRef, useEffect } from 'react';
import { Note } from '../types';

interface PitchVisualizerProps {
  notes: Note[];
  currentTime: number;
  userPitchHistory: { time: number; pitch: number }[];
  isPlaying: boolean;
  isPaused: boolean;
  isWaiting: boolean;
  minPitch: number;
  maxPitch: number;
}

const PitchVisualizer: React.FC<PitchVisualizerProps> = ({ 
  notes, 
  currentTime, 
  userPitchHistory, 
  isPlaying,
  isPaused,
  isWaiting,
  minPitch,
  maxPitch
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Visual config
  const SECONDS_ON_SCREEN = 5;
  const PIXELS_PER_SECOND = 150;
  const NOTE_HEIGHT = 20; // px
  
  // Calculate range to center view
  const PITCH_RANGE = Math.max(24, maxPitch - minPitch + 10);
  const CENTER_PITCH = (minPitch + maxPitch) / 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle High DPI
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Clear
    ctx.fillStyle = '#0a0a0b'; // system-black
    ctx.fillRect(0, 0, width, height);

    // Coordinate helpers
    const pitchToY = (pitch: number) => {
      const offsetFromCenter = pitch - CENTER_PITCH;
      return height / 2 - (offsetFromCenter * NOTE_HEIGHT);
    };

    const timeToX = (time: number) => {
        // Current time is at 20% of the screen width (cursor)
        const cursorX = width * 0.2;
        return cursorX + (time - currentTime) * PIXELS_PER_SECOND;
    };

    // --- Draw Grid ---
    for (let p = Math.floor(minPitch - 5); p <= Math.ceil(maxPitch + 5); p++) {
       const y = pitchToY(p);
       ctx.beginPath();
       ctx.moveTo(0, y);
       ctx.lineTo(width, y);
       
       if (p % 12 === 0) { // C notes
           ctx.strokeStyle = '#27272a';
           ctx.lineWidth = 2;
       } else {
           ctx.strokeStyle = '#18181b';
           ctx.lineWidth = 1;
       }
       ctx.stroke();

       if (p % 12 === 0) {
           ctx.fillStyle = '#52525b';
           ctx.font = '10px JetBrains Mono';
           ctx.fillText(`C${Math.floor(p/12) - 1}`, 5, y - 2);
       }
    }

    // --- Draw Target Notes ---
    notes.forEach(note => {
      const x = timeToX(note.startTime);
      const w = note.duration * PIXELS_PER_SECOND;
      const y = pitchToY(note.pitch);

      // Only draw if visible
      if (x + w > 0 && x < width) {
        // Highlight active note
        const isActive = currentTime >= note.startTime && currentTime <= note.startTime + note.duration;
        
        const grad = ctx.createLinearGradient(x, y, x + w, y);
        if (isActive && isWaiting) {
             grad.addColorStop(0, '#f59e0b'); // Warning amber (waiting)
             grad.addColorStop(1, '#fbbf24');
        } else if (isActive) {
             grad.addColorStop(0, '#06b6d4'); // Active Cyan
             grad.addColorStop(1, '#67e8f9');
        } else {
             grad.addColorStop(0, '#0e7490'); // Darker Cyan
             grad.addColorStop(1, '#06b6d4');
        }
        
        ctx.fillStyle = grad;
        // Rounded rect
        ctx.beginPath();
        ctx.roundRect(x, y - NOTE_HEIGHT/2 + 2, w, NOTE_HEIGHT - 4, 4);
        ctx.fill();

        // Lyric
        ctx.fillStyle = '#e4e4e7';
        ctx.font = isActive ? 'bold 16px Inter' : 'bold 14px Inter';
        ctx.fillText(note.lyric, x + 5, y - NOTE_HEIGHT/2 - 5);
      }
    });

    // --- Draw User Pitch Trail ---
    if (userPitchHistory.length > 1) {
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // Use a distinct, bright color for user voice
      ctx.strokeStyle = '#facc15'; // Yellow-400 (bright yellow)
      
      let started = false;
      let pathStarted = false;

      // Optimize loop: start from index that might be on screen
      // Assuming sorted by time.
      // We want time > currentTime - (0.2 * width / PPS) - buffer
      // It's safer to just loop all for now unless huge history.
      
      for (let i = 0; i < userPitchHistory.length; i++) {
        const point = userPitchHistory[i];
        const x = timeToX(point.time);
        
        // Skip points far off screen to the left, but keep one for line connection
        if (x < -100) continue;
        // Stop if off screen to the right
        if (x > width + 100) break;

        const y = pitchToY(point.pitch);

        // Gap detection (if pitch is 0 or silence)
        if (point.pitch <= 0) {
            if (pathStarted) {
                ctx.stroke();
                pathStarted = false;
            }
            started = false;
            continue;
        }

        if (!started) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          started = true;
          pathStarted = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      if (pathStarted) ctx.stroke();

      // --- Draw Current Pitch Indicator (Head) ---
      const lastPoint = userPitchHistory[userPitchHistory.length - 1];
      if (lastPoint && lastPoint.pitch > 0) {
          const headX = timeToX(lastPoint.time);
          const headY = pitchToY(lastPoint.pitch);
          
          if (headX > -50 && headX < width + 50) {
              ctx.beginPath();
              ctx.arc(headX, headY, 6, 0, Math.PI * 2);
              ctx.fillStyle = '#fef08a'; // Yellow-200
              ctx.fill();
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 2;
              ctx.stroke();
          }
      }
    }

    // --- Playhead Cursor ---
    const cursorX = width * 0.2;
    ctx.strokeStyle = isWaiting ? '#f59e0b' : '#ffffff';
    ctx.lineWidth = isWaiting ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cursorX, 0);
    ctx.lineTo(cursorX, height);
    ctx.stroke();

    // Glow effect
    ctx.shadowBlur = 15;
    ctx.shadowColor = isWaiting ? '#f59e0b' : '#ffffff';
    ctx.stroke();
    ctx.shadowBlur = 0;
    
    // Status Text
    if (isWaiting) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 24px JetBrains Mono';
        ctx.textAlign = 'center';
        ctx.fillText("SING TO PLAY", width/2, height/2);
        ctx.textAlign = 'start'; // reset
    }

    if (isPaused && !isWaiting) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0,0,width,height);
        
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px JetBrains Mono';
        ctx.textAlign = 'center';
        ctx.fillText("PAUSED", width/2, height/2);
        ctx.textAlign = 'start';
    }

  }, [notes, currentTime, userPitchHistory, minPitch, maxPitch, isPaused, isWaiting]);

  return (
    <div className="w-full h-full relative bg-system-black border border-system-gray rounded-lg overflow-hidden shadow-2xl">
      <canvas 
        ref={canvasRef} 
        className="w-full h-full block"
      />
      {/* Legend / Status */}
      <div className="absolute top-4 right-4 flex flex-col gap-2 pointer-events-none">
        <div className="text-xs font-mono text-zinc-500">VIZ_ENGINE_V1 // {isPlaying ? 'LIVE' : 'STANDBY'}</div>
        {isPlaying && (
           <div className="flex items-center gap-2 justify-end">
              <span className="text-[10px] text-yellow-400 font-bold uppercase tracking-wider">Mic Input</span>
              <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse"></div>
           </div>
        )}
      </div>
    </div>
  );
};

export default PitchVisualizer;