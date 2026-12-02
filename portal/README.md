# Curiomate certificate portal

The public website where anyone (an employer, a college, a recruiter) checks that a Curiomate certificate is real. Learners share links like `https://verify.curiomate.app/c/CM-7K3D-9QX2` on LinkedIn and in their CV.

- `/`: type a certificate ID to look it up.
- `/c/<ID>`: one certificate.
  - **Valid:** a "Verified" banner, the certificate image, name, course, issue date and ID, plus **Add to LinkedIn**, **Copy link** and **Image** buttons.
  - **Revoked:** a red banner.
  - **Unknown ID:** a "not found" page with the search box.

It's a static React site. Every visit asks the API live (`GET /api/certificates/verify/<ID>/`), so a revoked certificate shows as revoked at once.

## Run it

```bash
cd portal
npm install
npm run dev        # http://localhost:5174 (forwards /api to the API on :8000)
```

## Deploy

1. Set `VITE_API_URL` to the API address (see `.env.example`), then `npm run build`.
2. Host `dist/` on any static host. Every path must serve `index.html`:
   - `public/_redirects` covers Netlify and Cloudflare Pages.
   - `vercel.json` covers Vercel.
3. On the API, set `PUBLIC_SITE_URL` to this site's address (for example `https://verify.curiomate.app`). Certificate links in the app and CMS then point here.

Checks: `npm run build` and `npm run lint`.
