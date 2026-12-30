// Turns a structured analysis result into short, natural spoken English.
// Order follows how people describe scenes: gist first, then specifics, then text.

const IRREGULAR = {
  person: "people",
  mouse: "mice",
  knife: "knives",
  sheep: "sheep",
  skis: "skis",
  scissors: "scissors",
  "wine glass": "wine glasses",
  bus: "buses",
  bench: "benches",
  couch: "couches",
  toothbrush: "toothbrushes",
  glass: "glasses",
};

export const BOX_COLORS = ["#56B4E9", "#E69F00", "#2BC48A", "#F0E442", "#CC79A7", "#4D9BFF", "#FF8A4C"];

export function plural(label) {
  if (IRREGULAR[label]) return IRREGULAR[label];
  if (/(s|x|z|ch|sh)$/.test(label)) return `${label}es`;
  if (/[^aeiou]y$/.test(label)) return `${label.slice(0, -1)}ies`;
  return `${label}s`;
}

export function withCount(label, count) {
  if (count === 1) return `${/^[aeiou]/i.test(label) ? "an" : "a"} ${label}`;
  return `${count} ${plural(label)}`;
}

export function listJoin(items) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function sentence(text) {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const upper = trimmed[0].toUpperCase() + trimmed.slice(1);
  return /[.!?]["”’)]?$/.test(upper) ? upper : `${upper}.`;
}

/** Where an object sits in the frame, in words a listener can act on. */
export function position(box, frame) {
  if (!box || !frame?.w || !frame?.h) return { horizontal: "center", distance: "nearby", phrase: "ahead" };
  const [x, y, w, h] = box;
  const cx = (x + w / 2) / frame.w;
  const area = (w * h) / (frame.w * frame.h);
  const horizontal = cx < 0.36 ? "left" : cx > 0.64 ? "right" : "center";
  const distance = area > 0.18 ? "close" : area > 0.035 ? "nearby" : "far";
  const side = horizontal === "center" ? "straight ahead" : `on your ${horizontal}`;
  const dist = distance === "close" ? "close to you" : distance === "far" ? "further away" : "";
  return { horizontal, distance, phrase: dist ? `${side}, ${dist}` : side };
}

// ---- Predictive relevance ---------------------------------------------------
// The interface predicts what matters most to a person who cannot see the scene:
// moving vehicles and people first, then obstacles, then everything else, and
// closer things before distant ones. Results are spoken in this order.

const HAZARDS = new Set(["car", "bus", "truck", "motorcycle", "bicycle", "train"]);
const PRIORITY = {
  car: 10, bus: 10, truck: 10, motorcycle: 10, bicycle: 9, train: 10,
  person: 8, dog: 7, horse: 7, "traffic light": 7, "stop sign": 7,
  chair: 5, bench: 5, couch: 4, "dining table": 4, "potted plant": 4, "fire hydrant": 5,
};
const DISTANCE_WEIGHT = { close: 6, nearby: 3, far: 0 };

export function relevance(object, frame) {
  const where = position(object.box, frame);
  return (PRIORITY[object.label] ?? 2) + DISTANCE_WEIGHT[where.distance] + object.confidence;
}

export function rankObjects(objects, frame) {
  return [...objects].sort((a, b) => relevance(b, frame) - relevance(a, frame));
}

/** A spoken caution when a vehicle is detected close to the user. */
export function cautionFor(objects, frame) {
  const close = rankObjects(objects, frame).find(
    (o) => HAZARDS.has(o.label) && position(o.box, frame).distance === "close"
  );
  if (!close) return "";
  return `Caution: ${withCount(close.label, 1)} ${position(close.box, frame).phrase}.`;
}

export function groupObjects(objects) {
  const groups = new Map();
  for (const object of objects) {
    const entry = groups.get(object.label) ?? { label: object.label, count: 0 };
    entry.count += 1;
    groups.set(object.label, entry);
  }
  // Map keeps first-seen order, so ranked input gives relevance-ordered groups.
  return [...groups.values()];
}

export function confidenceWord(score) {
  if (score >= 0.75) return "High";
  if (score >= 0.5) return "Medium";
  return "Low";
}

/**
 * prefs come from the adaptive profile:
 *   readAllText - the user keeps asking for all text, so read every line
 *   concise     - the user keeps cutting summaries short, so drop the detections recap
 */
export function composeNarration(result, verbosity = "short", prefs = {}) {
  const { text = [], description = "", frame } = result;
  const objects = rankObjects(result.objects || [], frame);
  const parts = [];
  const groups = groupObjects(objects);

  const caution = cautionFor(objects, frame);
  if (caution) parts.push(caution);

  if (description) parts.push(sentence(description));

  if (objects.length) {
    if (verbosity === "detailed") {
      const top = objects.slice(0, 6);
      for (const object of top) {
        parts.push(sentence(`${withCount(object.label, 1)} ${position(object.box, frame).phrase}`));
      }
      if (objects.length > top.length) parts.push(`And ${objects.length - top.length} more.`);
    } else if ((!description || result.source !== "template") && !(prefs.concise && description)) {
      // The template description is already built from these detections; don't repeat it.
      const names = listJoin(groups.slice(0, 4).map((g) => withCount(g.label, g.count)));
      parts.push(description ? sentence(`Detected ${names}`) : sentence(`I can see ${names}`));
    }
  }

  if (text.length) {
    const lines = text.map((t) => t.value);
    const shown = verbosity === "detailed" || prefs.readAllText ? lines.slice(0, 8) : lines.slice(0, 2);
    parts.push(`Text reads: ${shown.map((l) => `“${l}”`).join(", ")}.`);
    if (lines.length > shown.length) parts.push(`Say read text to hear all ${lines.length} lines.`);
  }

  if (!parts.length) {
    return "I could not find anything clearly. Try moving closer, adding light, or holding the camera steady.";
  }
  return parts.join(" ");
}

/** Live mode: describe only what changed, so the user is not flooded with repeats. */
export function composeChange(previous, next, frame) {
  const before = new Set(previous.map((o) => o.label));
  const added = [];
  const seen = new Set();
  for (const object of rankObjects(next, frame)) {
    if (before.has(object.label) || seen.has(object.label)) continue;
    seen.add(object.label);
    added.push(`${withCount(object.label, 1)} ${position(object.box, frame).phrase}`);
  }
  if (!added.length) return "";
  return sentence(`Now in view: ${listJoin(added.slice(0, 3))}`);
}

/** Does a detected label answer a spoken word such as "chair", "chairs" or "people"? */
export function matchesTerm(label, term) {
  const word = term === "people" ? "person" : term;
  const forms = [word, word.replace(/es$/, ""), word.replace(/s$/, "")];
  return forms.some((form) => form && (label.split(" ").includes(form) || label === form));
}

/** "Where is the chair?": direction, distance and how sure the detector is. */
export function locateNarration(objects, frame, term) {
  const hits = rankObjects(objects.filter((o) => matchesTerm(o.label, term)), frame);
  if (!hits.length) return `I cannot see any ${term} right now. Turn slowly, then say where is ${term} again.`;
  const first = hits[0];
  const sure = `I am ${Math.round(first.confidence * 100)} percent sure.`;
  const where = position(first.box, frame).phrase;
  if (hits.length === 1) return `${sentence(`${withCount(first.label, 1)} is ${where}`)} ${sure}`;
  return `${sentence(`There are ${withCount(first.label, hits.length)}. The closest is ${where}`)} ${sure}`;
}

/** "How many?": a count of everything in view. */
export function countNarration(objects) {
  if (!objects.length) return "I cannot see any objects right now.";
  const groups = groupObjects(objects);
  const total = objects.length;
  const names = listJoin(groups.map((g) => withCount(g.label, g.count)));
  return sentence(`I can see ${total} ${total === 1 ? "object" : "objects"}: ${names}`);
}

/** "Is it safe?": warns about vehicles, the one thing a blind walker most needs to know. */
export function safetyNarration(objects, frame) {
  const caution = cautionFor(objects, frame);
  if (caution) return caution;
  const vehicle = rankObjects(objects.filter((o) => HAZARDS.has(o.label)), frame)[0];
  if (vehicle) return `No vehicle is close to you. A ${vehicle.label} is ${position(vehicle.box, frame).phrase}. Stay alert.`;
  return "I do not see any vehicles near you right now. I can still make mistakes, so keep using your cane or guide.";
}

export function readTextNarration(result) {
  if (!result) return "Describe a scene first, then I can read its text.";
  if (!result.text?.length) return "I did not find any readable text in this scene.";
  const count = result.text.length;
  return `${count} text ${count === 1 ? "line" : "lines"}. ${result.text.map((t) => sentence(t.value)).join(" ")}`;
}
