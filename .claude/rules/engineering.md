# Engineering standards

- Match the surrounding code: naming, file layout, comment style (comments say why, in plain words).
- TypeScript strict; no `any` without a reason in a comment. No unused code or commented-out blocks.
- Keep the app working with no server (`EXPO_PUBLIC_API_URL` empty → sample data in `mobile-app/src/data/`).
- Add packages to the app with `npx expo install`, and only when an Expo module or existing dependency can't do the job.
- Small, focused changes; one concern per commit, in the `Area: what changed` style.
- Update `docs/` and the `docs/README.md` table when behaviour staff or teachers rely on changes. Update `README.md` when setup or screens change.
- Never skip, weaken or delete a test or check to get a pass. Report real results, including what didn't run.
