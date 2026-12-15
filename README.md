# expo-chatbot

Chat app. Replies come from GPT-6.2 Sol through a server route, in the language of the latest message. The API key stays in `.env` and is never shipped in the app.

## Run

```bash
pnpm install
cp .env.example .env
```

Set `OPENAI_API_KEY` in `.env`, then:

```bash
pnpm start
```

Restart the dev server after changing `.env`. A production build calls `EXPO_PUBLIC_API_URL` instead of the dev server.
