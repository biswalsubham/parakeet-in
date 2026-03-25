# 🦜 Parakeet — AI Interview Helper

A clean, minimal AI-powered interview assistant that works with **Claude**, **ChatGPT (OpenAI)**, and **Gemini** — all from one app. Host it free on GitHub Pages and use it anywhere via URL.

---

## ✨ Features

- 🎤 **Live speech-to-text** — speak your question, it types for you (Chrome/Edge)
- 🤖 **Real-time AI answers** — structured, speakable answers from Claude, GPT-4o, or Gemini
- 🔄 **Multi-provider** — switch between AI providers anytime in Settings
- 💾 **Session history** — all sessions saved in your browser (localStorage)
- 💡 **Contextual tips** — smart coaching tips update after each answer
- 🔒 **Your key, your data** — API keys stored only in your browser, never on GitHub

---

## 🚀 Deploy to GitHub Pages (5 minutes)

### Step 1 — Fork or Upload
1. Go to [github.com](https://github.com) and create a new repository
2. Name it anything, e.g. `parakeet-interview`
3. Upload all files keeping the folder structure:
   ```
   index.html
   css/style.css
   js/providers.js
   js/speech.js
   js/app.js
   README.md
   ```

### Step 2 — Enable GitHub Pages
1. Go to your repository → **Settings**
2. Scroll to **Pages** in the left sidebar
3. Under **Source**, select `Deploy from a branch`
4. Choose `main` branch, `/ (root)` folder
5. Click **Save**

### Step 3 — Get your URL
After ~1 minute, your app will be live at:
```
https://YOUR_USERNAME.github.io/YOUR_REPO_NAME/
```

---

## 🔑 Getting API Keys

| Provider | Free Tier | Get Key |
|---|---|---|
| **Claude (Anthropic)** | Paid (starts at ~$5) | [console.anthropic.com](https://console.anthropic.com) |
| **ChatGPT (OpenAI)** | Paid (starts at ~$5) | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |
| **Gemini (Google)** | ✅ Free tier available | [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) |

> **Tip:** Start with Gemini for free usage, then switch to Claude or GPT-4o for the best answer quality.

---

## 🔒 Privacy & Security

- API keys are stored **only in your browser's localStorage**
- Keys are **never** sent to GitHub or any third party
- Only you (on your device) can see your keys
- Sessions and history are also stored locally only
- To clear everything: open browser DevTools → Application → Clear localStorage

---

## 🎤 Voice Input

Voice input uses the browser's built-in **Web Speech API** — no extra setup needed.

- ✅ Works in: **Chrome**, **Edge**
- ❌ Not supported in: Firefox, Safari (use typing instead)

---

## 🗂 Project Structure

```
parakeet/
├── index.html          # Main HTML structure & settings modal
├── css/
│   └── style.css       # All styles
├── js/
│   ├── providers.js    # Claude, OpenAI, Gemini API logic
│   ├── speech.js       # Web Speech API / mic input
│   └── app.js          # App state, sessions, rendering
└── README.md
```

---

## 💡 Interview Types Supported

- **General** — any open-ended interview question
- **SWE / Coding** — technical questions, includes code examples
- **System Design** — architecture, scalability, trade-offs
- **HR / Behavioral** — STAR method, culture fit, situational

---

## 🛠 Local Development

No build step needed. Just open `index.html` in a browser:

```bash
# Option 1: Direct open
open index.html

# Option 2: Simple local server (Python)
python -m http.server 8080
# Then visit http://localhost:8080
```

---

Made with 🦜 by Parakeet
