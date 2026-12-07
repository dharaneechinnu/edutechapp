# Design system — "a field notebook for coders"

Curiomate used to look like most AI-generated apps: blue gradients, rounded pastel tiles, stock photos and Inter everywhere. This redesign gives it its own identity, taken from where learners actually spend their time: **an editor and a notebook**.

The same theme drives the Android, iOS and web apps (`mobile-app/src/theme/tokens.ts` + `mobile-app/src/components/ui.tsx`).

## Principles

1. **Paper and ink, one accent.** Warm paper backgrounds, near-black ink text. Vermilion is the only loud colour and means *"you are here / do this next"*: today's bar, the current lesson, progress, the Practise button.
2. **Type does the work, not decoration.** One legible family in clear weight steps. No gradients, no glows, no drop shadows.
3. **Number only real sequences.** Lessons and today's plan are numbered because their order matters; page sections are not.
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

### Typography

One family: **Atkinson Hyperlegible Next**, by the Braille Institute. It was chosen for a reason that matters here, not for looks: it keeps easily confused characters apart (`0` and `O`, `1`, `l` and `I`, `rn` and `m`). People learning to read and write code, often on small phones, are exactly who that helps. Code uses its sister face, **Atkinson Hyperlegible Mono**.

| Role | Font | Where |
| --- | --- | --- |
| `display`, `h1` | Next ExtraBold 800, tight tracking | Greetings, screen and course titles, big numbers |
| `h2`, `h3`, `title` | Next Bold / SemiBold | Section titles, card titles, buttons |
| `body`, `small`, `caption` | Next Regular / Medium | Everything you read |
| `overline` (`font.label`) | Next SemiBold, sentence case | Short labels and metadata |
| `mono` (`font.code`) | Hyperlegible Mono | **Code only**: snippets, editors, exercises, file names |

Rules (from the impeccable design skill's checks):

- **No second display face.** Hierarchy comes from weight and size steps. We dropped Instrument Serif and IBM Plex: both are on its list of fonts AI tools reach for by default.
- **No monospace as decoration.** Mono is for code, not for "technical-looking" labels.
- **No kicker labels above headings** ("01 / 02 — Sign in", a date above the greeting). Context goes under the heading.
- **No ALL-CAPS tracked labels.**
- **No coloured bar down one side of a card.** Use a full border or a tint.

## Components

- **Button:** primary is ink with paper text and a → arrow; `fill` gives it a brand colour (used by in-app messages). Vermilion is kept for small "Start" actions and the Practise button.
- **SectionHeader:** bold title and a `See all ›` action.
- **Chip / Pill / tabs:** sentence case, square-ish; the active tab has a 2px vermilion underline.
- **Sidebar and tab bar:** the active item gets a tinted background and a vermilion icon.
- **LogoMark:** an open bracket with a vermilion cursor.

## Not done yet

- The native splash screen and app icon (`assets/`) are still the old blue artwork; they need new exports.
- Course cover images are still photos; they could become generated covers in the same style.
