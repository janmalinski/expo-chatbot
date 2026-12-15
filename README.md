# expo-chatbot

On-device chat. Qwen3 4B, the largest text model in react-native-executorch, runs on the phone. Replies follow the language of the latest message. Nothing is sent to a server.

## Run

```bash
pnpm install
pnpm start
```

The native runtime is not in Expo Go. Build a development client with `pnpm ios` or `pnpm android`. The first launch downloads the model onto the device.
