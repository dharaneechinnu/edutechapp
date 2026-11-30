# Curiomate CMS

Web dashboard for the Curiomate team: add and edit content, and see how learners react.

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
| Activities | Practice sets with multiple choice, fill-the-blank and true/false questions. Shows attempts, learners, average score |
| Videos / Notes | Library content used by lessons |
| Comments | Search, hide/show, delete |
| Learners | XP, streak, likes, comments, practice; turn an account off |
| Notifications | Send a message to every learner, with what it opens in the app |
| Feature flags | Turn features on/off; audience, % rollout, platforms, app version, testers |
| Languages | Add a language (e.g. Hindi); English is always required |
| Login & security | Switch the SMS provider for real users; link to demo accounts (Django admin); login activity log |
| Team | Add team members with a role and temporary password, change roles, reset passwords, turn people off |

**Roles:** the menu, buttons and editors follow your role. Content viewers see everything read-only. Content admins edit content but don't see Learners, Settings or Team. Admins and Super admins see everything. New members must set their own password at first sign-in.

"Show in app" off = draft (learners don't see it).

Checks: `npm run build` (types + build), `npm run lint`.
