---
name: Curiomate
description: A learner app drawn as a Chennai bus route board, where today's lesson is the next stop lit in LED amber.
colors:
  route-green: "#0A6B4B"
  board-black: "#121416"
  board-line: "#30353A"
  led-amber: "#FFB020"
  led-dim: "#FFCF73"
  ticket-pink: "#B8215A"
  ticket-blue: "#1F5FC2"
  ticket-ochre: "#8A6A00"
  ticket-lilac: "#5B3CC4"
  ticket-orange: "#A84A06"
  signal-red: "#C8322A"
  danger-text: "#B42D22"
  danger-soft: "#FBE6E3"
  paper: "#FFFFFF"
  surface-2: "#F1F5F3"
  selection: "#E3F1EB"
  line-soft: "#E2E8E5"
  line: "#C9D3CE"
  ink: "#14171A"
  ink-2: "#323B38"
  muted: "#4D5955"
  dim: "#5F6B67"
  stop-upcoming: "#9FB3AB"
  night-bg: "#0F1214"
  night-surface: "#171B1D"
  night-surface-2: "#1E2427"
  night-line: "#343E42"
  night-text: "#EEF1EE"
  night-muted: "#A3AEAA"
  night-route-text: "#5FD1A4"
  night-stop-upcoming: "#56635E"
typography:
  display:
    fontFamily: "Mukta Malar"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: "42px"
  headline-lg:
    fontFamily: "Mukta Malar"
    fontSize: "27px"
    fontWeight: 800
    lineHeight: "36px"
  headline-md:
    fontFamily: "Mukta Malar"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: "30px"
  headline-sm:
    fontFamily: "Mukta Malar"
    fontSize: "19px"
    fontWeight: 700
    lineHeight: "26px"
  title:
    fontFamily: "Mukta Malar"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: "23px"
  body:
    fontFamily: "Mukta Malar"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  body-strong:
    fontFamily: "Mukta Malar"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
  small:
    fontFamily: "Mukta Malar"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "21px"
  label:
    fontFamily: "Mukta Malar"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "19px"
  led-numeral:
    fontFamily: "Doto"
    fontSize: "30px"
    fontWeight: 900
    lineHeight: "40px"
rounded:
  sm: "8px"
  md: "12px"
  lg: "14px"
  xl: "16px"
  pill: "999px"
spacing:
  gap-sm: "8px"
  gap-md: "12px"
  block: "18px"
  gutter: "20px"
  section: "26px"
components:
  button-primary:
    backgroundColor: "{colors.route-green}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
    height: "52px"
  button-danger:
    backgroundColor: "{colors.signal-red}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
    height: "52px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
    height: "52px"
  button-ghost:
    textColor: "{colors.route-green}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    height: "52px"
  chip:
    textColor: "{colors.ink}"
    rounded: "22px"
    padding: "0 15px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "22px"
    padding: "0 15px"
    height: "44px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.xl}"
  icon-button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "44px"
  top-bar:
    backgroundColor: "{colors.route-green}"
    textColor: "{colors.paper}"
    typography: "{typography.headline-sm}"
    padding: "8px 20px 12px"
  led-board:
    backgroundColor: "{colors.board-black}"
    textColor: "{colors.led-amber}"
    typography: "{typography.led-numeral}"
    padding: "14px 20px 16px"
  route-code-badge:
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "6px"
    height: "32px"
    width: "48px"
  route-stop-row:
    typography: "{typography.title}"
    rounded: "10px"
    height: "64px"
  tab-bar:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.muted}"
    height: "62px"
---

# Design System: Curiomate

## Overview

**Creative North Star: "The Route Board"**

The app is a city bus route. A course is a route with numbered stops, today's lesson is the next stop, and the screen leads with what a commuter reads at a stop: a black LED board showing the route code and the destination in amber dot-matrix, with the stops drawn on a single vertical line beneath it. One decision is in front at a time. The learner reads the board, presses one green button, and comes back tomorrow to see the bus one stop further on.

The material is printed transit stock. Surfaces are flat white (near-black at night) with 1px lines, a route-green shell carries the top bar and every primary action, and the board is the only dark, lit object. Colour per track comes from fare tickets: each course gets one ticket colour deterministically from its tag, used as a solid fill that always carries white text. Progress is shown by line form (solid, ringed, dashed), never by hue alone, so it reads in both themes and for colour-blind learners.

The app ships in English only today, but the type system stays ready for Tamil. One family, Mukta Malar, sets every Tamil and Latin glyph, with line heights near 1.4 to 1.5 so Tamil vowel signs never clip. Doto appears only where an LED panel would show numerals. Density is calm: one board, one route, one button, one ticket per screen region.

**Key Characteristics:**
- Route-green shell, board-black LED panel, amber lettering only on the board.
- Fare-ticket fills per track, assigned by `ticketFor(tag)`; route codes from `routeCode(tag)` ("Data Science" to "DS").
- State as line form: solid green + filled stop = done, black ring = current, dashed grey + hollow stop = upcoming or locked.
- Flat surfaces, 1px lines, no shadows, no glow, no gradients.
- Mukta Malar for all text in both scripts; Doto for LED numerals only.
- 44pt minimum touch targets; 52pt primary buttons; 64pt list rows.

## Colors

A white-and-green transit palette with one black lit panel, plus five fare-ticket colours that tell tracks apart.

### Primary
- **Route Green** (route-green): the shell. Top bars on Home and Course, every primary button, done stops and their solid line, the bus wheels, the Practise tab button, active tab indicator, success toast mark. White on it is 6.4:1. In dark theme the fill stays the same; green *text* switches to night-route-text.

### Secondary
- **Board Black** (board-black): the LED destination board, the bus body, code panels in exercises (fill-in and MCQ code), and the streak tile on Result. The one dark object on a light screen.
- **Board Line** (board-line): the board's bottom rule and the frame around the route-number cell.
- **LED Amber** (led-amber): the board's route number and destination title, the bus window, the dot in the logo mark. (The live streak fire on Home uses its own fire colours: red edge, orange body, yellow core, a white-hot spark at the base. It is drawn fresh each frame at a calm pace: the base stays put, ripples rise, the top splits into tips, a warm glow breathes and small embers drift up. See `components/LiveFire.tsx`.) Never under body text on a light ground.
- **LED Dim** (led-dim): the "Next stop" label on the board.

### Tertiary (fare tickets)
- **Ticket Pink** (ticket-pink), **Ticket Blue** (ticket-blue), **Ticket Ochre** (ticket-ochre), **Ticket Lilac** (ticket-lilac), **Ticket Orange** (ticket-orange): one per track, chosen by hashing the course tag. Used as solid fills under white text: the "Today" stub of the ticket strip and the route-code badge on "Your other routes". Each has a soft stub tint and a dark text pairing in `tokens.ts` for light-ground use.
- **Signal Red** (signal-red): destructive and wrong-answer button fill (white 5.3:1). Danger text and soft feedback ground use danger-text and danger-soft.
- Lilac doubles as the info toast mark; orange doubles as the blocked toast mark, the notification badge, and the sub-50% result ring.

### Neutral
- **Paper** (paper): light-theme ground and card surface.
- **Surface 2** (surface-2): pressed-row fill.
- **Selection** (selection): chosen-but-unchecked answer ground, green-soft feedback.
- **Line Soft / Line** (line-soft, line): card borders and row dividers; outline buttons, chip borders and the ticket strip frame.
- **Ink, Ink 2, Muted, Dim** (ink, ink-2, muted, dim): text ramp. Ink is also the current-stop ring and the selected chip fill.
- **Stop Upcoming** (stop-upcoming): dashed line and hollow ring for stops not yet reached.
- **Night set** (night-bg through night-stop-upcoming): the dark theme. Same roles, near-black ground #0F1214, lighter green and red for text.

### Named Rules
**The Board-Only Amber Rule.** LED amber and LED dim are drawn on board black and nowhere else, except the streak flame and the logo dot, which are marks, not text.

**The White-On-Fill Rule.** Every fill that carries white text (route green, signal red, all five ticket fills) clears 4.5:1. A new fill joins the palette only after it passes.

**The Line-Not-Hue Rule.** Progress state is carried by line form and stop shape first; colour reinforces it, never carries it alone.

## Typography

**Body Font:** Mukta Malar (400, 500, 600, 700, 800), covering Tamil and Latin in one family.
**Display Font:** Mukta Malar ExtraBold (800).
**LED Font:** Doto Black (900), LED numerals only.
**Code:** platform monospace, inside board-black code panels.

**Character:** One sturdy humanist sans for both scripts so a Tamil line and an English line sit at the same weight and rhythm; a dot-matrix face held back for the single place a real bus would use one.

### Hierarchy
- **Display** (800, 32px, 42px): result score and rare hero numbers.
- **Headline lg** (800, 27px, 36px): course title in the green header, result title, exercise question.
- **Headline md** (800, 22px, 30px): back-header titles, ticket minute count.
- **Headline sm** (700, 19px, 26px): app name in the top bar, section titles, module headings, sheet titles.
- **Title** (700, 16px, 23px): stop titles, list item titles, button labels, inline actions in green.
- **Body** (400, 16px, 24px) and **Body strong** (600): reading text and answer options.
- **Small** (400, 14px, 21px): ticket punch lines, secondary sentences.
- **Label** (500, 13px, 19px): stop meta ("Stop 4 · Watch · 6 min"), counts, captions. Sentence case, no tracking.
- **LED numeral** (Doto 900, 30px, 40px): route code plus stop number on the board ("DS 04").

### Named Rules
**The Tamil Headroom Rule.** Line height never drops below about 1.4x size; Tamil vowel signs above and below the line must not clip. A size change carries its line height with it.

**The One-Family Rule.** Mukta Malar sets every word in both scripts. Doto is for LED numerals on the board and nowhere else; no system display face stands in for either.

## Layout

Single column, phone-first (tablet not supported). The screen gutter is 20px (16px inside the course header and sticky footer). Full-bleed bands stack at the top: green top bar under the status bar, then the LED board edge to edge, then gutter-padded content. Vertical rhythm: 18px between a band and the first content row, 26px before a new section or the ticket strip, 14px between a route and its button, 8 to 12px gaps inside rows.

Home's first viewport is fixed in order: top bar (app name, streak, search, notifications), board, current route with four stops around the current one, one primary button "Start · N min", the ticket strip. Lists below are hairline-divided rows, not cards. Course screens put the primary action in a sticky footer over the tab bar region with a 1px top line. Bottom space of about 110px clears the tab bar.

The app name occupies the top bar's identity slot until the white-label decision in PRODUCT.md (per-institute name, logo and colours vs one Curiomate app) is made. Any per-institute theming must swap route green and the name without breaking the White-On-Fill Rule.

## Elevation & Depth

Flat. No shadows, no glow, no gradients on any shipped surface in this world, with one exception: the Reels video feed (see below). Depth comes from three things: the dark board against the light page, 1px lines (line-soft for cards and dividers, line for interactive outlines), and a pressed-state fill (surface-2). Modals use a translucent overlay and a sheet with large top corners, not a lifted shadow.

### Named Rules
**The Printed Stock Rule.** Surfaces sit flat like printed board stock: a 1px line, never a shadow. If something needs to stand out, it goes dark (board black) or green, it does not float.

## Shapes

Gently rounded rectangles on a small scale: 8px for small cells, 12px for buttons, 14px for the ticket strip and stat tiles, 16px for cards, full pills for chips, streak capsule and icon buttons. Stops are 22px circles on a 4px line. The route-code badge is a squarer 6px rectangle like a painted route number; the board's number cell is a 6px frame with a 2px board-line border. The ticket strip splits stub from body with a 1.5px dashed rule, a perforation. Bottom sheets round their top corners to 30px.

## Components

### Buttons
Confident, full-width slabs that name the next action and its cost ("Start · 6 min").
- **Shape:** 12px radius, 52px minimum height, 18px side padding, optional 18px Feather icon before the label.
- **Primary:** route-green fill, white title-weight label.
- **Danger:** signal-red fill, white label; used for "Continue" after a wrong answer.
- **Outline:** transparent with a 1.5px line border, ink label ("Retry", "Quit").
- **Ghost:** no fill, green label.
- **Press:** scales to 0.97 on a quick spring; disabled drops to a line-soft fill with dim label at 55% opacity.

### Chips
- **Style:** 44px tall pills, 1.5px line border, transparent ground, semibold 14px label.
- **Selected:** ink fill with paper label, the same black as the current-stop ring.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** paper (night-surface in dark).
- **Shadow Strategy:** none; see Elevation.
- **Border:** 1px line-soft.
- **Internal Padding:** 12 to 16px.
Stat tiles on Course "About" and Result are borderline cards: 14px radius, 1px line-soft, 84 to 92px tall, muted Feather icon over a headline-sm value.

### Navigation
- **Top bar:** route-green band under the status bar (status icons go light), app name in headline-sm ExtraBold white, controls as 44px pills and circles in 22% black over green.
- **Tab bar:** Route, Library, Practise (centre), Reels, Me. 62px plus safe area, nav-bg with a 1px top line. 22px Feather icons over 11px bold labels; active tab turns green and gets a 28 x 3px green tab mark at the top edge. Practise is a 52 x 30px route-green rounded block with a white zap. On Reels the bar turns pure black with white icons, labels and tab mark, so it sits under the video like a phone's own reels feed.
- **Tab bar motion:** each tab icon acts out its tab once when the tab is picked (`components/TabIcon.tsx`), drawn on Feather's 24-unit grid so it looks the same at rest. Route: the arrow swings left about 28 degrees and springs back to point ahead with a small step forward. Courses: a page lifts off the right of the open book and turns over onto the left (360ms), and the book gives a small bounce as it lands. Reels: the film strip rolls up one frame (420ms), the way the feed moves on a swipe. Games: a dart flies into the bullseye (170ms), the rings ripple from the centre out, and the dart fades. The tab mark grows out from the middle on a spring; the icon squeezes to 0.88 under the finger; Practise sinks to 0.92 and its bolt gives a quick jolt on the tap. Only transform and opacity animate (native driver), so nothing shifts. Moves play only on a change of tab, never on a repeat tap, and stop the moment the tab is left. A light selection haptic marks the change on phones. Under Reduce Motion only the colour changes.
- **In-page tabs (Course):** title-weight labels, active in ink with a 3px green underline on a 1px line-soft rule.

### LED Board (signature)
Full-width board-black panel, 14/20/16px padding, 1px board-line rules top and bottom. Top row: route number in Doto amber inside a 2px framed cell (min 88px wide), then the "Next stop" label in led-dim. Below it, the destination title in 22px extra-bold amber, two lines max. Optional meta line below in a cool grey. It is announced as a header ("Next stop: ..."). When the destination changes the lettering blinks twice (four 90ms steps), skipped under Reduce Motion.

### Route Line (signature)
A course drawn as a bus route. Three lanes left to right: the runner, the 4px line with 22px stop marks, then title and label meta. Done: solid green line in and out, filled green stop with a white check. Current: 4px ink ring on the page ground. Upcoming: dashed (6/6) stop-upcoming line, 3px hollow ring. Locked: same as upcoming with a 9px lock in the ring; tapping it raises a "blocked" toast. Rows are 64px minimum, rounded 10px, surface-2 when pressed, and expose title, meta and state to screen readers. A small runner (the learner: route-green shirt, amber shoes) stands at the current stop and runs in place, limbs swinging on a steady sine-wave clock so the motion never stops dead; it glides to a new current stop over 550ms exponential ease-out. Under Reduce Motion it holds one pose and is set in place instantly.

### Ticket Strip
Today's goal as a fare ticket: 14px radius, 1px line frame. A 92px stub in the course's ticket fill holds "Today", the minute goal and "min goal" in white; a dashed perforation separates it from the body, where each task is a 48px punch row with a 20px ring that fills green when done. A label line counts "N of M punched".

### Toast
Ink pill (16px radius) above the tab bar, paper text, with a 24px round mark: green check for success, lilac info for info, orange lock for blocked. Fades and rises 20px over 220ms; announced politely.

### Exercise answers
Answer options are 58px, 16px-radius blocks with a 2px border: line at rest, green border + selection ground when chosen, green border + green-soft when correct, danger border + danger-soft when wrong. Code and fill-in blanks sit on board-black panels in monospace; the blank is a dashed frame that goes solid amber when filled. The feedback panel rises from the bottom in green-soft or danger-soft.

## Do's and Don'ts

### Do:
- **Do** lead each learning screen with one lit next step: the board, the route, one primary button that names the time cost.
- **Do** pick a track's colour with `ticketFor(tag)` and its board code with `routeCode(tag)`; never hand-assign hues per course.
- **Do** carry progress with line form and stop shape (solid, ring, dashed), with colour as reinforcement.
- **Do** keep every white-text fill at 4.5:1 or better in both themes.
- **Do** give every tappable thing at least 44pt (buttons 52pt, list and stop rows 64pt, punch rows 48pt), using hitSlop for inline text actions.
- **Do** use Feather line icons or drawn SVG marks (flame, bus, logo) for every icon.
- **Do** honour Reduce Motion: skip the board blink, place the runner instantly and hold it still, keep the streak flame still, keep the tab icons still, shorten fades and drop their travel.
- **Do** keep Tamil line heights at about 1.4x or more and let text wrap rather than truncate titles to one line on the board.

### Don't:
- **Don't** put LED amber anywhere except on board black (the flame and logo dot excepted).
- **Don't** use emoji or unicode symbols as icons.
- **Don't** add tracked uppercase eyebrows or kicker labels above headings.
- **Don't** use side-stripe borders (a thick coloured left edge) on cards, callouts or banners.
- **Reels feed (the one exception to flat):** full-bleed vertical video on #000, built on the pattern learners know from Instagram Reels and YouTube Shorts. Controls float over the picture with no plates or cards: For you / Saved as white text tabs with a 22 x 2.5px underline (top left), sound toggle (top right), a right rail of 30-32px white Ionicons with 13px counts, and the track's ticket square (44px, 2px white border) at the foot of the rail where a music app shows its record. Bottom left: course avatar (34px ticket circle) + course name + an outlined Open button, 17px bold title, 2-line caption with more/less, then a quick-check pill on rgba(0,0,0,0.5) and the topic · length. Legibility comes from two black scrims (top 150px at 45%, bottom 360px at 62%, deepening to 85% when the caption opens) and a 0/1/4px text shadow on white text. These scrims and text shadows are allowed on video only. Double tap drops a red heart where the finger landed (spring in, float up and fade; skipped under reduced motion); one tap pauses. A 2px white playback line runs along the bottom edge.
- **Don't** add shadows, glow, or gradients; surfaces are flat with 1px lines. Only the Reels video feed uses scrims and text shadows, and only over moving video.
- **Don't** build Home as a dashboard of hue-coded tiles or draw a placeholder week chart; the week chart appears only when there is real activity.
- **Don't** use a second display face; Doto is for LED numerals only.
