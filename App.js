// App entry: loads the Atkinson Hyperlegible font and saved settings, then shows SceneVoice.
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts, AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold } from "@expo-google-fonts/atkinson-hyperlegible";
import { loadProfile } from "./src/lib/adaptive";
import { initAudio } from "./src/lib/feedback";
import { loadSettings, useSettings } from "./src/lib/settings";
import SceneApp from "./src/components/SceneApp";
import { THEMES } from "./src/theme";

function Root() {
  const settings = useSettings();
  const colors = THEMES[settings.theme] || THEMES.light;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={settings.theme === "light" ? "dark" : "light"} />
      <SceneApp />
    </View>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegible_400Regular,
    AtkinsonHyperlegible_700Bold,
  });

  useEffect(() => {
    Promise.all([loadSettings(), loadProfile(), initAudio()])
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: THEMES.light.bg }}>
        <ActivityIndicator size="large" color={THEMES.light.sun} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}
