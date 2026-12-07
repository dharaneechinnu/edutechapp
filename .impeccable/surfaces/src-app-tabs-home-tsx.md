---
version: 1
slug: "src-app-tabs-home-tsx"
primary_target: "src/app/(tabs)/home.tsx"
related_targets: ["src/app/(tabs)/_layout.tsx","src/app/course/[id].tsx","src/app/exercise/[id].tsx","src/app/result.tsx","src/components/ui.tsx","src/theme/tokens.ts"]
---

# Learner app: route board

Scope: the Expo learner app (Home, tab bar, course, exercise feedback, result; other screens inherit tokens and components). Visitor mode: Operate. Audience: coaching-institute students learning to code on budget Android phones, English and Tamil. Task: take today's next short study step. Constraints: Expo Go compatible, light and dark themes, Tamil line heights, CMS controls content.

Unresolved: white-label per institute (institute name slot in the top bar shows the app name until decided).

## Direction contract

THESIS: The course is a bus route and today's lesson is the next stop, lit on the board. Refuses the category default of a dashboard of tiles, stat cards and a fake week chart.

OWN-WORLD: Route green shell #0A6B4B, board black #121416 with LED amber #FFB020 used only on the board, white ground (dark: near-black #0F1214), fare-ticket colours per track (pink, blue, yellow, lilac, orange). Stops: solid green done, ringed black current, dashed grey upcoming. Mukta Malar for all text in both scripts, Doto only for LED route numbers. Flat, 1px lines, no glow, no gradients.

STORY: The learner opens the app, sees one lit "next stop" with time and stops to certificate, taps one button, finishes, watches the bus move to the next stop, and comes back tomorrow.

FIRST VIEWPORT: Green top bar with app name and streak flame; full-width black LED board with route number (track + stop) and stacked Tamil/English next-stop label, meta line; the vertical route of the current course with 4 stops and a bus token on the current stop; one primary button "Start · 6 min"; a ticket strip for today's goal; tab bar Route, Library, Practise (centre), Reels, Me.

FORM: Chennai bus route board, grounded list position 4, seed: efc47aae9c6f687c. Raises: one decision at a time (airport wayfinding); state as line form not hue (emission rail); stepped track-length bar in Library (tab manual).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
