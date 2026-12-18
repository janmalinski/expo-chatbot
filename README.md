# expo-chatbot

A React Native chat that runs Llama 3.2 3B on the phone through [react-native-executorch](https://github.com/software-mansion/react-native-executorch). The reply follows the language of the latest message, and nothing is sent to a server.

![Chat on iPhone](docs/screenshot.png)

## Run

```bash
pnpm install
pnpm start
```

The native runtime is not in Expo Go. Build a development client with `pnpm ios` or `pnpm android`. The first launch downloads the model onto the device.

The model choice, the on-device context window, and the system prompt live in `src/constants/llm.ts`. The screen that streams tokens and keeps the transcript on disk is `src/components/chat/chat-screen.tsx`.
