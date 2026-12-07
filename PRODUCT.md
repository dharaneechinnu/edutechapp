# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

The product has three surfaces: a cross-platform mobile app (Expo / React Native, Android and iOS), a staff web CMS, and a public certificate-verify website. The mobile app uses **one Curiomate brand look on both Android and iPhone**, not per-OS native styling (confirmed 2026-12-03). Android is the larger audience in practice; iPad/tablet is not supported (`supportsTablet: false`).

## Users

Curiomate is positioned as a **SaaS product for coaching institutes** (confirmed 2026-12-03): an institute runs its courses through Curiomate, and its students learn on the mobile app.

- **Learners (mobile app):** students of the coaching institute learning to code and build a tech career: school and college students, career switchers and working developers. They study in short sessions on their phones, often in English and Tamil.
- **Institute staff (CMS):** Super admin, Admin, Content admin and Content viewer roles. They write courses, lessons, practice sets and reels, review projects, release certificates, moderate comments, send notifications and in-app messages, and switch features with flags.
- **Verifiers (portal):** employers, colleges and recruiters who open a shared certificate link to check that it is real.

## Product Purpose

Give a coaching institute one platform to teach coding: short video lessons, notes with code, practice sets, 60-second coding reels, streaks and XP to keep learners coming back daily, and verifiable certificates when they finish. Success is learners practising every day, finishing courses, and earning certificates employers trust.

## Positioning

A coaching-institute SaaS, not a generic MOOC: the institute controls its content and learners from a CMS, ships changes without app releases (feature flags, in-app messages), and issues certificates that anyone can verify live. Content is bilingual (English and Tamil) with English fallback.

Open decision: whether Curiomate is white-labelled per institute (each institute's own name, logo and colours) or one Curiomate-branded app serving many institutes. Not yet decided; do not design as if either is settled.

## Operating Context

- Tracks: C++ & DSA, Python for Data Science, Data Analysis (Excel, SQL, Power BI), Full Stack Web (MERN), AI Engineering with LLMs.
- Learner sign-in is by mobile number and SMS code (Indian numbers); no registration form. Onboarding captures name, stage, interests, daily goal and reminder.
- App tabs: Home, Library, Practise (centre button), Reels, Settings. Learning screens: course, video player, note reader, exercise (MCQ, fill in the code, true/false), result. Also notifications, streak, privacy, search, certificates.
- Interactive activities (HTML/CSS/JS bundles) run in a sandboxed WebView.
- Staff work in the CMS on desktop browsers mostly, sometimes on a phone (it has a mobile menu).
- The app shows its last saved copy offline, then refreshes from the API.

## Capabilities and Constraints

- Stack: Expo SDK 57 + Expo Router + TypeScript (app); React + Vite + TypeScript (CMS, portal); Django 5.2 + DRF (API).
- The app must keep running in Expo Go; native modules beyond Expo Go's bundle need a development build.
- Light, Dark and System themes are supported in the app.
- English is required for all content; other languages (Tamil now, Hindi possible) fall back to English per field.
- Still simulated today: video playback (a timer over the cover), Ask AI / Ask a doubt answers, the weekly-minutes chart.
- Staff permissions are role-based; content roles never see learner phone numbers.

## Brand Commitments

- Name: Curiomate. Existing app icon and splash use blue `#2F5BEA` (dark splash `#0B1220`). The user asked for a **full new look**, so the current visuals are evidence, not a binding identity; only the name is committed.

## Evidence on Hand

- Real course content seed: `backend/seed/content.json` (5 courses, videos, notes, reels, activities).
- Certificate fonts including Tamil: `backend/certificates/fonts/`.
- Team docs: `docs/` (feature flags, certificates, in-app messages, interactive activities, CMS guide).
- No real institute names, testimonials, learner counts, pricing or partner logos exist. Do not invent them.

## Product Principles

1. Daily habit first: every screen should make the next short study step obvious.
2. The institute stays in control: anything a learner sees should be changeable from the CMS without an app release.
3. Bilingual by default: layouts must hold Tamil text, which runs longer and taller than English.
4. Trust is earned in the open: certificates, progress and scores are real and verifiable, never decorative.
5. Works on budget phones and patchy networks: offline copy, light payloads, fast first paint.

## Accessibility & Inclusion

Tamil script must render at readable sizes with adequate line height. Learners range from school age to working adults, so plain language and clear contrast matter; no product-specific WCAG level has been set.
