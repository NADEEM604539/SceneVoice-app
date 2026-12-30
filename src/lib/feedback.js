// Non-speech feedback: short tones ("earcons") and vibration.
// The tones are generated as small WAV files, so no sound files need to be bundled.
import { Audio } from "expo-av";
import { Vibration } from "react-native";

const SAMPLE_RATE = 22050;
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// Same notes as the web app's Web Audio patterns.
const PATTERNS = {
  capture: { notes: [740], duration: 0.07, gap: 0.08, volume: 0.07 },
  success: { notes: [523.25, 783.99], duration: 0.14, gap: 0.08, volume: 0.07 },
  change: { notes: [987.77], duration: 0.08, gap: 0.08, volume: 0.05 },
  error: { notes: [329.63, 246.94], duration: 0.2, gap: 0.14, volume: 0.07 },
  toggle: { notes: [880], duration: 0.05, gap: 0.08, volume: 0.05 },
};

const VIBRATIONS = { capture: 15, success: [20, 60, 20], error: [80, 50, 80], change: 25, toggle: 10 };

const uriCache = {};

function toBase64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += BASE64[(n >> 18) & 63] + BASE64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64[(n >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64[n & 63] : "=";
  }
  return out;
}

function buildWav(samples) {
  const dataLength = samples.length * 2;
  const bytes = new Uint8Array(44 + dataLength);
  const view = new DataView(bytes.buffer);
  const text = (offset, s) => [...s].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataLength, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true));
  return bytes;
}

function toneUri(kind) {
  if (uriCache[kind]) return uriCache[kind];
  const { notes, duration, gap, volume } = PATTERNS[kind];
  const attack = 0.012;
  const decay = Math.log(volume / 0.0001) / (duration - attack);
  const length = (notes.length - 1) * gap + duration + 0.05;
  const samples = new Float32Array(Math.ceil(length * SAMPLE_RATE));
  notes.forEach((frequency, index) => {
    const startSample = Math.floor(index * gap * SAMPLE_RATE);
    const count = Math.floor(duration * SAMPLE_RATE);
    for (let i = 0; i < count; i += 1) {
      const t = i / SAMPLE_RATE;
      const envelope = t < attack ? volume * (t / attack) : volume * Math.exp(-(t - attack) * decay);
      samples[startSample + i] += Math.sin(2 * Math.PI * frequency * t) * envelope;
    }
  });
  uriCache[kind] = `data:audio/wav;base64,${toBase64(buildWav(samples))}`;
  return uriCache[kind];
}

/** Call once at start-up so tones play even when the phone is on silent. */
export async function initAudio() {
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
  } catch {
    // audio is optional
  }
}

async function playTone(kind) {
  try {
    const { sound } = await Audio.Sound.createAsync({ uri: toneUri(kind) }, { shouldPlay: true });
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.didJustFinish) sound.unloadAsync().catch(() => {});
    });
  } catch {
    // audio is optional
  }
}

export function cue(kind, settings) {
  if (settings?.earcons !== false && PATTERNS[kind]) playTone(kind);
  if (settings?.haptics !== false) {
    try {
      Vibration.vibrate(VIBRATIONS[kind] ?? 10);
    } catch {
      // ignore
    }
  }
}
