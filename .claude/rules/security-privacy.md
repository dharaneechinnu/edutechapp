# Security and privacy standards

Curiomate holds data about school students, many under 18. Follow OWASP ASVS (API) and MASVS (mobile) at a practical level, and India's DPDP Act 2023.

- **Collect the minimum.** Ask only for what a feature needs. Content roles never see phone numbers. Children's data needs parental consent before processing. Never use it for tracking or targeted ads.
- **Secrets** live in environment variables, never in code, `EXPO_PUBLIC_*` or `VITE_*` (those are public). AI provider keys stay on the server, encrypted (`ai_providers`).
- **Auth**: tokens in SecureStore on phones; never log tokens, OTP codes or phone numbers. Demo accounts and printed OTPs are development-only.
- **Uploads**: check type and size on the server, store outside the web root or behind permission checks, and serve files only to their owner and their teachers.
- **User content** (comments, answers, submissions) is text, never HTML. Escape it everywhere it's shown. Moderation tools exist for anything students can post.
- **Interactive activities** stay sandboxed (no `allow-same-origin` with `allow-scripts`).
- **Assessments**: correct answers never reach the client before submission.
- Run `/curiomate-security` or the `curiomate-security-reviewer` agent on any change touching auth, roles, personal data, uploads or payments.
