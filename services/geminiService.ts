import { GoogleGenAI, Type } from "@google/genai";
import { SongData, AnalysisResult } from "../types";

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const generateVocalExercise = async (exerciseType: string): Promise<SongData> => {
  const prompt = `
    You are an elite Vocal Architect combining Indian Classical Music (Hindustani) discipline with Western Pedagogy.
    
    The user is engaging in "Ultralearning" to master their voice.
    
    Task: Create a highly structured, mathematical vocal exercise for: "${exerciseType}".
    
    PEDAGOGY ENGINE (Analyze the title to determine musical structure):
    
    1. **If "Basic", "Stabilizer", or "Breath"**: Use long tones (Swar Sadhana). Root (Sa), 3rd (Ga), 5th (Pa). Focus on stability.
    2. **If "Lip Trills" or "Siren"**: Use Arpeggios (1-3-5-8-5-3-1) or Glides. The goal is consistent airflow. Use lyrics "Brrr".
    3. **If "Resonance" or "Nasal"**: Use humming ("Mmm", "Ng") or specific vowels ("Ah" for Chest, "Ee" for Head, "Nay" for Mix).
    4. **If "Relaxation" or "Cool Down"**: Use descending scales or slides (High to Low). Small intervals.
    5. **If "Fine Technique", "Agility", or "Turn"**: Use rapid neighbor tones, turns, or Indian "Alankars" (pattern permutations).
    6. **If "Slide" or "Portamento"**: SIMULATE a slide by using a rapid Chromatic Scale (semitones) between the start and end note. 
    7. **If "Range", "Expanding", or "Leap"**: Use wide intervals (Octaves, 1.5 Octaves) and Sirens.
    8. **If "Mercury" or "Belting"**: High energy, open vowels, sustained high notes.
    9. **If "Staccato" or "Bounce"**: Use SHORT, detached notes (0.2s duration) with silence in between. Focus on diaphragm onset.
    10. **If "Minor"**: Use Natural Minor or Harmonic Minor scales/arpeggios.
    11. **If "Interval"**: Use specific interval jumps (e.g. 1-3, 1-4, 1-5 patterns) for ear training.

    REQUIREMENTS:
    1. **Duration**: The generated JSON MUST result in an exercise that is at least 40-50 seconds long.
    2. **Modulation**: The pattern MUST repeat and ascend chromatically (by semitones) at least 6-8 times to cover a wide range (e.g. C3 up to G4 or higher).
    3. **Lyrics**: Use phonetic syllables appropriate for the exercise (e.g., "Sa", "Brrr", "Mum", "Ah", "Nay", "Ha" for staccato).
    4. **Accompaniment**: 
       - Hindustani/Meditative: Drone (Root+5th).
       - Western/Technical: Piano chords.

    Output structured JSON matching the schema below.

    Schema:
    {
      "title": "Technical Name",
      "artist": "Focus Skill",
      "bpm": number (e.g., 60 for sustain, 120 for agility),
      "notes": [
        {
          "pitch": number (MIDI note),
          "startTime": number (seconds),
          "duration": number (seconds),
          "lyric": "Sa"
        }
      ],
      "chords": [
        {
          "time": number,
          "name": "Chord Name (e.g. C5, G, Cm)",
          "duration": number
        }
      ]
    }
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            artist: { type: Type.STRING },
            bpm: { type: Type.NUMBER },
            notes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pitch: { type: Type.NUMBER },
                  startTime: { type: Type.NUMBER },
                  duration: { type: Type.NUMBER },
                  lyric: { type: Type.STRING },
                },
                required: ["pitch", "startTime", "duration", "lyric"]
              }
            },
            chords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  time: { type: Type.NUMBER },
                  name: { type: Type.STRING },
                  duration: { type: Type.NUMBER }
                },
                required: ["time", "name", "duration"]
              }
            }
          },
          required: ["title", "artist", "bpm", "notes", "chords"]
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as SongData;
    } else {
      throw new Error("Empty response from Gemini");
    }
  } catch (error) {
    console.error("Gemini Generation Error:", error);
    // Fallback
    return {
      title: "Connection Error",
      artist: "System",
      bpm: 60,
      notes: [],
      chords: []
    };
  }
};

export const analyzePerformance = async (song: SongData, userAccuracy: number, avgDeviation: number): Promise<AnalysisResult> => {
  const prompt = `
    You are an AI Vocal Coach with the standards of Steve Jobs.
    Exercise: "${song.title}".
    Stats: Accuracy ${userAccuracy.toFixed(1)}%, Pitch Shift ${avgDeviation.toFixed(2)} semitones.

    Rules for feedback:
    1. Be concise. Max 10 words.
    2. Focus on CAUSE, not symptom.
    3. No fake positivity ("Great job!"). Only facts.
    4. Use words like: "Stabilize", "Settle", "Breath", "Support", "Resonance".

    Examples:
    - "Too sharp. Drop your larynx."
    - "Pitch locked. Sustain quality solid."
    - "Wobbly tail. Engage diaphragm."

    Output JSON: { "feedback": "string" }
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
         responseSchema: {
          type: Type.OBJECT,
          properties: {
            feedback: { type: Type.STRING }
          }
        }
      }
    });

    const text = response.text || "Feedback unavailable.";
    const feedbackData = JSON.parse(text);

    return {
      accuracy: userAccuracy,
      avgDeviation: avgDeviation,
      streak: Math.floor(userAccuracy / 10),
      feedback: feedbackData.feedback
    };

  } catch (error) {
    return {
      accuracy: userAccuracy,
      avgDeviation: avgDeviation,
      streak: 0,
      feedback: "Stabilize breath pressure."
    };
  }
};