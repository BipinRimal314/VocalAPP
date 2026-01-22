import React, { useRef, useEffect } from 'react';
import { Note } from '../types';

interface PitchVisualizerProps {
  notes: Note[];
  currentTime: number;
  userPitchHistory: { time: number; pitch: number }[];
  isPlaying: boolean;
  isPaused: boolean;
  isWaiting: boolean; // Kept in interface for compatibility but unused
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
  const NOTE_HEIGHT = 24; // Taller lanes
  
  // Center view logic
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

    // Clear background
    ctx.fillStyle = '#050505'; // Deep black
    ctx.fillRect(0, 0, width, height);

    // Coordinate helpers
    const pitchToY = (pitch: number) => {
      const offsetFromCenter = pitch - CENTER_PITCH;
      return height / 2 - (offsetFromCenter * NOTE_HEIGHT);
    };

    const timeToX = (time: number) => {
        const cursorX = width * 0.25; // Cursor at 25%
        return cursorX + (time - currentTime) * PIXELS_PER_SECOND;
    };

    // --- Draw Lanes (The "Instrument" Feel) ---
    // Instead of a grid, we draw subtle tracks for every semitone
    for (let p = Math.floor(minPitch - 2); p <= Math.ceil(maxPitch + 2); p++) {
       const y = pitchToY(p);
       
       // Lane Background
       ctx.fillStyle = (p % 12 === 0 || p % 12 === 5 || p % 12 === 7) ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)';
       ctx.fillRect(0, y - NOTE_HEIGHT/2, width, NOTE_HEIGHT);

       // Semitone Line
       ctx.beginPath();
       ctx.moveTo(0, y);
       ctx.lineTo(width, y);
       ctx.strokeStyle = (p % 12 === 0) ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.02)';
       ctx.lineWidth = 1;
       ctx.stroke();

       // Note Label (Subtle)
       if (p % 12 === 0) {
           ctx.fillStyle = '#52525b';
           ctx.font = '10px Inter';
           ctx.fillText(`C${Math.floor(p/12) - 1}`, 10, y + 4);
       }
    }

    // --- Draw Target Notes (The "Rails") ---
    notes.forEach(note => {
      const x = timeToX(note.startTime);
      const w = note.duration * PIXELS_PER_SECOND;
      const y = pitchToY(note.pitch);

      if (x + w > 0 && x < width) {
        const isActive = currentTime >= note.startTime && currentTime <= note.startTime + note.duration;
        
        // Draw the "Rail"
        ctx.beginPath();
        // Rounded pill shape
        ctx.roundRect(x, y - NOTE_HEIGHT/2 + 4, w, NOTE_HEIGHT - 8, 4);
        
        if (isActive) {
             ctx.fillStyle = '#0891b2'; // Cyan
             // Glow
             ctx.shadowBlur = 15;
             ctx.shadowColor = '#22d3ee';
        } else {
             ctx.fillStyle = '#1e293b'; // Slate 800
             ctx.shadowBlur = 0;
        }
        
        ctx.fill();
        ctx.shadowBlur = 0; // Reset

        // Lyric
        ctx.fillStyle = isActive ? '#fff' : '#94a3b8';
        ctx.font = isActive ? '600 14px Inter' : '500 12px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(note.lyric, x + w/2, y - NOTE_HEIGHT/2 - 8);
        ctx.textAlign = 'start';
      }
    });

    // --- Draw User Pitch Trail (The "Fluid Line") ---
    if (userPitchHistory.length > 1) {
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      
      // We render segments. If there's a gap in time or pitch, we break the line.
      let isDrawing = false;

      ctx.beginPath();
      
      for (let i = 0; i < userPitchHistory.length - 1; i++) {
        const p1 = userPitchHistory[i];
        const p2 = userPitchHistory[i+1];
        
        const x1 = timeToX(p1.time);
        const y1 = pitchToY(p1.pitch);
        const x2 = timeToX(p2.time);
        const y2 = pitchToY(p2.pitch);

        // Clip
        if (x1 < -50) continue;
        if (x1 > width + 50) break;

        // Break line if silence (pitch -1) or huge jump
        if (p1.pitch <= 0 || Math.abs(p1.pitch - p2.pitch) > 10) {
            ctx.stroke();
            ctx.beginPath();
            isDrawing = false;
            continue;
        }

        // Logic for "Locked" color
        // Check if p1 is "in tune" (within 0.2 semitones of an integer)
        const deviation = Math.abs(p1.pitch - Math.round(p1.pitch));
        const isLocked = deviation < 0.15;
        
        if (!isDrawing) {
            ctx.moveTo(x1, y1);
            isDrawing = true;
        }
        
        // Curve smoothing (Quad)
        const xc = (x1 + x2) / 2;
        const yc = (y1 + y2) / 2;
        ctx.quadraticCurveTo(x1, y1, xc, yc);
      }
      
      ctx.strokeStyle = '#facc15'; // Primary Yellow
      ctx.shadowBlur = 10;
      ctx.shadowColor = 'rgba(250, 204, 21, 0.4)';
      ctx.stroke();
      ctx.shadowBlur = 0;

      // --- Draw "The Head" (Current Pitch) ---
      const lastPoint = userPitchHistory[userPitchHistory.length - 1];
      if (lastPoint && lastPoint.pitch > 0) {
          const headX = timeToX(lastPoint.time);
          const headY = pitchToY(lastPoint.pitch);
          
          // Determine "Lock" status for the head visual
          const nearestSemitone = Math.round(lastPoint.pitch);
          const deviation = Math.abs(lastPoint.pitch - nearestSemitone);
          const isLocked = deviation < 0.15; // 15 cents

          if (headX > -50 && headX < width + 50) {
              
              // 1. Draw "Magnet" Guide if locked
              if (isLocked) {
                  const lockY = pitchToY(nearestSemitone);
                  ctx.beginPath();
                  ctx.moveTo(headX - 10, lockY);
                  ctx.lineTo(headX + 10, lockY);
                  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                  ctx.lineWidth = 1;
                  ctx.stroke();
              }

              // 2. Draw Head
              ctx.beginPath();
              ctx.arc(headX, headY, isLocked ? 6 : 4, 0, Math.PI * 2);
              
              if (isLocked) {
                  ctx.fillStyle = '#fff'; // Pure white hot center
                  ctx.shadowBlur = 20;
                  ctx.shadowColor = '#fff';
              } else {
                  ctx.fillStyle = '#facc15';
                  ctx.shadowBlur = 0;
              }
              
              ctx.fill();
              ctx.shadowBlur = 0;
          }
      }
    }

    // --- Playhead Cursor ---
    const cursorX = width * 0.25;
    
    // Gradient Line
    const grad = ctx.createLinearGradient(cursorX, 0, cursorX, height);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cursorX, 0);
    ctx.lineTo(cursorX, height);
    ctx.stroke();

  }, [notes, currentTime, userPitchHistory, minPitch, maxPitch, isPaused, isWaiting]);

  return (
    <div className="w-full h-full relative bg-black border border-zinc-900 rounded-2xl overflow-hidden shadow-2xl ring-1 ring-zinc-800">
      <canvas 
        ref={canvasRef} 
        className="w-full h-full block"
      />
      
      {/* HUD Layers */}
      <div className="absolute top-6 right-6 flex flex-col gap-1 pointer-events-none text-right">
        {isPlaying && (
           <>
             <div className="flex items-center gap-2 justify-end">
                <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                <span className="text-xs font-bold text-zinc-300 tracking-wider">LIVE INPUT</span>
             </div>
             <div className="text-[10px] text-zinc-600 font-mono">STABILIZATION: ACTIVE</div>
           </>
        )}
      </div>
    </div>
  );
};

export default PitchVisualizer;