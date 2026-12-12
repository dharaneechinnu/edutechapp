# Reels

Short vertical lessons (9:16, under a minute) in the app's **Reels** tab. This guide covers how they are made, what learners can do with them, and how to test them on your own computer.

## Making a reel

Reels are made in [`reels-studio/`](../reels-studio/README.md) with free, open-source tools only: Remotion for the animation, Kokoro for the narrator's voice, ffmpeg for the final file. No paid video service is used.

- Each reel is a short conversation or explainer with its own colour theme.
- Every scene sits inside a **feed safe zone**, so the app's caption, buttons and progress line never cover the picture or subtitles. Render without it with `--no-safe-zone`.
- The 10 reels so far: How ChatGPT works, N+1 queries, RAG, What happens when you type a URL, APIs, Git, AI images, SQL vs NoSQL, Big O, Password hashing.

The finished 720p files live in `backend/seed/reels/` (served by the API) and `mobile-app/assets/reels/` (used when the app runs without a server).

## What learners can do

| Action | What happens |
| --- | --- |
| Swipe up / down | Next or previous reel. First-time visitors see a "Swipe up for the next reel" hint once. |
| Tap | Pause or play. |
| Double-tap | Like the reel; a heart appears where they tapped. Double-tapping again doesn't unlike. |
| Drag the progress line | Jump to any point. The time shows in large type while dragging. Screen readers can move it in 10% steps. |
| Reach the end | A **Quick check** card shows the reel's question, with **Answer** and **Watch again**. |
| More / Like / Comment / Share / Save | The caption and the buttons on the right, as before. |

## Testing on your computer

1. Load the reels into your local database. `seed_demo` is safe to run again: on a database you already have it adds only what's missing and puts new reels at the top of the feed.

   ```bash
   cd backend
   python manage.py migrate
   python manage.py seed_demo
   python manage.py runserver 0.0.0.0:8000
   ```

2. In `mobile-app/.env` set `EXPO_PUBLIC_API_URL=http://<your computer's Wi-Fi IP>:8000`, run `npx expo start` and open it in Expo Go. Phone and computer must be on the same Wi-Fi.
3. Log in with **9000000001**, code **1234**.

With `DEBUG` on, the server's `/media/` answers byte-range requests, which iPhones need to play video and Android needs to drag to a point in it.

**Android APK against a local server:** Android blocks plain `http://` in release builds. The app's `app.config.ts` allows it only when `EXPO_PUBLIC_API_URL` starts with `http://`, so an APK built for a local server works and one built for an `https://` server stays locked down.
