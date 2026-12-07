# Curiomate CMS

Web dashboard for the Curiomate team. Curiomate teaches people to code and build tech careers (C++ & DSA, Python and data science, SQL and data analysis, full-stack web, AI engineering). The CMS is where the team writes those lessons, practice sets and reels, and sees how learners react.

## Run it

Start the API first (see `../backend/README.md`), then:

```bash
cd cms
npm install
npm run dev        # http://localhost:5173
```

Sign in with the staff login printed by `python manage.py seed_demo`.

In development, Vite forwards `/api` and `/media` to `http://127.0.0.1:8000`. For a live build, set `VITE_API_URL` (see `.env.example`), then run `npm run build` and host the `dist/` folder.

## Pages

| Page | What you can do |
| --- | --- |
| Dashboard | Learners, likes, shares, comments; daily chart (7/14/30 days); top reels; popular courses; new comments |
| Courses | English + Tamil switch (English required, empty Tamil shows English). Cover image, details, sections and lessons (link each lesson to a video, note or activity), outcomes, code sample. Shows lessons, learners, reels, likes, shares, comments |
| Reels | Add/edit reels and their quick check. Sort by newest, most liked or most comments. Shows likes, shares, comments, saves, quiz score |
| Activities | Practice sets with multiple choice, fill-the-blank and true/false questions, or **Interactive** activities: your own HTML, CSS and JS (written in the CMS or uploaded as a .zip / folder) that learners play in the app, with a live phone preview. Shows attempts, learners, average score. Guide: [`../docs/interactive-activities.md`](../docs/interactive-activities.md) |
| Certificates | **Review** projects and release or send back with a note. **Issued**: search, view, PDF, verify page, revoke. **Courses**: give a course a certificate, choose auto or manual release, ask for a project. **Designs**: upload a design and drag the name, course, date and ID onto it, with an exact preview. Guide: [`../docs/certificates.md`](../docs/certificates.md) |
| Videos / Notes | Library content used by lessons |
| Cohorts | Batches taking a course together: dates, join code (copy, new code), seats, mentor, community link. **Learners** (progress, add by number, remove), **Schedule** (live sessions, recordings), **Updates** (post, pin). Guide: [`../docs/cohorts.md`](../docs/cohorts.md) |
| Comments | Search, hide/show, delete |
| Learners | XP, streak, likes, comments, practice; turn an account off |
| Notifications | Send a message to every learner, with what it opens in the app |
| In-app messages | Popups, top banners and full pages in the app (e.g. "You finished C++ & DSA!"). Pick when they show, who sees them and how often, with a live phone preview and tap-rate stats. Guide: [`../docs/in-app-messages.md`](../docs/in-app-messages.md) |
| Feature flags | Turn features on/off; audience, % rollout, platforms, app version, testers |
| Languages | Add a language (e.g. Hindi); English is always required |
| Login & security | Switch the SMS provider for real users; link to demo accounts (Django admin); login activity log |
| AI mentor | The floating coding mentor: on/off, name, greeting, instructions, starter questions, limits, screens, and a **Try it** chat. **Providers & keys** (Admins): add Claude, ChatGPT, DeepSeek, Grok, Gemini and more with model and API key (encrypted), priority for failover, and a Test button. **Usage**: calls, failures, tokens. Guide: [`../docs/ai-mentor.md`](../docs/ai-mentor.md) |
| Team | Add team members with a role and temporary password, change roles, reset passwords, turn people off |

**Roles:** the menu, buttons and editors follow your role. Content viewers see everything read-only. Content admins edit content but don't see Learners, Settings or Team. Admins and Super admins see everything. New members must set their own password at first sign-in.

"Show in app" off = draft (learners don't see it).

**Working faster and safely** (details in [`../docs/cms-guide.md`](../docs/cms-guide.md)):
- Closing an editor with unsaved changes asks first. Refreshing the page warns too.
- `Ctrl`/`⌘` + `S` saves the open editor. `Enter` on a highlighted row opens it. `Esc` closes.
- IDs are fixed once an item is created, because the app links to them.
- On a phone, the ☰ button opens the full menu.

Checks: `npm run build` (types + build), `npm run lint`.

## Folders

```
src/
  main.tsx      routes and providers
  styles.css    all styles
  pages/        one file per CMS page
  components/   shared UI (Layout, ui, editors, charts)
  api/          API client and types (client.ts), bundle upload
  session/      signed-in staff member and role checks (useSession, SessionProvider)
  hooks/        useData (load a URL), useDirty (unsaved changes), useAttention (work waiting)
  lib/          helpers (utils), theme, toast, editor bar context
  config/       menu (nav), certificate and message looks, sample activity bundle
```
