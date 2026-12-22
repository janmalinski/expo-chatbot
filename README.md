# expo-chatbot

A React Native chat that runs Llama 3.2 3B on the phone through [react-native-executorch](https://github.com/software-mansion/react-native-executorch). The reply follows the language of the latest message, and nothing is sent to a server.

![Chat on iPhone](docs/screenshot.png)

## Requirements

- Node.js 22+
- pnpm
- Xcode for iOS, or Android Studio for Android
- A development build. Expo Go does not include the ExecuTorch runtime.

## Run

```bash
pnpm install
pnpm ios
# or
pnpm android
```

The first launch downloads the model onto the device. Later launches load it from local storage.

Useful scripts:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

## Where things live

- `src/constants/llm.ts` — model choice
- `src/constants/prompt.ts` — system prompt and on-device context window
- `src/components/chat/chat-screen.tsx` — token streaming, stop, retry, and persistence
- `src/storage/chat-history.ts` — NDJSON transcript on disk

The model stays on the device. Chat history is stored in the app documents directory and is not uploaded.
