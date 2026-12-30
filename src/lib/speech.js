// Spoken output with expo-speech (the native counterpart of the browser's speechSynthesis).
// The API matches the web version, so the rest of the app does not change.
import * as Speech from "expo-speech";
import { useSyncExternalStore } from "react";

let snapshot = { speaking: false, paused: false };
const listeners = new Set();
let generation = 0;
let lastSpoken = "";
let deadline = 0; // failsafe: if the speech engine never reports the end, stop waiting after this

function emit(patch) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const speech = {
  isTalking() {
    if (!snapshot.speaking) return false;
    if (Date.now() < deadline) return true;
    Speech.stop();
    emit({ speaking: false });
    return false;
  },
  lastText: () => lastSpoken,
  speak(text, { rate = 1, interrupt = true, queue = false } = {}) {
    if (!text) return;
    if (!queue && !interrupt && snapshot.speaking) return;
    if (!queue) {
      generation += 1;
      Speech.stop();
    }
    lastSpoken = queue ? `${lastSpoken} ${text}` : text;
    const duration = (text.split(/\s+/).length / (2 * rate)) * 1000 + 4000;
    deadline = (queue ? Math.max(deadline, Date.now()) : Date.now()) + duration;
    const id = generation;
    const finish = () => {
      if (id === generation) emit({ speaking: false, paused: false });
    };
    emit({ speaking: true, paused: false });
    Speech.speak(text, {
      language: "en-US",
      rate,
      pitch: 1,
      onDone: finish,
      onStopped: finish,
      onError: finish,
    });
  },
  stop() {
    generation += 1;
    Speech.stop();
    emit({ speaking: false, paused: false });
  },
  // Native speech cannot be paused mid-sentence on every platform; these keep the API shape.
  pause() {
    emit({ paused: true });
  },
  resume() {
    emit({ paused: false });
  },
};

const SERVER_STATE = { speaking: false, paused: false };

export function useSpeechState() {
  return useSyncExternalStore(subscribe, () => snapshot, () => SERVER_STATE);
}
