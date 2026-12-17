# GitHub agents: CI-fix agent, security settings and Dependabot

Small, capped helpers on GitHub. None of them merges anything. The repo is public, so GitHub Actions and the security features are free; the only limited thing is the AI credit behind the CI-fix agent, so it has caps.

## Security settings (switched on in the repo settings)

- **Secret scanning and push protection:** a commit with a key or token in it is blocked before it reaches GitHub, and leaked keys already there are flagged.
- **Dependabot alerts and security updates:** GitHub warns about, and opens a fix PR for, a library with a known security hole.
- **Delete head branches on merge:** a merged PR's branch is removed from GitHub by itself.

## Dependabot, once a week (`.github/dependabot.yml`)

Every **Monday at 06:00 India time** it checks the app, the CMS, the API and the GitHub Actions versions.

- Few and small: at most 2 open PRs for each of the app, CMS and API, and 1 for Actions. Safe minor and patch updates come in one grouped PR per area.
- **Major versions are skipped.** An upgrade of Expo, React Native, Django or Vite is a planned job, not a weekly chore.
- **Expo and React Native packages are skipped completely.** Expo fixes the versions that work in Expo Go for each SDK, so upgrade them with `npx expo install`.
- Each Dependabot PR runs the normal CI. Nothing is merged for you: read it, then merge.

## CI-fix agent (`.github/workflows/ci-fix.yml`)

**When it runs:** CI fails on a pull request from a `feature/` or `agent/` branch of this repo. Forks and Dependabot branches are never touched.

It first decides which of two things to do:

1. **Try a fix** (uses AI credit). Claude reads the failing log and `CLAUDE.md`, makes a small fix, and the workflow pushes it to the same branch and starts CI again. The PR gets a comment: "Please read the change before merging."
2. **Post the failing log** (no AI, always works). The PR gets the last lines of the failing log and a likely cause, such as a missing migration or a lint error.

**Limits** (change them at the top of the workflow file):

| Limit | Value |
|---|---|
| AI fixes a month | 8 |
| AI fixes a week | 3 |
| Tries on one PR | 2 |

When a limit is reached, or no AI key is set, it posts the failing log instead. Each AI try adds one comment to the issue "CI-fix agent usage (do not close)", which is how the limits are counted.

**What it will never push** (it stops and tells you instead):
- a change over 100 lines;
- any deleted test file;
- any line that weakens a check (`skip`, `eslint-disable`, `ts-ignore`, `noqa` and the like), because `CLAUDE.md` forbids weakening a check to get a pass.

It also never touches `.github/`, `.claude/`, `CLAUDE.md` or lockfiles, and the AI can only read and edit files. It can't run commands.

### Turn on the AI part

The log summary works without any setup. For fixes, add **one** of these secrets to the repo (you do this; it is never stored in the code):

```powershell
gh secret set ANTHROPIC_API_KEY
```

It asks for the value. If you use a Claude subscription instead of an API key, run `claude setup-token` and store the token with `gh secret set CLAUDE_CODE_OAUTH_TOKEN`.

### Turn it off

Disable the "CI fix agent" workflow under **Actions** on GitHub, or remove the secret. Without a secret it only posts logs.

### How it was checked

The workflow files parse, and the push step's guards were run against a throwaway repo: no change, a test skip (refused) and a good small fix (pushed). The decision step, which counts the usage issue, was read through but not run: it first runs the next time CI fails on a feature branch.
