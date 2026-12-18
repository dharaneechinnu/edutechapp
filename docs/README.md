# Curiomate docs

Curiomate is a mobile and web app for people learning to code and starting tech careers. These guides are for the team that builds and runs it.

| Guide | For | Status |
| --- | --- | --- |
| [Feature flags](feature-flags.md) | Turning app features on or off without a release | In `main` |
| [CMS guide](cms-guide.md) | Layout and search, editing safely, keyboard shortcuts, roles, phone use | PR #2, CMS layout PR |
| [CMS UX](cms-ux.md) | What changed in the CMS experience and why, the UX review findings, impeccable tooling | CMS layout PR #12 |
| [In-app messages](in-app-messages.md) | Popups, banners and full pages controlled from the CMS | PR #3 |
| [Courses, sections and activities](content-structure.md) | Course → section → activity (video, quiz, notes, custom bundle); sections that choose their courses; reel previews; message button picker | Content structure |
| [Content quality checks](content-quality.md) | What the CMS flags (no video, no cover, empty sections, broken quizzes, missing translations) and where it shows | Content quality |
| [Form coach](form-coach.md) | The “Before you save” box in editors: what a form is missing, what looks odd, what to connect | Form coach |
| [Course structure and unlock rules](course-rules.md) | Sections and lessons, "one after another" or "all open", opening dates, finish-first and minimum-score rules | Unlock rules branch |
| [Interactive activities](interactive-activities.md) | Coding exercises in HTML, CSS and JS, played in the app's WebView | PR #4 |
| [Custom bundles](custom-bundles.md) | Reusable activity templates (manifest + LMSBridge), the course Activities tab, game scores and leaderboards | — |
| [Cohorts](cohorts.md) | Batches of learners taking a course together: join codes, live sessions, updates, leaderboard | Cohorts PR |
| [AI mentor](ai-mentor.md) | The floating coding mentor, its instructions, and AI providers (Claude, ChatGPT, DeepSeek, Grok, Gemini…) | AI mentor PR |
| [Web app](web-app.md) | The same app in the browser: desktop sidebar, wide layouts, keyboard shortcuts, install as an app (PWA), deploying | Web app PR |
| [Design system](design.md) | The "field notebook for coders" look: colours, fonts, components and rules for new screens | Redesign PR |
| [Reels](reels.md) | How the animated reels are made, the feed gestures (double-tap like, drag to seek, end-of-reel quiz), testing them on your computer | Reels studio branch |
| [Backend stability](backend-stability.md) | The sweep that calls every API route as every user, what the API answers when things go wrong, the health check | Stability branch |
| [Test server](test-server.md) | Put the backend, CMS and portal on your own server with one script, and build the Android app against it | Staging server PR |
| [Connected learning: next steps](connected-learning.md) | Linking activities, reels and courses in the CMS so the app suggests what to do next; link types, where they show, the flag | Connected learning Phase 1 |
| [Learning paths](learning-paths.md) | Routes through items from any course, assigned to cohorts; what counts as done; what students see | Connected learning phase 2 |
| [Learning agenda](learning-agenda.md) | Home's "Coming up", Continue and next stops on Courses, Saved beside Courses, the daily-goal chip on Reels and the animated bottom bar; the `learning_agenda` flag | Learning agenda PR |
| [AI content assistant](ai-content-assistant.md) | AI suggestions for subject and tags, next steps, duplicates and draft paths; the review queue; the `/mcp/` endpoint for AI clients | Connected learning phase 3 |
| [AI orchestra](ai-orchestra.md) | The content team that an AI client plays through `/mcp/`: roles and prompts, project status, and the programming and soft-skills course packs | Orchestra phase 0 |
| [GitHub agents](ci-fix-agent.md) | Security settings, weekly Dependabot and the capped CI-fix agent | — |
| [Connected learning plan](plans/connected-learning/README.md) | Plan for content links, next steps in the app, learning paths, AI-assisted CMS (MCP) and analytics: product spec, technical plan, tracker | Plan (Phase 0) |

Setup and API reference: [`README.md`](../README.md), [`backend/README.md`](../backend/README.md), [`cms/README.md`](../cms/README.md).
