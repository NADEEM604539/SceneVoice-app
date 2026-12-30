// The whole SceneVoice experience: start, spoken setup, and the main screen.
// Native port of the web SceneApp. The logic, wording and commands match the web version.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCameraPermissions } from "expo-camera";
import { AudioLines, CircleHelp, Mic, MicOff, Moon, Radio, RotateCcw, ScanEye, ScanText, Settings2, Square, Sun } from "lucide-react-native";
import { effectiveRate, getProfile, observe, resetProfile } from "../lib/adaptive";
import { analyze, fetchHealth, sendFeedback } from "../lib/api";
import { cue } from "../lib/feedback";
import { captureFrame } from "../lib/image";
import { composeChange, composeNarration, countNarration, locateNarration, readTextNarration, safetyNarration } from "../lib/narration";
import { getSettings, updateSettings, useSettings } from "../lib/settings";
import { speech, useSpeechState } from "../lib/speech";
import { useVoice } from "../lib/useVoice";
import { SETUP_STEPS, parseAnswer, parseCommand, parseFind, soundsLikeAttempt } from "../lib/words";
import { FONT, THEMES } from "../theme";
import CameraView from "./CameraView";
import VoiceOrb from "./VoiceOrb";

const GREETING = "Welcome to SceneVoice. Tap anywhere on the screen to begin.";
const INTRO =
  "Welcome to SceneVoice. I tell you what your camera sees. I can make mistakes, and I do not replace your cane or guide dog. If your browser asks for the microphone or camera, choose Allow. Let us set up with four short questions. Answer by speaking after the beep. ";
const HELP_OFF =
  "Voice control is off. Say start to turn it on. Then say: describe, read text, repeat, or stop. Say shutdown to turn it off.";
const HELP_ON =
  "Voice control is on. Point your camera ahead and say describe. You can also say where is and an object, how many, is it safe, read text, repeat, stop, live on, settings, or shutdown. Say more commands to hear the rest.";
const HELP_MORE =
  "More commands: where is and an object, for example where is the chair. How many, to count objects. Is it safe, to check for vehicles near you. Live off, faster, slower, more detail, less detail, switch camera, light mode, dark mode, helpful, not helpful, and reset learning.";
const VALID = "Say describe, read text, repeat, stop, or help.";
const CAMERA_ERRORS = {
  blocked: "The camera is blocked. Allow the camera for SceneVoice in your phone settings, then say describe.",
  missing: "I cannot find a camera. Check the camera, then say describe.",
};
const LIVE_RECENT_MS = 8000;

const clock = () => Date.now();

function voiceRate(s) {
  return s.adaptive ? effectiveRate(s.rate) : s.rate;
}

function makeStyles(c) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    pad: { paddingHorizontal: 16 },
    center: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 24, paddingHorizontal: 20 },
    // Start
    startFill: { flex: 1, alignItems: "center", justifyContent: "center", gap: 24, margin: 16, borderRadius: 32, padding: 20 },
    startTitle: { fontFamily: FONT.bold, fontSize: 56, color: c.fg, textAlign: "center" },
    startSub: { fontFamily: FONT.bold, fontSize: 24, color: c.sun, textAlign: "center" },
    // Setup
    count: { fontFamily: FONT.bold, color: c.soft, fontSize: 18 },
    question: { fontFamily: FONT.bold, color: c.fg, fontSize: 30, textAlign: "center", lineHeight: 38, maxWidth: 420 },
    choices: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 },
    choice: {
      minWidth: 150,
      minHeight: 88,
      paddingHorizontal: 32,
      borderWidth: 3,
      borderColor: c.sun,
      borderRadius: 24,
      backgroundColor: c.panel,
      alignItems: "center",
      justifyContent: "center",
    },
    choiceText: { fontFamily: FONT.bold, fontSize: 28, color: c.fg },
    hint: { fontFamily: FONT.regular, color: c.soft, fontSize: 18, textAlign: "center", lineHeight: 26 },
    // Home
    bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8, flexWrap: "wrap" },
    brand: { flex: 1, fontFamily: FONT.bold, fontSize: 26, color: c.fg, minWidth: 120 },
    offline: { fontFamily: FONT.bold, color: c.coral, fontSize: 16 },
    pillButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 48,
      paddingHorizontal: 16,
      borderWidth: 2,
      borderColor: c.line,
      borderRadius: 999,
      backgroundColor: c.bg,
    },
    pillText: { fontFamily: FONT.bold, fontSize: 17, color: c.fg },
    cameraWrap: { height: 320, marginTop: 12 },
    voice: {
      alignItems: "center",
      gap: 10,
      marginTop: 14,
      padding: 20,
      borderWidth: 3,
      borderColor: c.line,
      borderRadius: 28,
      backgroundColor: c.panel,
    },
    voiceOn: { borderColor: c.sun },
    voiceTitle: { fontFamily: FONT.bold, fontSize: 30, color: c.fg, textAlign: "center", lineHeight: 36 },
    caption: {
      alignSelf: "stretch",
      maxHeight: 160,
      borderTopWidth: 2,
      borderTopColor: c.line,
      paddingTop: 12,
      fontFamily: FONT.regular,
      fontSize: 22,
      lineHeight: 32,
      color: c.fg,
    },
    grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12, marginTop: 14, marginBottom: 32 },
    action: {
      width: "48%",
      minHeight: 84,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 3,
      borderColor: c.line,
      borderRadius: 24,
      backgroundColor: c.panel,
    },
    actionPrimary: { backgroundColor: c.sun, borderColor: c.sun },
    actionText: { fontFamily: FONT.bold, fontSize: 20, color: c.fg, textAlign: "center" },
    actionTextPrimary: { color: c.ink },
    pressed: { backgroundColor: c.sun, borderColor: c.sun, transform: [{ scale: 0.96 }] },
    pressedText: { color: c.ink },
  });
}

export default function SceneApp() {
  const settings = useSettings();
  const { speaking } = useSpeechState();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const colors = THEMES[settings.theme] || THEMES.light;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const wide = width >= 900;

  const [permission, requestPermission] = useCameraPermissions();

  const [phase, setPhase] = useState("start"); // start | setup | main
  const [step, setStep] = useState(0);
  const [active, setActive] = useState(false); // voice control, turned on by the wake word
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [camera, setCamera] = useState("idle");
  const [shot, setShot] = useState(null);
  const [online, setOnline] = useState(null);
  const [facing, setFacing] = useState("back");
  const [pressedId, setPressedId] = useState(null);

  // Speech events arrive outside React's render cycle, so they read refs, not state.
  const phaseRef = useRef("start");
  const stepRef = useRef(0);
  const activeRef = useRef(false);
  const cameraRef = useRef(null);
  const cameraReadyRef = useRef(false);
  const facingRef = useRef("back");
  const cameraErrorRef = useRef("");
  const abortRef = useRef(null);
  const resultRef = useRef(null);
  const resultAtRef = useRef(null);
  const lastRef = useRef("");
  const shotTimer = useRef(null);

  const goTo = (next) => {
    phaseRef.current = next;
    setPhase(next);
  };
  const setVoiceControl = (on) => {
    activeRef.current = on;
    setActive(on);
  };

  const say = useCallback((text, { remember = true, interrupt = true, queue = false } = {}) => {
    const s = getSettings();
    setCaption(text);
    if (remember) lastRef.current = text;
    speech.speak(text, { rate: voiceRate(s), interrupt, queue });
  }, []);

  const learnFrom = (signal, extra = {}) => {
    const s = getSettings();
    if (!s.adaptive) return;
    const sinceResultMs = resultAtRef.current == null ? null : clock() - resultAtRef.current;
    const message = observe(signal, { sinceResultMs, rate: voiceRate(s), ...extra });
    if (message) say(`${message} Say reset learning to undo.`, { queue: true, remember: false });
  };

  // ---- Camera ------------------------------------------------------------------

  const startCamera = useCallback(async () => {
    const fail = (kind) => {
      cameraErrorRef.current = kind;
      cameraReadyRef.current = false;
      setCamera("error");
      say(CAMERA_ERRORS[kind], { queue: true, remember: false });
    };
    setCamera("starting");
    let granted = permission?.granted;
    if (!granted) {
      const response = await requestPermission();
      granted = response?.granted;
    }
    if (!granted) return fail("blocked");
    cameraErrorRef.current = "";
  }, [permission, requestPermission, say]);

  const onCameraReady = useCallback(() => {
    cameraReadyRef.current = true;
    cameraErrorRef.current = "";
    setCamera("ready");
  }, []);

  // Start the camera once each time the main screen opens. Depending on startCamera itself would
  // re-run the permission request whenever the permission object changes, which can loop after a denial.
  const startCameraRef = useRef(startCamera);
  startCameraRef.current = startCamera;
  useEffect(() => {
    if (phase === "main") startCameraRef.current();
  }, [phase]);

  // ---- Actions -----------------------------------------------------------------

  const clearShot = () => {
    clearTimeout(shotTimer.current);
    setShot(null);
  };

  const scan = async (tasks, compose) => {
    const s = getSettings();
    if (abortRef.current) {
      say("I am still looking. Please wait, or say stop.", { remember: false });
      return;
    }
    // Do not refuse just because the ready event has not arrived: try the shot, and report the real error.
    if (!cameraReadyRef.current && cameraErrorRef.current) {
      cue("error", s);
      startCamera();
      return;
    }
    // The preview must report ready before a picture is requested, otherwise takePicture is rejected.
    const waitForCamera = async (ms = 5000) => {
      const end = Date.now() + ms;
      while (!cameraReadyRef.current && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 100));
      return cameraReadyRef.current;
    };
    await waitForCamera();
    const capture = await captureFrame(cameraRef);
    if (!capture.image) {
      cue("error", s);
      say(`The camera could not take a picture. ${capture.error} Say describe to try again.`);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setLive(false);
    clearShot();
    cue("capture", s);
    say("Looking. Hold the camera still.", { remember: false });
    try {
      const data = await analyze({ image: capture.image, tasks, signal: controller.signal });
      if (controller.signal.aborted) return;
      const result = {
        scanId: data.scan_id,
        objects: Array.isArray(data.objects) ? data.objects : [],
        text: Array.isArray(data.text) ? data.text : [],
        description: typeof data.description === "string" ? data.description : "",
        source: data.description_source,
        frame: data.frame ?? capture.frame,
      };
      resultRef.current = result;
      setShot({ url: capture.image, ...result });
      shotTimer.current = setTimeout(() => setShot(null), 15000);
      cue("success", s);
      say(compose(result));
      resultAtRef.current = clock();
      learnFrom("scan");
    } catch (error) {
      if (controller.signal.aborted) return;
      cue("error", s);
      say(error.message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const describe = () =>
    scan(["objects", "text", "describe"], (result) =>
      composeNarration(result, getSettings().verbosity, getSettings().adaptive ? getProfile().prefs : {})
    );

  // Reads what the camera sees now, not the text from an older picture.
  const readText = async () => {
    await scan(["text"], readTextNarration);
    learnFrom("readText", { resultTextLines: resultRef.current?.text.length || 0 });
  };

  const stop = () => {
    if (speech.isTalking()) learnFrom("earlyStop");
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setLive(false);
    speech.stop();
    cue("toggle", getSettings());
    setCaption("Stopped.");
  };

  const wake = () => {
    setVoiceControl(true);
    cue("success", getSettings());
    say("Voice control is on. Say describe, or say help.", { remember: false });
  };

  const sleep = () => {
    setVoiceControl(false);
    setLive(false);
    cue("toggle", getSettings());
    say("Shutting down. Voice control is off. Say start when you need me.", { remember: false });
  };

  // Scans only objects (fast), then answers one question about them.
  const locate = (term) => scan(["objects"], (result) => locateNarration(result.objects, result.frame, term));
  const countObjects = () => scan(["objects"], (result) => countNarration(result.objects));
  const checkSafety = () => scan(["objects"], (result) => safetyNarration(result.objects, result.frame));

  const repeat = () => {
    say(lastRef.current || "There is nothing to repeat yet. Say describe.");
    learnFrom("repeat");
  };

  const toggleLive = (on) => {
    if (!on) {
      setLive(false);
      return say("Live mode off.");
    }
    if (!cameraReadyRef.current) return say("Live mode needs the camera, and it is not ready.");
    clearShot();
    setLive(true);
    say("Live mode on. I will tell you when something new appears. Say live off to end it.");
  };

  const setDetail = (verbosity) => {
    updateSettings({ verbosity });
    say(verbosity === "detailed" ? "I will give more detail." : "I will keep it short.", { remember: false });
  };

  const setTheme = (theme) => {
    updateSettings({ theme });
    say(theme === "dark" ? "Dark mode." : "Light mode.", { remember: false });
  };

  // ---- Setup -------------------------------------------------------------------

  const askStep = (index, prefix = "") => {
    stepRef.current = index;
    setStep(index);
    say(`${prefix}${SETUP_STEPS[index].question}`);
  };

  const openSetup = (prefix) => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setLive(false);
    clearShot();
    setVoiceControl(false);
    goTo("setup");
    askStep(0, prefix);
  };

  const finishSetup = (prefix) => {
    updateSettings({ setupDone: true });
    goTo("main");
    say(`${prefix}Setup is complete. Say start to turn on voice control. Say help at any time.`);
  };

  const applyAnswer = (option) => {
    const { key } = SETUP_STEPS[stepRef.current];
    if (key === "sounds") updateSettings({ earcons: option.value, haptics: option.value });
    else if (key === "contrast") updateSettings({ theme: option.value ? "contrast" : getSettings().theme === "dark" ? "dark" : "light" });
    else updateSettings({ [key]: option.value });
    const next = stepRef.current + 1;
    if (next < SETUP_STEPS.length) askStep(next, `${option.ack} `);
    else finishSetup(`${option.ack} `);
  };

  const onSetupSpeech = (alternatives) => {
    const current = SETUP_STEPS[stepRef.current];
    const reply = parseAnswer(current, alternatives);
    const choices = current.options.map((o) => o.label.toLowerCase()).join(", or ");
    if (reply?.type === "answer") applyAnswer(reply.option);
    else if (reply?.type === "repeat") askStep(stepRef.current);
    else if (reply?.type === "help") say(`We are setting up. Say ${choices}. You can also say repeat, back, or skip. ${current.question}`);
    else if (reply?.type === "back") askStep(Math.max(0, stepRef.current - 1));
    else if (reply?.type === "skip") finishSetup("Setup skipped. ");
    else say(`I heard ${alternatives[0]}. Please say ${choices}.`);
  };

  // ---- Buttons -----------------------------------------------------------------

  // Voice commands press the matching on-screen button, so a sighted helper sees the same action.
  const pressButton = (id) => {
    setPressedId(id);
    setTimeout(() => setPressedId((current) => (current === id ? null : current)), 450);
    if (id === "settings") openSetup("Settings. ");
    if (id === "help") say(activeRef.current ? HELP_ON : HELP_OFF);
    return true;
  };

  // ---- Voice commands ------------------------------------------------------------

  const onCommandSpeech = (alternatives) => {
    const command = parseCommand(alternatives);
    // Checked first: "look for a cup" would otherwise match the describe word "look".
    const term = activeRef.current ? parseFind(alternatives) : null;
    if (term) return locate(term);
    if (command === "wake") return wake();
    if (command === "stop") return stop();
    if (command === "more") return say(HELP_MORE);
    if (command === "help") return pressButton("help");
    if (!activeRef.current) {
      if (soundsLikeAttempt(alternatives)) say("Voice control is off. First say start.", { remember: false });
      return;
    }
    const s = getSettings();
    switch (command) {
      case "sleep":
        return sleep();
      case "describe":
        return describe();
      case "readText":
        return readText();
      case "repeat":
        return repeat();
      case "liveOn":
        return toggleLive(true);
      case "liveOff":
        return toggleLive(false);
      case "lightMode":
        return setTheme("light");
      case "darkMode":
        return setTheme("dark");
      case "settings":
        return pressButton("settings");
      case "count":
        return countObjects();
      case "safety":
        return checkSafety();
      case "faster":
      case "slower": {
        const rate = Math.min(1.8, Math.max(0.6, s.rate + (command === "faster" ? 0.2 : -0.2)));
        updateSettings({ rate });
        return say(command === "faster" ? "Speaking faster." : "Speaking slower.", { remember: false });
      }
      case "detailed":
      case "brief":
        return setDetail(command === "detailed" ? "detailed" : "short");
      case "camera":
        facingRef.current = facingRef.current === "back" ? "front" : "back";
        setFacing(facingRef.current);
        say(facingRef.current === "front" ? "Front camera." : "Back camera.", { remember: false });
        return startCamera();
      case "helpful":
      case "notHelpful":
        if (!resultRef.current?.scanId) return say("Say describe first, then tell me if it was helpful.");
        sendFeedback(resultRef.current.scanId, command === "helpful").catch(() => {});
        return say("Thank you for the feedback.", { remember: false });
      case "resetLearning":
        resetProfile();
        return say("I have forgotten what I learned about you.", { remember: false });
      default:
        if (alternatives[0].trim().split(/\s+/).length <= 8) say(`I heard ${alternatives[0]}. That is not a command. ${VALID}`, { remember: false });
    }
  };

  const onUtterance = (alternatives) => {
    setHeard(alternatives[0].trim());
    if (phaseRef.current === "setup") {
      const command = parseCommand(alternatives);
      if (command === "stop") speech.stop();
      else if (command === "sleep") finishSetup("Setup skipped. ");
      else onSetupSpeech(alternatives);
    } else if (phaseRef.current === "main") {
      onCommandSpeech(alternatives);
    }
  };

  const onProblem = (kind) => {
    const text = {
      denied: "I cannot use the microphone. Allow it for SceneVoice in your phone settings, then reopen the app. Until then, use the large buttons.",
      unsupported: "This phone cannot hear voice commands. Voice recognition needs Google or Apple speech services.",
      network: "Voice recognition needs an internet connection. I will keep trying.",
    }[kind];
    say(text, { queue: true, remember: false });
  };

  // A short beep tells the user that it is their turn to speak.
  const onTurn = () => {
    if (phaseRef.current === "setup" || activeRef.current) cue("toggle", getSettings());
  };

  const { mic, start: startVoice } = useVoice({ onUtterance, onProblem, onTurn });

  const begin = () => {
    cue("success", getSettings());
    startVoice();
    if (getSettings().setupDone) {
      goTo("main");
      say("Welcome back. Say start to turn on voice control. Say help at any time.");
    } else {
      goTo("setup");
      askStep(0, INTRO);
    }
  };

  // ---- Effects -----------------------------------------------------------------

  // Native speech works without a browser gesture; the greeting is spoken on the start screen.
  useEffect(() => {
    const timer = setTimeout(() => speech.speak(GREETING), 500);
    return () => clearTimeout(timer);
  }, []);

  // Ask a setup question again (twice at most) if nobody answers.
  useEffect(() => {
    if (phase !== "setup") return;
    let quiet = 0;
    let asked = 0;
    const timer = setInterval(() => {
      quiet = speech.isTalking() ? 0 : quiet + 1;
      if (quiet >= 14 && asked < 2) {
        quiet = 0;
        asked += 1;
        say(`I did not hear you. ${SETUP_STEPS[step].question}`);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, step, say]);

  // Speak up only when the scene service goes down or comes back.
  useEffect(() => {
    if (phase !== "main") return;
    let timer;
    let stopped = false;
    let wasOnline = true;
    const poll = async () => {
      const up = await fetchHealth().then(() => true, () => false);
      if (stopped) return;
      setOnline(up);
      if (up !== wasOnline) {
        say(up ? "The scene service is back." : "The scene service is offline. Please ask someone to start it.", { queue: true, remember: false });
        wasOnline = up;
      }
      timer = setTimeout(poll, up ? 15000 : 5000);
    };
    timer = setTimeout(poll, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [phase, say]);

  // Live mode: check the camera regularly and speak only about new things.
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let timer;
    const lastSeen = new Map();
    const tick = async () => {
      const capture = cameraReadyRef.current ? await captureFrame(cameraRef) : { image: null };
      if (capture.image) {
        try {
          const data = await analyze({ image: capture.image, tasks: ["objects"], timeoutMs: 15000 });
          if (cancelled) return;
          const objects = Array.isArray(data.objects) ? data.objects : [];
          const now = clock();
          const recent = [...lastSeen].filter(([, t]) => now - t < LIVE_RECENT_MS).map(([label]) => ({ label }));
          const change = composeChange(recent, objects, data.frame ?? capture.frame);
          objects.forEach((o) => lastSeen.set(o.label, now));
          // Live mode draws the same boxes and confidence labels as a scan.
          clearTimeout(shotTimer.current);
          setShot({ url: capture.image, objects, text: [], description: "", source: "live", frame: data.frame ?? capture.frame });
          shotTimer.current = setTimeout(() => setShot(null), 15000);
          if (change) {
            cue("change", getSettings());
            say(change, { interrupt: false });
          }
        } catch (error) {
          if (cancelled) return;
          if (error.offline) {
            setLive(false);
            say(error.message);
            return;
          }
        }
      }
      if (!cancelled) timer = setTimeout(tick, getSettings().liveInterval * 1000);
    };
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [live, say]);

  useEffect(() => () => clearTimeout(shotTimer.current), []);

  // ---- Screens -----------------------------------------------------------------

  const insetStyle = { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 };

  if (phase === "start") {
    return (
      <View style={[styles.screen, insetStyle]}>
        <Pressable
          style={[styles.startFill, { backgroundColor: colors.panel }]}
          onPress={begin}
          accessibilityRole="button"
          accessibilityLabel="Start SceneVoice"
        >
          <VoiceOrb state="start" size={200} />
          <Text style={styles.startTitle}>SceneVoice</Text>
          <Text style={styles.startSub}>Tap anywhere to begin</Text>
        </Pressable>
      </View>
    );
  }

  const micProblem = mic === "denied" || mic === "unsupported";
  const orbState = busy ? "working" : speaking ? "speaking" : micProblem ? "off" : phase === "setup" || active ? "listening" : "off";
  const stopOnTouch = () => {
    if (speech.isTalking()) speech.stop();
  };

  if (phase === "setup") {
    const current = SETUP_STEPS[step];
    return (
      <View style={[styles.screen, insetStyle]} onTouchStart={stopOnTouch}>
        <ScrollView contentContainerStyle={[styles.center, { minHeight: "100%" }]}>
          <Text style={styles.count}>
            Question {step + 1} of {SETUP_STEPS.length}
          </Text>
          <VoiceOrb state={orbState} size={160} />
          <Text style={styles.question} accessibilityRole="header">
            {current.question}
          </Text>
          <View style={styles.choices}>
            {current.options.map((option) => (
              <Pressable
                key={option.label}
                style={styles.choice}
                onPress={() => applyAnswer(option)}
                accessibilityRole="button"
                accessibilityLabel={option.label}
              >
                <Text style={styles.choiceText}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
          {heard ? <Text style={styles.hint}>I heard: “{heard}”</Text> : null}
          <Text style={styles.hint}>
            {micProblem ? "The microphone is not available. Tap an answer." : "Say your answer after the beep. You can also say repeat, back, skip or help."}
          </Text>
        </ScrollView>
      </View>
    );
  }

  const actions = [
    { id: "describe", label: "Describe", Icon: ScanEye, onPress: describe, primary: true },
    { id: "readText", label: "Read text", Icon: ScanText, onPress: readText },
    { id: "live", label: live ? "Live: on" : "Live mode", Icon: Radio, onPress: () => toggleLive(!live), selected: live },
    { id: "repeat", label: "Repeat", Icon: RotateCcw, onPress: repeat },
    { id: "stop", label: "Stop", Icon: Square, onPress: stop },
    {
      id: "detail",
      label: settings.verbosity === "short" ? "Detail: short" : "Detail: full",
      Icon: AudioLines,
      onPress: () => setDetail(settings.verbosity === "short" ? "detailed" : "short"),
    },
    { id: "voice", label: active ? "Voice off" : "Voice on", Icon: active ? MicOff : Mic, onPress: active ? sleep : wake },
    { id: "help", label: "Help", Icon: CircleHelp, onPress: () => pressButton("help") },
  ];

  return (
    <View style={[styles.screen, insetStyle]} onTouchStart={stopOnTouch}>
      <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
        <View style={styles.bar}>
          <Text style={styles.brand} accessibilityRole="header">
            SceneVoice
          </Text>
          {online === false && <Text style={styles.offline}>Service offline</Text>}
          <Pressable
            style={[styles.pillButton, pressedId === "theme" && styles.pressed]}
            onPress={() => setTheme(settings.theme === "dark" ? "light" : "dark")}
            accessibilityRole="button"
          >
            {settings.theme === "dark" ? <Sun color={colors.fg} size={20} /> : <Moon color={colors.fg} size={20} />}
            <Text style={styles.pillText}>{settings.theme === "dark" ? "Light mode" : "Dark mode"}</Text>
          </Pressable>
          <Pressable
            style={[styles.pillButton, pressedId === "settings" && styles.pressed]}
            onPress={() => pressButton("settings")}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Settings2 color={colors.fg} size={20} />
            <Text style={styles.pillText}>Settings</Text>
          </Pressable>
        </View>

        <View style={[styles.cameraWrap, wide && { height: 420 }]}>
          <CameraView
            cameraRef={cameraRef}
            facing={facing}
            camera={camera}
            shot={shot}
            busy={busy}
            live={live}
            onReady={onCameraReady}
            theme={colors}
            allowed={!!permission?.granted}
          />
        </View>

        <View style={[styles.voice, active && styles.voiceOn]}>
          <VoiceOrb state={orbState} size={120} />
          <Text style={styles.voiceTitle}>
            {micProblem ? "Use the buttons" : active ? "Say “describe”" : "Say “start”"}
          </Text>
          <Text style={styles.hint}>
            {active ? "Read text, repeat, stop, live on, or “shutdown”." : "Say “help” at any time to hear what to do."}
          </Text>
          <Text style={styles.caption} accessibilityLiveRegion="polite">
            {caption}
          </Text>
          {heard ? <Text style={styles.hint}>I heard: “{heard}”</Text> : null}
        </View>

        <View style={styles.grid}>
          {actions.map(({ id, label, Icon, onPress, primary, selected }) => {
            const isPressed = pressedId === id;
            return (
              <Pressable
                key={id}
                onPress={onPress}
                style={[styles.action, primary && styles.actionPrimary, isPressed && styles.pressed, selected && { borderColor: colors.coral }]}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: !!selected }}
              >
                <Icon color={primary || isPressed ? colors.ink : colors.fg} size={34} />
                <Text style={[styles.actionText, primary && styles.actionTextPrimary, isPressed && styles.pressedText]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
