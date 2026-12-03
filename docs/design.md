# Design system — "a field notebook for coders"

Curiomate used to look like most AI-generated apps: blue gradients, rounded pastel tiles, stock photos and Inter everywhere. This redesign gives it its own identity, taken from where learners actually spend their time: **an editor and a notebook**.

The same theme drives the Android, iOS and web apps (`src/theme/tokens.ts` + `src/components/ui.tsx`).

## Principles

1. **Paper and ink, one accent.** Warm paper backgrounds, near-black ink text. Vermilion is the only loud colour and means *"you are here / do this next"*: today's bar, the current lesson, progress, the Practise button.
2. **Type does the work, not decoration.** A serif for headlines, a sans for reading, a mono for labels and numbers. No gradients, no glows, no drop shadows.
3. **Things are numbered.** Sections (`01 Today's plan`), modules (`M01`), lessons (`01`, `02`…) and sign-in steps (`01 / 02`) are numbered like a table of contents, so learners always know where they are.
4. **Hairlines, not blobs.** Cards are flat with 1px rules and small radii (6–14px). Icons sit on outlined tiles, not pastel circles.
5. **Show code, not stock photos.** Sign-in shows a real editor card (`pointers.cpp`) instead of a photo; course pages open with an ink title band.

## Tokens

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Paper (`bg`) | `#F2EFE6` | `#13120E` | Page background |
| Surface | `#FAF8F2` | `#1C1B16` | Cards, inputs, sidebar |
| Ink (`text`) | `#17160F` | paper | Text, primary buttons |
| Vermilion (`brand.primary`) | `#E4572E` | `#E4572E` | Accent: current, next, progress |
| Pine (`brand.purple`) | `#24614F` | | AI mentor, activities |
| Ochre (`brand.orange`) | `#B7791F` | | Notes, streaks |

Token names (`purple`, `orange`) are kept from the old palette so no screen had to change its imports; only their values changed.

| Type | Font | Where |
| --- | --- | --- |
| Display / h1 / h2 | Instrument Serif (italic for one emphasised word) | Greetings, screen titles, section titles, big numbers |
| Body, h3, buttons | IBM Plex Sans | Everything you read |
| Overline, mono | IBM Plex Mono, uppercase, tracked | Labels, dates, counts, lesson types, code |

## Components

- **Button:** primary is ink with paper text and a → arrow; `fill` gives it a brand colour (used by in-app messages). Vermilion is kept for small "Start" actions and the Practise button.
- **SectionHeader:** mono index + serif title + hairline + mono action `SEE ALL ↗`.
- **Chip / Pill / tabs:** mono uppercase, square-ish; the active tab has a 2px vermilion underline.
- **Sidebar and tab bar:** the active item gets a 2px vermilion tick; labels in mono on phones.
- **LogoMark:** an open bracket with a vermilion cursor.

## Not done yet

- The native splash screen and app icon (`assets/`) are still the old blue artwork; they need new exports.
- Course cover images are still photos; they could become generated covers in the same style.
