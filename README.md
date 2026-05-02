# SpeakFlow

Voice-driven speaking practice with real-time AI feedback.

A React-based speaking-practice tool built with the Web Speech API, supporting interview-style technical conversations, behavioural (STAR) interviews, and casual chat in multiple languages with real-time speech recognition and feedback. Backed by the Anthropic Claude API for natural, in-character conversation partners.

## Features

- 🎤 **Browser-native voice I/O** — Web Speech API for both recognition and synthesis, no audio upload pipeline needed
- 🌐 **Multi-language** — English, 繁體中文, 日本語 (extendable)
- 🎯 **Conversation modes**
  - Technical Interview — system design, coding, tradeoffs, project deep-dives
  - Behavioural (STAR) — STAR-framed probing on conflict, leadership, failure
  - Casual Chat — open-ended speaking practice
- 💡 **Coach Me** — on-demand fluency feedback (grammar, word choice, filler-word habits)
- 🔁 **Conversation memory** — full multi-turn history sent to the model so the AI follows up coherently

## Stack

- **Frontend**: React 19 + Vite, Web Speech API
- **Backend**: Node.js + Express, Anthropic SDK
- **Model**: Claude Sonnet 4.5 (configurable via `SPEAKFLOW_MODEL`)

## Quick start

```bash
git clone https://github.com/jojo431489/speakflow.git
cd speakflow
npm install
cp .env.example .env
# edit .env and paste your Anthropic API key
npm run dev
```

Then open http://localhost:5173. Tap the mic, speak your turn, hit **Send →**, and the AI replies in voice.

## Project layout

```
speakflow/
├── server.js                          # Express backend, /api/chat + /api/feedback
├── src/
│   ├── App.jsx                        # Main UI: topic/lang picker, mic, chat history
│   ├── api.js                         # fetch wrapper for backend endpoints
│   └── hooks/
│       ├── useSpeechRecognition.js    # Web Speech API recognition wrapper
│       └── useSpeechSynthesis.js      # Web Speech API synthesis wrapper
└── vite.config.js                     # /api proxy → :3001 in dev
```

## Endpoints

| Method | Path            | Body                                                    |
| ------ | --------------- | ------------------------------------------------------- |
| POST   | `/api/chat`     | `{ message, history, topic, language }` → `{ reply }`   |
| POST   | `/api/feedback` | `{ history, language }` → `{ feedback }`                |
| GET    | `/api/health`   | →  `{ ok, model, hasKey }`                              |

## Notes

- Web Speech API support is best in Chromium-based browsers (Chrome, Edge). Firefox lacks recognition.
- Microphone permission is requested by the browser on first use.
- The backend rate-limits to 20 requests/min/IP.
