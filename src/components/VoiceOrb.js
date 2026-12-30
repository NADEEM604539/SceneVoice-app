// One glance (or a helper's glance) shows whether SceneVoice is listening, talking or looking.
import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { AudioLines, Loader2, Mic, MicOff, Play } from "lucide-react-native";
import { useSettings } from "../lib/settings";
import { THEMES } from "../theme";

const ICONS = { start: Play, off: MicOff, listening: Mic, speaking: AudioLines, working: Loader2 };

function tone(state, theme) {
  if (state === "start" || state === "listening") return theme.sun;
  if (state === "speaking" || state === "working") return theme.sky;
  return theme.soft;
}

export default function VoiceOrb({ state, size = 180 }) {
  const { theme: name } = useSettings();
  const theme = THEMES[name] || THEMES.light;
  const Icon = ICONS[state] || MicOff;
  const color = tone(state, theme);
  const pulse = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;

  // Ripple: slow when listening, quick when speaking (as the web orb does).
  useEffect(() => {
    if (state === "off") {
      pulse.setValue(1);
      return;
    }
    const duration = state === "speaking" ? 450 : 1200;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.07, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [state, pulse]);

  useEffect(() => {
    if (state !== "working") {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [state, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const core = size * 0.42;

  return (
    <Animated.View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", transform: [{ scale: pulse }] }}>
      {[1, 0.78, 0.56].map((scale, index) => (
        <View
          key={index}
          style={{
            position: "absolute",
            width: size * scale,
            height: size * scale,
            borderRadius: size,
            borderWidth: 2,
            borderColor: color,
            opacity: [0.25, 0.45, 0.7][index],
          }}
        />
      ))}
      <View
        style={{
          width: core,
          height: core,
          borderRadius: core,
          backgroundColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Icon color={theme.bg} size={core * 0.48} strokeWidth={2.2} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}
