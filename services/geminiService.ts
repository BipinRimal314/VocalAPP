import { GoogleGenAI, Type } from "@google/genai";
import { SongData, AnalysisResult } from "../types";

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const generateVocalExercise = async (exerciseType: string): Promise<SongData> => {
  const prompt = `
    You are an elite Vocal Architect combining Indian Classical Music (Hindustani) discipline with Freddie Mercury-style rock power.
    
    The user is engaging in "Ultralearning" to master their voice from scratch.
    
    Task: Create a highly structured, mathematical vocal exercise for: "${exerciseType}".
    
    PEDAGOGICAL STRATEGY:
    1. **If "Omkara" or "Stabilizer"**: Focus on long tones (Swar Sadhana). Use the root note (Sa) and perfect 5th (Pa). Focus on stability and breath.
    2. **If "Alankar" or "Accelerator"**: Use Indian 'Sargam' patterns (e.g., Sa-Re-Ga, Re-Ga-Ma). These are rapid permutation exercises for neurological pitch mapping and agility.
    3. **If "Mercury" or "Belting"**: Focus on wide interval jumps (octaves, 10ths), mixed voice modulations, and high energy sustain, similar to "We Are The Champions" or "Bohemian Rhapsody" warmups.

    REQUIREMENTS:
    1. **Modulation**: The pattern MUST repeat and ascend chromatically (by semitones) at least 4-6 times to cover a range.
    2. **Lyrics**: Use phonetic Indian syllables ("Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni") for agility, or Open Vowels ("Ah", "Oh") for power.
    3. **Accompaniment**: 
       - For Indian styles: Use a Drone-style accompaniment (Root + 5th held chords).
       - For Queen styles: Use rhythmic staccato chords.

    Output structured JSON matching the schema below.

    Schema:
    {
      "title": "Technical Name (e.g. Alankar #3)",
      "artist": "Focus Skill (e.g. Agility/Neuro-mapping)",
      "bpm": number (60 for sustain, 100+ for agility),
      "notes": [
        {
          "pitch": number (MIDI note, start around 48-60),
          "startTime": number (seconds),
          "duration": number (seconds),
          "lyric": "Sa"
        }
      ],
      "chords": [
        {
          "time": number,
          "name": "Chord Name (e.g. C5, G)",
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
    // Fallback: Basic Sargam Alankar (Sa Re Ga, Re Ga Ma...)
    return {
      title: "Sargam Alankar 1 (Offline)",
      artist: "Neuro-Agility",
      bpm: 90,
      notes: [
        // Sa Re Ga (C D E)
        { pitch: 60, startTime: 0, duration: 0.5, lyric: "Sa" },
        { pitch: 62, startTime: 0.5, duration: 0.5, lyric: "Re" },
        { pitch: 64, startTime: 1.0, duration: 1.0, lyric: "Ga" },
        // Re Ga Ma (D E F)
        { pitch: 62, startTime: 2.0, duration: 0.5, lyric: "Re" },
        { pitch: 64, startTime: 2.5, duration: 0.5, lyric: "Ga" },
        { pitch: 65, startTime: 3.0, duration: 1.0, lyric: "Ma" },
        // Ga Ma Pa (E F G)
        { pitch: 64, startTime: 4.0, duration: 0.5, lyric: "Ga" },
        { pitch: 65, startTime: 4.5, duration: 0.5, lyric: "Ma" },
        { pitch: 67, startTime: 5.0, duration: 1.0, lyric: "Pa" },
        // Descend: Pa Ma Ga
        { pitch: 67, startTime: 6.0, duration: 0.5, lyric: "Pa" },
        { pitch: 65, startTime: 6.5, duration: 0.5, lyric: "Ma" },
        { pitch: 64, startTime: 7.0, duration: 1.0, lyric: "Ga" },
      ],
      chords: [
        { time: 0, name: "C", duration: 8 },
      ]
    };
  }
};

export const analyzePerformance = async (song: SongData, userAccuracy: number, avgDeviation: number): Promise<AnalysisResult> => {
  const prompt = `
    You are Freddie Mercury's vocal coach.
    Exercise: "${song.title}".
    Stats: Accuracy ${userAccuracy.toFixed(1)}%, Pitch Shift ${avgDeviation.toFixed(2)} semitones.

    Provide strict but encouraging feedback.
    - If accuracy is high (>85%): Praise their "Solid Pitch" and focus on tone color.
    - If accuracy is low: Focus on "Deep Listening" and "Aakar" (opening the mouth).
    - If sharp: "Relax the jaw, drop the larynx."
    - If flat: "More energy, support from the diaphragm."

    Keep it under 2 sentences.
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

    const text = response.text || "Keep practicing open throat technique!";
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
      feedback: "Maintain the 'Sa' stability. Pitch is king."
    };
  }
};