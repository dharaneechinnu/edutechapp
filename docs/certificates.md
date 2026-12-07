# Certificates

Learners who finish a course get a certificate they can share on LinkedIn or a CV. Anyone can check it is real on the verify portal.

The team decides, per course, how it's released:

| Release | When the learner gets it | Good for |
| --- | --- | --- |
| **Auto** | The moment they finish every lesson | Foundation courses (C++ & DSA, SQL basics) |
| **Manual** | After the team reviews and releases it | Courses where you want to check the work |
| **Manual + project** | After they submit a project link (GitHub, live site) and the team approves it | Project-based courses (Full Stack, AI Engineering) |

## Set it up in the CMS

CMS → **Certificates**.

1. **Designs → New design.**
   - Upload the certificate background: PNG or JPG, landscape A4, ideally 3508×2480. Leave empty space for the text.
   - Drag **Learner name**, **Course title**, **Date issued** and **Certificate ID** into place. **Course length** and **Verify link** are optional.
   - For each field, set size, colour, alignment, font (Clean or Classic) and bold. Arrow keys nudge the selected field.
   - **Exact preview** draws it the way the server will. **Preview with a Tamil name** checks Tamil names.
2. **Courses → Add to a course.**
   - Pick the course and design, and choose **Auto release** or **Manual release**.
   - For manual, tick **Ask for a project** and write what to build. Learners see this brief in the app.
   - If learners finished the course before you added the certificate, **Give it to them** issues theirs. Manual courses send them to review instead.
3. **Review.** Manual certificates wait here.
   - **Waiting for review:** open the project link and read the note, then **Release** or **Send back** with a note on what to fix. The learner sees the note and can send it again.
   - **Waiting for project:** learners who finished but haven't sent a project yet.
   - **Sent back:** waiting for the learner to fix and resend.
4. **Issued.** Search by name or certificate ID. View, download the PDF, or open the verify page.
   - **Revoke** with a reason: the verify page then says it was revoked.
   - **Restore** makes it valid again.

The switch on a course stops new certificates. Ones already issued stay valid.

## In the app

- **Course screen:** shows **Earn a certificate** and how it's released.
- **Finishing the last lesson** shows a message: the certificate is ready, or send your project, or it's being reviewed.
- **Settings › Certificates:** every certificate and where it stands. It also lists courses that give one.
- **A certificate:** the image, its ID and date, **Share** (sends the verify link), **PDF** and **Verify page**.
- **Project:** for courses that need one, the learner sees the brief, pastes a link and adds a note. If it's sent back, they see the team's note and can send it again.

## What's printed

- The learner's name from their profile.
- The course title.
- The release date.
- A unique ID like `CM-7K3D-9QX2`. IDs never use 0/O or 1/I.

These are frozen when the certificate is issued.

- **Long names** shrink to fit.
- **Tamil names** use a Tamil font automatically.

The PNG and PDF are made on the server, so they look the same everywhere.

## Verify portal

The **verify portal** is a separate public website in `portal/` (React, static hosting). Employers, colleges and recruiters use it to check a certificate.

- **`/`:** type a certificate ID. It auto-formats as `CM-XXXX-XXXX`.
- **`/c/<ID>`:** the result.
  - **Valid:** a "Verified" banner, the certificate image, name, course, issue date and ID, plus **Add to LinkedIn** (fills in LinkedIn's "Add certification" form), **Copy link** and **Image**.
  - **Revoked:** a red banner.
  - **Unknown ID:** a "not found" page with the search box.
- **Live check:** every visit calls `GET /api/certificates/verify/<ID>/`, so a revoke shows at once.

Set `PUBLIC_SITE_URL` on the API to the portal's address (for example `https://verify.curiomate.app`). It's required in production, and certificate links in the app and CMS use it. See [`portal/README.md`](../portal/README.md) to run and deploy it.

## For developers

- **Backend:** `backend/certificates`.
  - **Models:** `CertificateDesign`, `CourseCertificate` (the rule) and `Certificate`, with statuses `awaiting_project`, `pending`, `issued`, `rejected` and `revoked`.
  - **Issuing:** a `post_save` signal on `LessonDone` calls `service.course_progress()` after the database commit. A failed render is logged and never undoes the learner's progress.
  - **Drawing:** `render.py` uses Pillow with the bundled fonts: Inter, DejaVu Serif and Noto Sans Tamil, all OFL or free licences. With `libfribidi0` installed (it's in the Dockerfile), Tamil is shaped correctly.
  - **Starter data:** `python manage.py seed_certificates` (run by `seed_demo`) adds the "Curiomate classic" design, C++ (auto) and Full Stack (manual + project).
- **App:**
  - `mobile-app/src/app/certificates.tsx` and `mobile-app/src/app/certificate/[id].tsx`.
  - `mobile-app/src/certificates/` (data hook, course card, status pill).
- **Tests:** `backend/tests/test_certificates.py`.
