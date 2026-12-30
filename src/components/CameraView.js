// The camera, with outlines on the last analysed frame for low-vision users and helpers.
import { Image, StyleSheet, Text, View } from "react-native";
import { CameraView as ExpoCamera } from "expo-camera";
import Svg, { Rect, Text as SvgText } from "react-native-svg";
import { BOX_COLORS } from "../lib/narration";
import { FONT } from "../theme";

export default function CameraView({ cameraRef, facing, camera, shot, busy, live, onReady, theme, allowed }) {
  const state = busy ? "Looking" : live ? "Live" : camera === "ready" ? "Camera on" : camera === "starting" ? "Starting camera" : "Camera off";
  const frameW = shot?.frame?.w || 1;
  const frameH = shot?.frame?.h || 1;
  const stroke = shot ? Math.max(3, frameW / 200) : 0;
  const borderColor = busy ? theme.sky : live ? theme.coral : theme.line;

  return (
    <View style={[styles.camera, { borderColor }]} accessibilityLabel="Camera">
      {/* Mounted only after permission is granted. A preview mounted before the prompt is answered never starts, so takePicture is rejected. */}
      {allowed && (
        <ExpoCamera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          onCameraReady={onReady}
          accessibilityLabel="Live camera preview"
        />
      )}
      {shot && (
        <>
          <Image source={{ uri: shot.url }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityLabel="The analysed picture" />
          <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${frameW} ${frameH}`} preserveAspectRatio="xMidYMid meet" pointerEvents="none">
            {shot.objects.map((object, index) => {
              const [x, y, w, h] = object.box;
              const color = BOX_COLORS[index % BOX_COLORS.length];
              return (
                <Rect key={index} x={x} y={y} width={w} height={h} rx={stroke * 2} fill="none" stroke={color} strokeWidth={stroke} />
              );
            })}
            {shot.objects.map((object, index) => {
              const [x, y] = object.box;
              const color = BOX_COLORS[index % BOX_COLORS.length];
              return (
                <SvgText
                  key={`label-${index}`}
                  x={x + stroke * 2}
                  y={y + stroke * 8}
                  fill={color}
                  stroke="#000"
                  strokeWidth={stroke}
                  fontSize={stroke * 7}
                  fontWeight="700"
                >
                  {`${object.label} ${Math.round(object.confidence * 100)}%`}
                </SvgText>
              );
            })}
          </Svg>
        </>
      )}
      {shot && shot.objects.length > 0 && (
        <View style={styles.legend} accessibilityLabel="Detected objects and confidence">
          {shot.objects.slice(0, 6).map((object, index) => (
            <View key={index} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: BOX_COLORS[index % BOX_COLORS.length] }]} />
              <Text style={styles.legendText}>
                {object.label}, {Math.round(object.confidence * 100)}%
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.stateBadge}>
        <Text style={styles.stateText}>{state}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  camera: {
    minHeight: 260,
    flex: 1,
    overflow: "hidden",
    borderWidth: 3,
    borderRadius: 28,
    backgroundColor: "#000",
  },
  legend: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 3 },
  legendText: { color: "#fff", fontFamily: FONT.bold, fontSize: 16 },
  stateBadge: {
    position: "absolute",
    left: 14,
    top: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.75)",
  },
  stateText: { color: "#fff", fontFamily: FONT.bold, fontSize: 16 },
});
