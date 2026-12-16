# CMS guide

The CMS is where the Curiomate team builds lessons for people learning to code: courses (C++ & DSA, Python, SQL, full-stack web, AI engineering), reels, practice sets, notes and videos. This page covers how editing works. The list of pages is in [`cms/README.md`](../cms/README.md).

## Layout

The CMS follows the layout most admin tools use (Stripe, Linear, Vercel), so new team members find their way without training.

| Area | What it does |
| --- | --- |
| **Sidebar** | Pages in five groups: Overview, Content, People, Engagement, Settings. You only see the pages your role can open. Your name is at the bottom; click it for the theme (light, dark, auto) and **Log out** |
| **Top bar** | Where you are (`Content › Courses`), the sidebar button and **Search** |
| **Page header** | The page name, one line on what the page is for, and the main action (like **New course**) on the right |

### Lists and editors

The CMS follows the two-screen pattern of Strapi, Payload, Contentful and Shopify:

- **List page:** **Total / Published / Hidden** count tiles (click one to filter), a search box, then a table. Click a row to open it. Courses, sections, reels, activities, bundles, cohorts, notifications and in-app messages all work this way.
  - Each row ends in a **⋯** menu: **Edit**, **Duplicate** (activities), **Publish** / **Unpublish** (or **Turn on** / **Turn off** for messages, **Show** / **Hide** for cohorts), **Copy link** and **Delete**.
  - Tick rows to act on many at once: a bar appears above the table with **Publish**, **Unpublish** and **Delete**.
  - Publishing or unpublishing from the list shows a message with **Undo** for a few seconds.
  - **Delete is only in the list**, never inside an editor. Before anything is deleted, the CMS checks what uses it and says so: for example the lessons that go with a section, or the learners who lose progress with a course. If something still uses it (an activity placed in a section, a course with a cohort, a bundle used by activities) it says **Can't delete yet** and where it is used, and nothing is deleted. Deleting can't be undone.
  - **Copy link** copies an address that opens that item's editor straight away. Share it with your team.
  - Every editor has its own address, made from the item's permanent id: `/activities/3f2a…/edit` for an item, `/activities/new` for a new one. The browser's Back button closes the editor, and reloading the page keeps it open. Back closes without asking, so save first. Older links with a number (`/activities/12/edit` or `?open=12`) still open the right item.
- **Edit page:** everything opens as a full page; there are no pop-up panels. That includes content (courses, sections, reels, activities, bundles, cohorts, messages) and settings (feature flags, languages, team members, AI providers, notifications):
  - The top bar stays in place and its breadcrumb ends in the item (`Content › Courses › C++ & DSA Foundations`). Click **Courses** in it to go back. On a phone it shows just **Courses**.
  - Below it, the page head has a back arrow, the item's title and a **Live** or **Draft** tag.
  - The fields fill the page. Reels, bundles, notifications and in-app messages also show a phone preview on the right, for iPhone or Android, which stays in view while you scroll.
  - A **save bar** stays at the bottom of the screen:
    - Left: **Cancel**, and **Discard changes** while you have unsaved changes (it puts the form back as it was last saved).
    - Right: **Unsaved changes** or **Saved at …**, then **Save**, **Save & close**, and **Publish** or **Unpublish**. With unsaved changes these read **Save & publish** / **Save & unpublish**: one click saves and changes what learners see.
    - Notifications say **Send** / **Hide**, in-app messages **Turn on** / **Turn off**, cohorts **Show to learners** / **Hide**. A new item says **Create** and **Create & close**, and starts as a draft.
  - The back arrow, the breadcrumb or `Esc` takes you back to the list. If you have unsaved changes, the CMS asks first.
  - The sidebar and search still work while you edit. Picking another page with unsaved changes asks **Discard your changes?**; picking the page you're on returns to its list.
  - Short forms (a flag, a language) use a narrower single column.

Shortcuts:

| Keys | Action |
| --- | --- |
| `Ctrl` + `K` (`⌘` + `K` on a Mac) | Search: type part of a page name and press `Enter` |
| `[` or `Ctrl` + `B` (`⌘` + `B`) | Collapse the sidebar to icons, or expand it again. `Ctrl` + `B` works while typing too. The CMS remembers your choice |
| `Ctrl` + `S` (`⌘` + `S`) | Save the item you are editing |
| `Alt` + `↑` / `↓` | Previous or next item in the list, while editing |
| `Esc` | Close search, a menu or an editor |

Look and feel ("clean neutral"): white pages, thin grey lines, compact rows, and route green only for the main button and where you are. Menus, dialogs and the save bar move in briefly to show what changed; with **Reduce motion** turned on in your computer's settings, they appear without moving. The same brand as the learner app ([design.md](design.md)). It uses your computer's own interface font, the usual choice for admin tools: it loads instantly and looks native.

## Editing

- **Open:** click a row or a course card, or move to a row with `Tab` and press `Enter`.
- **Save:** the **Save** button, or `Ctrl` + `S` (`⌘` + `S` on a Mac).
- **Close:** `Esc`, the back arrow, **Cancel**, or the list name in the breadcrumb.
  - If you changed something, the save bar says **Unsaved changes** and the CMS asks **Discard your changes?** first.
  - Refreshing or closing the tab with unsaved changes also asks.
- **IDs** (like `cpp` or `r1`) are made from the title when you create an item and can't change afterwards. The app links to them, and learners' saved items use them.

### Subject and tags

Activity, reel and course editors have a **Subject and tags** section: subject, topic, tags, difficulty, who the item suits and how long it takes. It saves with its own **Save details** button. The lists live under **Content › Subjects & tags**. See [connected learning](connected-learning.md).

### Next steps

Activity, reel and course editors end with a **Next steps** section. There you link what students should do after this item. Each change saves at once, separately from the editor's **Save**. See [connected learning](connected-learning.md).

## Roles

| Role | Can do |
| --- | --- |
| Content viewer | See everything; editors open read-only |
| Content admin | Create, edit and delete content; moderate comments |
| Admin | Everything in the CMS, including learners, settings and team |
| Super admin | Everything, plus Django admin |

### Access per area

The role sets where someone starts. Admins can then give a Content admin or Content viewer more or less access, one area at a time, on **Team → open the person → Access**:

| Level | Means |
| --- | --- |
| **No access** | The area is hidden from their menu, and the server refuses it |
| **View** | They can see it. Switches are greyed out, there are no Add buttons, and editors open read-only |
| **Admin** | They can see it, and add, change and delete in it |

| Area | Covers | Highest level for non-Admins |
| --- | --- | --- |
| Dashboard | Numbers and charts | View (nothing to change) |
| Content | Courses, reels, activities, certificates, videos, notes, cohorts, messages, AI mentor | Admin |
| Comments | Read, hide and delete comments | Admin |
| Learners | Names, phone numbers, progress, turning accounts off | Admin |
| Settings | Feature flags, languages, login and SMS | Admin |
| Team | Staff accounts | View. Only the Admin role adds or changes people |

Examples:
- A support person who only needs to look up learners: **Content viewer** with **Learners → View**.
- A moderator: **Content viewer** with **Comments → Admin**.

Details:
- Areas that differ from the role show **Changed** in the editor, and **Custom: …** under the person's name in the Team list.
- **Reset to <role>** puts everything back.
- Changing someone's role starts them from the new role's defaults.
- Admins and Super admins always have full access, so their access can't be edited.
- Every change is recorded in **Login & security** (for example "learners none → view"). The person is signed out, and the new access applies when they sign in again.

## On a phone

- The ☰ button in the top bar opens the full menu; picking a page closes it.
- Tables show the important numbers (likes, status, scores) under each title, with no sideways scrolling.

## Comments

- **Hide** removes a comment from the app but keeps it. **Show** brings it back.
- **Delete** removes it for good.
- Hidden comments are marked **Hidden from learners**.

## Accessibility

- Every page and editor works with the keyboard alone.
- Focus moves into an editor when it opens and returns when it closes.
- The CMS respects your system's light/dark setting and "reduce motion" setting.
