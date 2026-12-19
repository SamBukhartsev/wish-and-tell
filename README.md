# Wish & Tell

**Questions that bring people closer.** A free question game for two: play face to face, pass one phone around, or send a challenge by link. It runs in any modern browser on any device, in 17 languages, with or without AI.

**Play:** https://sambukhartsev.github.io/wish-and-tell/

[Русская версия](README.ru.md)

![Wish & Tell](assets/og.png)

## What's inside

- **Get to know someone.** You ask, they answer. At the end you both see a warm portrait of them, and you also get private host notes: surprise ideas drawn from the answers, behind a PIN of your choice. The player never sees the notes.
- **Get to know yourself.** Answer for yourself and get a portrait, an avatar, questions to think over, and a link you can send to the people close to you that tells them what makes you happy.
- **Guess each other.** Two people on one phone, or a challenge by link. Each guesses the other's answers, and the game counts who knows whom better.
- **9 built-in decks, 72 questions:** the base set, getting to know you, deeper, us two, memory lane, little things, what if…, family & roots, team. With an AI connected, you can create a deck on any topic.
- **Share cards, QR codes, PDF.** Results and links open on any phone; nothing to install. It also works as an installable app and offline.
- **17 languages:** English (default), 中文, हिन्दी, Español, العربية, Français, বাংলা, Português, Русский, Bahasa Indonesia, اردو, Deutsch, 日本語, मराठी, Tiếng Việt, Türkçe, עברית. Pick one from the language button on the home screen. Until you pick, a shared link opens in the language it was made in.

## AI is optional: bring your own key

Everything works with the built-in question bank and no AI at all. With an AI connected, follow-up questions adapt to the answers, and the portrait, avatar and ideas get sharper.

There is no Wish & Tell server and no Claude account is needed. You paste a key from the provider you like (or sign in to OpenRouter with one click), and the browser talks to that provider directly. Keys stay in this browser's local storage and are never synced.

| Provider | Free option | Where to get a key |
|---|---|---|
| Google Gemini | Yes, free tier with a Google account | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| OpenRouter | Yes, free models; one-click sign-in in the app | [openrouter.ai](https://openrouter.ai/settings/keys) |
| Groq | Yes, free tier | [console.groq.com/keys](https://console.groq.com/keys) |
| Mistral | Yes, free tier | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| OpenAI | Paid | [platform.openai.com](https://platform.openai.com/api-keys) |
| Anthropic Claude | Paid | [console.anthropic.com](https://console.anthropic.com/settings/keys) |
| DeepSeek | Paid, low cost | [platform.deepseek.com](https://platform.deepseek.com/api_keys) |
| xAI Grok | Paid | [console.x.ai](https://console.x.ai) |
| Your own service | Any OpenAI-compatible endpoint that accepts browser requests (CORS) | |

Free tiers and prices are set by each provider and change over time.

## Accounts and sync are optional too

Without signing in, games and decks live in this browser. **Settings → Data** exports everything to one file and imports it on another device.

If the copy you use has Google sign-in turned on (see below), signing in syncs games, decks and settings across your devices. API keys are never uploaded.

## Privacy

- No analytics, no ads, no trackers, no server of our own.
- Answers go to an AI provider only if you connect one, and only to the one you chose.
- With Google sign-in, your games are stored in Firebase under your account, readable only by you (see `firestore.rules`).
- Converted prices use [Rates By Exchange Rate API](https://www.exchangerate-api.com), fetched only when you switch currency.
- Fonts and libraries are served from this site.

## Run your own copy

It's plain HTML, CSS and JavaScript modules, with no build step.

1. Fork the repository or download it.
2. Try it locally: `python3 -m http.server 8000`, then open http://localhost:8000.
3. Publish it anywhere that serves static files. On GitHub: **Settings → Pages → Deploy from a branch → `main` / root**.
4. After you change files, run `node tools/build-sw.mjs` so the offline cache picks up the new versions.

To rename the app, edit `src/brand.js`, `manifest.webmanifest` and the `<title>` and meta tags in `index.html`, then rebuild the images with `python3 tools/make-images.py "Your Name" "Your tagline"` (needs Playwright and Chrome).

## Turn on Google sign-in

1. Create a project in the [Firebase console](https://console.firebase.google.com/). Google Analytics isn't needed.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
3. **Authentication → Settings → Authorized domains**: add your site's domain, for example `yourname.github.io`.
4. **Build → Firestore Database → Create database**, in production mode.
5. **Firestore → Rules**: paste the contents of `firestore.rules` and publish. If the project already serves another app, add only the `match /users/{uid}/{document=**}` block.
6. **Project settings → Your apps → Web app (`</>`)**: register an app and copy its `firebaseConfig` into `config.js`:

```js
window.WT_CONFIG = {
  firebase: { apiKey: '…', authDomain: '…', projectId: '…', appId: '…' },
};
```

A Firebase web config isn't a secret; the authorized-domains list and the Firestore rules are what protect the data.

## Add or improve a language

- Interface text lives in `src/data/ui/<code>.js`, questions and the idea library in `src/data/content/<code>.js`. New languages are registered in `LANGS` in `src/i18n.js`.
- Anything missing falls back to English, so a language can be added gradually.
- `{he|she|they}`-style templates handle grammatical gender (`{masculine|feminine|neutral}`), and plurals are arrays or objects keyed by `Intl.PluralRules` categories.
- Run `node tools/check-langs.mjs`: it lists missing or unused keys, unknown placeholders and questions whose shape differs from English.

## Project layout

```
index.html, config.js, manifest.webmanifest, sw.js
src/main.js           routes and startup
src/screens/          home, setup, play, results, host notes, decks, settings, incoming links
src/engine.js         offline profile, portrait and ideas from the answers
src/ai/               providers (Gemini, OpenAI-compatible, Anthropic) and prompts
src/sync.js           optional Google sign-in and Firestore sync
src/data/             question bank, tags, currencies, and all languages
tools/                language checker, service-worker builder, image renderer
tests/                Playwright helpers for checking flows by hand
```

## Credits and licenses

Code: MIT © 2026 Sam Bukhartsev. Fonts: Alegreya, Alegreya Sans, Frank Ruhl Libre and Assistant under the SIL Open Font License 1.1 (`assets/fonts`). [DOMPurify](https://github.com/cure53/DOMPurify) (Apache-2.0 or MPL-2.0) cleans AI-drawn pictures. QR codes by Kazuhiko Arase's QR Code Generator (MIT).
