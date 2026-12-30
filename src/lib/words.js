// Turns what the recogniser heard into wake words, commands and setup answers.
// Pure functions, so they can be tested without a microphone.

export function normalize(text = "") {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Speech recognisers rarely spell "SceneVoice" the same way twice.
const NAME = "(?:scene ?voice|seen ?voice|sin ?voice|sean ?voice|sing voice|c ?voice|seeing voice|seem voice|see invoice|scene boys|seen boys|sin boys|scene vice|scene wise|seen wise)";
// The wake word is "start". Recognisers also hear it as "star" or "stat", so those count too.
const WAKE = /^(?:ok |okay |please )?(?:start|star|stat|stark)(?: (?:up|voice|listening|now|please))?$/;
// The whole sentence must be the command, so that ordinary talk about shutting something down is ignored.
const SLEEP = new RegExp(`^(?:please )?(?:shut ?(?:it )?down|shot ?down)(?: (?:the )?${NAME})?(?: now| please)?$`);

// Order matters: "stop live" must be checked before "stop", and "not helpful" before "helpful".
const COMMANDS = [
  ["lightMode", /\b(light (mode|theme|screen))\b/],
  ["darkMode", /\b(dark (mode|theme|screen))\b/],
  ["more", /\bmore (commands|words|help|options)\b/],
  // Short words are often misheard, so close matches count when they are the whole sentence.
  ["help", /\b(help|what can i (say|do))\b|^(held|hell|halp|helps|helped|kelp|health)( me)?$/],
  ["liveOff", /\b(stop|end|close|exit|disable|off|of)\b.*\b(live|watching)\b|\blive\b.*\b(off|of|stop|end)\b/],
  ["liveOn", /\b(live|life (mode|on)|keep watching)\b/],
  ["stop", /\b(stop|quiet|silence|cancel|enough)\b/],
  ["settings", /\b(settings?|set ?up)\b/],
  ["safety", /\b(is it safe|am i safe|safe to (walk|cross|go)|any (cars|traffic|danger))\b/],
  ["count", /\b(how many|count)\b/],
  ["readText", /\b(read|reed)\b/],
  ["repeat", /\b(repeat|again)\b/],
  ["describe", /\b(describe|what do you see|whats (in front|around|there)|what is (in front|around|there)|look|scan)\b/],
  ["camera", /\b(switch|flip|other|change) (the )?camera\b/],
  ["faster", /\b(faster|speed up)\b/],
  ["slower", /\b(slower|slow down)\b/],
  ["detailed", /\b(more detail|more details|detailed)\b/],
  ["brief", /\b(less detail|less details|brief|shorter)\b/],
  ["notHelpful", /\b(not helpful|unhelpful)\b/],
  ["helpful", /\b(helpful)\b/],
  ["resetLearning", /\breset learning\b/],
];

const MAX_COMMAND_WORDS = 8; // longer sentences are conversation, not commands

/** Returns "wake", "sleep", a command name, or null. `alternatives` are recogniser guesses, best first. */
export function parseCommand(alternatives) {
  const texts = alternatives.map(normalize).filter(Boolean);
  if (texts.some((t) => SLEEP.test(t))) return "sleep";
  if (texts.some((t) => WAKE.test(t))) return "wake";
  for (const text of texts) {
    if (text.split(" ").length > MAX_COMMAND_WORDS) continue;
    const found = COMMANDS.find(([, pattern]) => pattern.test(text));
    if (found) return found[0];
  }
  return null;
}

/** "where is the chair", "find a cup", "look for people": returns the object word, or null. */
export function parseFind(alternatives) {
  for (const text of alternatives.map(normalize)) {
    const match = text.match(/^(?:where is|where are|wheres|find|locate|look for)\s+(?:the |a |an |my |any |some )?(.+)$/);
    if (match && match[1].split(" ").length <= 3) return match[1];
  }
  return null;
}

/** While voice control is off: does this sound like someone trying to talk to the app? */
export function soundsLikeAttempt(alternatives) {
  const text = normalize(alternatives[0]);
  if (!text || text.split(" ").length > 4) return false;
  return /^(hi|hey|hello|start)\b/.test(text) || parseCommand(alternatives) !== null;
}

const BARGE_IN = new Set(["stop", "stop talking", "quiet", "be quiet", "help", "shutdown", "shut down"]);

/** The only words accepted while the app is talking, so that it never obeys its own voice. */
export function isBargeIn(alternatives, spokenText) {
  const spoken = normalize(spokenText);
  return alternatives.map(normalize).some((t) => BARGE_IN.has(t) && !spoken.includes(t));
}

/** Is this already a complete command or answer, safe to act on before the recogniser finalises it? */
export function isComplete(alternatives) {
  const text = normalize(alternatives[0]);
  if (!text || text.split(" ").length > 4) return false;
  return parseCommand([text]) !== null || /^(slow|normal|fast|short|detailed|yes|no|repeat|back|skip)$/.test(text);
}

/** A sentence made mostly of words the app has just said is its own echo. */
export function isEcho(transcript, spokenText) {
  const words = normalize(transcript).split(" ");
  if (words.length < 4) return false;
  const spoken = new Set(normalize(spokenText).split(" "));
  return words.filter((w) => spoken.has(w)).length / words.length >= 0.75;
}

// ---- Setup questions ----------------------------------------------------------

export const SETUP_STEPS = [
  {
    key: "rate",
    question: "How fast should I speak? Say slow, normal, or fast.",
    options: [
      { label: "Slow", value: 0.8, match: /\b(slow|slower)\b/, ack: "I will speak slowly." },
      { label: "Normal", value: 1, match: /\b(normal|medium|regular)\b/, ack: "Normal speed." },
      { label: "Fast", value: 1.3, match: /\b(fast|faster|quick)\b/, ack: "I will speak fast." },
    ],
  },
  {
    key: "verbosity",
    question: "How much should I tell you? Say short, or detailed.",
    options: [
      { label: "Short", value: "short", match: /\b(short|shot|brief|little)\b/, ack: "Short answers." },
      { label: "Detailed", value: "detailed", match: /\b(detail|details|detailed|long|full)\b/, ack: "Detailed answers." },
    ],
  },
  {
    key: "sounds",
    question: "Do you want beeps and vibration? Say yes, or no.",
    options: [
      { label: "Yes", value: true, match: /\b(yes|yeah|yep|yup|sure|on)\b/, ack: "Sounds on." },
      { label: "No", value: false, match: /\b(no|nope|off)\b/, ack: "Sounds off." },
    ],
  },
  {
    key: "contrast",
    question: "Last question. Do you want a high contrast screen, for low vision? Say yes, or no.",
    options: [
      { label: "Yes", value: true, match: /\b(yes|yeah|yep|yup|sure|on)\b/, ack: "High contrast on." },
      { label: "No", value: false, match: /\b(no|nope|off)\b/, ack: "Standard screen." },
    ],
  },
];

/** Returns { type: "answer", option } | { type: "repeat"|"help"|"back"|"skip" } | null */
export function parseAnswer(step, alternatives) {
  for (const text of alternatives.map(normalize)) {
    if (/\b(repeat|again)\b/.test(text)) return { type: "repeat" };
    if (/\bhelp\b/.test(text)) return { type: "help" };
    if (/\bback\b/.test(text)) return { type: "back" };
    if (/\bskip\b/.test(text)) return { type: "skip" };
    const hits = step.options.filter((option) => option.match.test(text));
    if (hits.length === 1) return { type: "answer", option: hits[0] };
  }
  return null;
}
