// Keeps the microphone open so the app can be driven entirely by voice.
// Native port of the web useVoice hook, using expo-speech-recognition.
//
// The app must not obey its own voice, so while it is talking only "stop" is accepted,
// and the recogniser is restarted when it finishes to throw away anything it overheard.
import { useCallback, useEffect, useRef, useState } from "react";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "./recognizer";
import { speech } from "./speech";
import { isBargeIn, isComplete, isEcho } from "./words";

export function useVoice({ onUtterance, onProblem, onTurn }) {
  const [mic, setMic] = useState("off"); // off | on | denied | unsupported
  const handlers = useRef({});
  const wanted = useRef(false);
  const listening = useRef(false);
  const accepted = useRef(false); // one command per recognition session
  const retryRef = useRef(null);
  const settleRef = useRef(null);
  const delayRef = useRef(80);
  const networkWarned = useRef(false);
  const talkEnded = useRef(0);
  const turnPending = useRef(false);

  useEffect(() => {
    handlers.current = { onUtterance, onProblem, onTurn };
  });

  const accept = useCallback((alternatives) => {
    clearTimeout(settleRef.current);
    if (accepted.current) return;
    accepted.current = true;
    handlers.current.onUtterance?.(alternatives);
    // End this session so that a fresh one starts straight after the command.
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // already stopped
    }
  }, []);

  const begin = useCallback(() => {
    if (!wanted.current) return;
    accepted.current = false;
    try {
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: true,
        continuous: true,
        maxAlternatives: 5,
      });
    } catch {
      retryRef.current = setTimeout(begin, 800);
    }
  }, []);

  useSpeechRecognitionEvent("start", () => {
    listening.current = true;
    setMic("on");
    // Signal the user's turn only once the microphone is really open.
    if (turnPending.current) handlers.current.onTurn?.();
    turnPending.current = false;
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (!listening.current || accepted.current) return;
    const alternatives = (event.results || []).map((r) => r.transcript).filter(Boolean);
    if (!alternatives.length) return;
    if (speech.isTalking()) {
      if (isBargeIn(alternatives, speech.lastText())) accept(alternatives);
      return;
    }
    clearTimeout(settleRef.current);
    if (!event.isFinal) {
      // In a noisy room the final result can be slow, so act once a command stops changing.
      if (isComplete(alternatives)) {
        settleRef.current = setTimeout(() => {
          if (listening.current && !speech.isTalking()) accept(alternatives);
        }, 1400);
      }
      return;
    }
    if (Date.now() - talkEnded.current < 1500 && isEcho(alternatives[0], speech.lastText())) return;
    accept(alternatives);
  });

  useSpeechRecognitionEvent("end", () => {
    clearTimeout(settleRef.current);
    listening.current = false;
    if (!wanted.current) return;
    retryRef.current = setTimeout(begin, delayRef.current);
  });

  useSpeechRecognitionEvent("error", (event) => {
    const code = event.error;
    if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") {
      wanted.current = false;
      setMic("denied");
      handlers.current.onProblem?.("denied");
    } else if (code === "network") {
      delayRef.current = 4000;
      if (!networkWarned.current) {
        networkWarned.current = true;
        handlers.current.onProblem?.("network");
      }
    }
  });

  const start = useCallback(async () => {
    let available = false;
    try {
      available = ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      available = false;
    }
    if (!available) {
      setMic("unsupported");
      handlers.current.onProblem?.("unsupported");
      return;
    }
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      wanted.current = false;
      setMic("denied");
      handlers.current.onProblem?.("denied");
      return;
    }
    if (wanted.current) return;
    wanted.current = true;
    begin();
  }, [begin]);

  // Turn-taking: when the app stops talking, restart the recogniser so it forgets its own voice.
  useEffect(() => {
    let wasTalking = false;
    const watch = setInterval(() => {
      const talking = speech.isTalking();
      if (wasTalking && !talking) {
        talkEnded.current = Date.now();
        turnPending.current = true;
        clearTimeout(settleRef.current);
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // not listening
        }
      }
      wasTalking = talking;
    }, 150);
    return () => {
      clearInterval(watch);
      clearTimeout(retryRef.current);
      clearTimeout(settleRef.current);
      wanted.current = false;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // already stopped
      }
    };
  }, []);

  return { mic, start };
}
