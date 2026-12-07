# AI mentor

A coding mentor learners can open from anywhere in the app. They ask about a lesson, an error message or an idea, and get a short explanation with runnable code examples. The team writes its instructions and picks which AI provider answers, all in the CMS, with no app release.

## Product decisions

- **Floating button, bottom-right, on these screens:** Home, Library, Settings, a course, notes, the video player, Search, Streak, Notifications and Certificates. The CMS can narrow this list.
  - It sits above the tab bar, and above the action bar on course and note screens.
- **Hidden where it would get in the way or help cheat:**
  - Reels: it would cover the like/comment/share rail.
  - Practice sets and interactive activities: so it can't hand out answers mid-test.
  - The result screen, sign-in and onboarding.
- **Knows what you're studying.** Opening it from a course, note or video sends that as context. An "About: …" chip shows it, and the learner can remove it.
- **"Ask AI" on notes and "Ask a doubt" in videos** open the real mentor when it's on. They show the old built-in answer only when it's off.
- **Signed-in learners only,** with a daily question limit (default 40) and a burst limit (12 a minute).
- **Private:** staff see usage counts in the CMS, never what learners wrote. Learners can reopen their earlier chats.
- **Coding-friendly answers:** fenced code blocks render as dark, sideways-scrolling code. Inline `code` is monospace.

## Set it up (CMS → AI mentor)

1. **Providers & keys** (Admins and Super admins only).
   - **Add provider:** Claude (Anthropic), ChatGPT (OpenAI), DeepSeek, Grok (xAI), Gemini (Google), Mistral, Groq, OpenRouter, or any other OpenAI-compatible service via **Other** with its endpoint URL.
   - Enter the **model ID** exactly as the provider names it. Claude's current IDs are suggested; `claude-opus-5-5` is the default.
   - Paste the **API key** and **Save & test**: the CMS sends a tiny request and shows whether it worked.
   - **Priority:** 1 answers first. If it fails (outage, rate limit, bad key, wrong model), the next enabled provider answers. Each failure is logged.
   - **Claude only, Effort:** Low is fastest and cheapest for chat; raise it if debugging answers need more depth.
2. **Mentor** (Content admins and up).
   - Turn it **on**, then set the name (default "Curio"), the greeting, the **instructions** (how it should teach), up to 6 starter questions, the limits, and the screens.
   - **Try it** on the right chats with the saved mentor as a learner would.
3. **Usage:** questions and learners today, plus per provider over 7 days: calls, failures, tokens and average time.

## Safety

- **Platform rules** are always added after the team's instructions: no personal data or OTPs, kind redirection for self-harm, stay on learning, and don't reveal the instructions.
- **Context is labelled as data,** never as instructions.
- **Refusals:** a provider refusal is shown as a polite message. Claude's server-side refusal fallback is on for the models that support it.

## Production

- Set **`AI_KEYS_SECRET`** (required in production). It encrypts provider API keys in the database (Fernet). Keep it in your secret manager. If it changes, keys must be entered again.
- **Keys are write-only:** the CMS shows only the last 4 characters, and Django admin never shows them.
- **Timeouts:** each provider has a time limit (default 45 s) and one SDK retry before failover.
- **Logs:** `AIUsage` stores counts, timing and error class only. There's no message text and no keys.

## For developers

- **`backend/ai_providers`** is the reusable provider layer for any AI feature.
  - Claude goes through the official `anthropic` SDK: prompt caching on the stable instructions, `output_config.effort`, and server-side refusal fallback.
  - Every other provider goes through the official `openai` SDK against its OpenAI-compatible endpoint.
  - Call `ai_providers.client.chat(system_parts, messages, feature=..., user=...)`.
- **`backend/mentor`:**
  - Settings (one row), conversations and messages.
  - Endpoints: `GET /api/mentor/`, `POST /api/mentor/chat/`, `GET/DELETE /api/mentor/conversations/<id>/`.
  - CMS: `/api/cms/mentor/`, `/api/cms/ai-providers/` (+ `test/`), `/api/cms/ai-usage/`.
- **App:**
  - `mobile-app/src/mentor/` (provider, floating button, code renderer) and `mobile-app/src/app/mentor.tsx`.
  - The `ai_mentor` feature flag (default on) can also hide it.
- **Tests:** `backend/tests/test_ai.py`. It fakes the SDK clients, so no real provider is called.
