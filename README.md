# SceneVoice (React Native app)

Native Android/iOS version of the SceneVoice web app. It talks to the same backend,
reached at `https://vagrancy-eradicate-deranged.ngrok-free.dev` (set in `src/config.js`).

The web app in `E:\SceneVoice` is separate and was not changed.

## Set up

```powershell
cd E:\Scenevoice-app
npm install
npx expo install --fix
```

`expo install --fix` aligns every package with the installed Expo version.

## Run

Voice recognition (`expo-speech-recognition`) is a native module, so this app does not run in
Expo Go. Build a development client once, then start the app:

```powershell
npx expo run:android      # Android phone connected by USB, with developer mode on
npx expo start            # then open the development build on the phone
```

iOS needs a Mac with Xcode: `npx expo run:ios`.

## Backend

The backend must be running on your PC and the ngrok tunnel must be open:

```powershell
cd E:\SceneVoice\backend
.venv\Scripts\activate
uvicorn main:app --port 8000
ngrok http 8000 --domain=vagrancy-eradicate-deranged.ngrok-free.dev
```

Check it: `https://vagrancy-eradicate-deranged.ngrok-free.dev/health` should return JSON.

## Voice commands

Say **start** to turn voice control on, then: describe, read text, where is *chair*,
how many, is it safe, live on / live off, repeat, stop, settings, help, shutdown.
The same list is in the web app's README.
