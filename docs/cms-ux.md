# CMS UX: what changed and why

This page explains the CMS's user-experience improvements: what was wrong, what we changed, and the rule behind each change. It covers PR #12, the professional layout, the standard list and edit views, and the UX review.

The review used [impeccable](https://impeccable.style)'s `critique` method: Nielsen's 10 usability heuristics, a cognitive-load checklist, and its slop detector. The impeccable plugin is now enabled for this repo (see [Design tooling](#design-tooling)).

## 1. Shell: you always know where you are

| Before | After | Why |
| --- | --- | --- |
| A flat list of 17 links | Links grouped under **Content, People, Engagement, Settings** | Grouping cuts a 17-item scan to 4 groups of up to 6 (cognitive load: chunking) |
| Only the page title showed where you were | A **breadcrumb** in the top bar: `Content › Courses › C++ & DSA Foundations` | Heuristic 1, *visibility of system status*: you can always see your location |
| You had to click through the sidebar to move around | **Search** (`Ctrl K` / `⌘ K`) jumps to any page | Heuristic 7, *flexibility and efficiency*: a shortcut for experts that doesn't get in a beginner's way |
| The sidebar was always full width | `[` collapses it to icons, and the CMS remembers your choice | More room for wide tables |
| Each page explained itself differently | Every page has a heading plus **one** line saying what it's for | Heuristic 4, *consistency* |

## 2. Lists and editors: one pattern everywhere

This is the two-screen pattern used by Strapi, Payload, Contentful and Shopify.

- **List page:** **All / Live / Draft** tabs with counts, a search box, then a table. Click a row to open it.
  - Courses used to be a card grid. It is now a table, so you can compare lessons, learners and engagement in one place.
- **Edit page:** every item opens as a full page.
  - There are **no pop-up side panels any more**, even for short forms like feature flags. One way of editing means nothing to re-learn (heuristic 4).
  - The fields sit on the left. A sidebar on the right shows **Status**, with the "Show in app" switch and what it means for learners, and **Details**.
  - Publishing lives in the sidebar and never scrolls out of reach. It is also clear what learners see (heuristic 2, *match with the real world*).
- **Top bar:** it stays put while you edit, and its breadcrumb ends with the item's title. Click the list's name in it to go back.

## 3. Safe editing: you can't lose work by accident

Heuristic 5, *error prevention*:

- An **Unsaved** label appears as soon as you change something.
- If you have unsaved changes, the CMS asks **Discard your changes?** before you leave. That covers `Esc`, the back arrow, Cancel, the breadcrumb, the sidebar and Search.
- Refreshing or closing the tab with unsaved changes asks too.
- `Ctrl S` / `⌘ S` saves.
- Read-only roles see "View only", with Close in place of Save and Delete.

## 4. From the UX review

The review found five issues. All five are fixed.

| # | Finding | Heuristic | Severity | Fix |
| --- | --- | --- | --- | --- |
| 1 | Work waiting on the team was hidden. A certificate waiting for review only showed inside the Certificates page, so nobody saw it unless they went looking | 1, *visibility of status* | P1 | The dashboard now opens with **Needs your attention**: certificates to review and draft courses, reels and activities, each with a count, what it means and a link. The sidebar shows a vermilion count on **Certificates**, refreshed on every page change. When nothing is waiting, it says you're all caught up |
| 2 | Cohorts, In-app messages, Certificates and AI mentor said what the page was for twice: a one-liner under the title, then a paragraph repeating it | 8, *minimalist design* | P2 | One description per page. The longer, more useful text replaces the one-liner |
| 3 | **Who can do what** on the Team page marked roles with thick coloured bars down the left of each card. That is a common AI-template look, and impeccable's detector flagged it | 8 | P3 | Each role card has a full border and a coloured dot. The indent still shows the hierarchy |
| 4 | The banner preview in In-app messages had a left-edge bar, but the real banner in the app has a full 1px border. The preview didn't match what learners see | 2, *match with the real world* | P2 | The preview now uses the same full border as the app |
| 5 | Short forms opened as pop-up panels while content opened as pages | 4, *consistency* | P2 | Everything opens as a page (section 2) |

**Detector result:**
- After the fixes, `npx impeccable detect cms/src` finds **0** issues, down from 2.
- A scan of the live login page is also clean.
- Pages behind the login were checked with the source rules only, because the detector can't sign in.

## Design tooling

`.claude/settings.json` enables the **impeccable** plugin from the `pbakaus/impeccable` marketplace. Claude Code asks once to install it when you trust the folder. After that:

- `/impeccable critique <page>`: a scored UX review.
- `/impeccable audit <page>`: accessibility, performance, theming and responsive checks.
- `/impeccable polish <page>`: a final pass before shipping.
- `npx impeccable detect cms/src`: the slop detector, with no agent needed. It also runs in CI with `--github` or `--sarif`.

The plugin adds hooks that run impeccable's checker after each UI edit. Turn the plugin off in `/plugin` if you don't want that.
