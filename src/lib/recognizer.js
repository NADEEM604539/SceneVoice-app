// Safe wrapper around expo-speech-recognition.
// The module needs a native build. In Expo Go (or any build made without it) the import throws
// "Cannot find native module 'ExpoSpeechRecognition'". This wrapper keeps the app running and
// reports voice recognition as unavailable instead of crashing.
let native = null;
try {
  native = require("expo-speech-recognition");
} catch {
  native = null;
}

export const recognitionInstalled = !!native;

const UNAVAILABLE = {
  isRecognitionAvailable: () => false,
  requestPermissionsAsync: async () => ({ granted: false }),
  start: () => {},
  abort: () => {},
};

export const ExpoSpeechRecognitionModule = native?.ExpoSpeechRecognitionModule ?? UNAVAILABLE;

// Presence of the native module never changes while the app runs, so this hook is always
// called the same way and the rules of hooks still hold.
export function useSpeechRecognitionEvent(eventName, listener) {
  if (native) native.useSpeechRecognitionEvent(eventName, listener);
}
