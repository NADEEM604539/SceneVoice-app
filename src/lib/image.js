// Frame capture. Pictures are downscaled before upload: the models run at <= 1024 px anyway,
// and a smaller JPEG keeps the round trip fast on CPU-only machines.
import * as ImageManipulator from "expo-image-manipulator";

const MAX_SIDE = 1024;
const ATTEMPTS = 4;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Take a photo with the camera.
 * Returns { image, frame } on success, or { image: null, error } with the real reason on failure.
 * The camera can take a moment to start and sometimes refuses a shot right after it opens,
 * so a few attempts are made before giving up.
 */
export async function captureFrame(cameraRef) {
  let lastError = "The camera view is not available.";
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (cameraRef?.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({ quality: 0.9, shutterSound: false });
        const scale = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
        const width = Math.max(1, Math.round(photo.width * scale));
        const height = Math.max(1, Math.round(photo.height * scale));
        const resized = await ImageManipulator.manipulateAsync(
          photo.uri,
          [{ resize: { width, height } }],
          { compress: 0.86, format: ImageManipulator.SaveFormat.JPEG, base64: true }
        );
        return {
          image: `data:image/jpeg;base64,${resized.base64}`,
          frame: { w: resized.width, h: resized.height },
          error: null,
        };
      } catch (error) {
        lastError = error?.message || String(error);
      }
    }
    await wait(500);
  }
  return { image: null, error: lastError };
}
