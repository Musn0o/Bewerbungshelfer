# Bewerbungshelfer

**Free, privacy-first help for your Ausbildung application — right in your browser.**

[![Live App](https://img.shields.io/badge/Live%20App-Open-brightgreen)](https://bewerbungshelfer-six.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Built with Vite · React · TypeScript · Tailwind](https://img.shields.io/badge/Built%20with-Vite%20%C2%B7%20React%20%C2%B7%20TypeScript%20%C2%B7%20Tailwind-646CFF)](#tech-stack)
[![100% client-side](https://img.shields.io/badge/100%25%20client--side-no%20uploads-success)](#privacy)

**Open the live app →** <https://bewerbungshelfer-six.vercel.app/>

## What is it?

Bewerbungshelfer helps you apply for an **Ausbildung** in Germany without wrestling with formatting or expensive software. It writes a properly formatted German cover letter (Anschreiben), combines your CV and certificates into one PDF, compresses large files, and keeps track of every application.

You do not need an account, an API key, or any technical knowledge. Everything runs in your browser — your documents are never uploaded to a server.

## Auf Deutsch

Bewerbungshelfer hilft dir bei der Bewerbung um einen Ausbildungsplatz – kostenlos und ohne Anmeldung. Die App erstellt ein korrekt formatiertes deutsches Anschreiben, führt Anschreiben, Lebenslauf und Zeugnisse zu einer PDF zusammen, komprimiert große Dateien und verwaltet deine Bewerbungen. Alle Daten bleiben in deinem Browser und werden nicht hochgeladen. Eine Video-Anleitung findest du unten.

## Video tutorial

[![Watch the Bewerbungshelfer video tutorial](https://img.youtube.com/vi/iYjAwfZAKuY/maxresdefault.jpg)](https://youtu.be/iYjAwfZAKuY)

Watch on YouTube: <https://youtu.be/iYjAwfZAKuY>

## Screenshots

| Anschreiben flow | Generated PDF preview |
| :---: | :---: |
| ![Company research shown as editable cards](docs/screenshots/anschreiben-firmen.webp) | ![Generated German cover letter in the PDF preview](docs/screenshots/anschreiben-vorschau.webp) |
| *Research companies and edit the results* | *Review the generated Anschreiben* |

| PDF combiner | Application tracker |
| :---: | :---: |
| ![Three application PDFs ready to be merged and compressed](docs/screenshots/pdf-kombinierer.webp) | ![Application tracker with statuses, links and notes](docs/screenshots/bewerbungsliste.webp) |
| *Merge, reorder and compress documents* | *Track every application in one place* |

## Features

### Anschreiben generator

- Fill in your profile once and paste your master letter — or let your AI chatbot write it with the built-in German prompt.
- Research up to 50 companies. Larger lists are split into batches of 10 for the AI prompt, which asks for verified details and source links.
- A forgiving parser accepts messy AI answers, markdown fences, different key spellings and multiple companies.
- DIN 5008 Form-B-style layout with sender and recipient blocks, date, subject, salutation, closing, signature and enclosures.
- Live PDF preview, one-page overflow warning, per-company download and all letters as a ZIP.
- Embedded Liberation Sans font with correct German umlauts and `ß`; text stays selectable.

### PDF combiner and compressor

- Add PDFs and photos (JPG/PNG; HEIC best-effort).
- Reorder with drag & drop or buttons; apply the common order (Anschreiben → Lebenslauf → Zeugnisse).
- See thumbnails, page counts and file sizes before merging.
- Compress to under 5 MB, 2 MB or 1 MB — or keep the original.
- Text stays selectable when compression is not needed, with honest warnings when rasterisation reduces quality.

### Application tracker

- Created applications are added automatically; you can also add entries manually.
- Sort by date, company or status.
- Statuses from *Geplant* to *Zusage*, with notes and links.
- CSV export for Excel and JSON backup/restore.

### Privacy and languages

- 100% client-side: no backend, no database, no uploads, no analytics, no API keys.
- Data stays in your browser's `localStorage`; export a backup and delete everything at any time.
- UI in **Deutsch, English and العربية** (RTL); generated letters and AI prompts are always German.
- Optional dark mode, mobile-first layout, keyboard and screen-reader friendly.

## How it works

1. **Fill in your profile** and paste a master cover letter — or copy the built-in prompt into ChatGPT, Claude or Gemini and paste the result back.
2. **Research companies** by pasting one or more names. Lists above 10 are split into batches; copy one research prompt at a time, paste each answer back, and the app adds the results as editable cards.
3. **Check the preview** and download individual cover letters or all of them as a ZIP.
4. **Combine, compress, done** — merge your letter, CV and certificates into one PDF, then track the application in the built-in list.

## Privacy

Bewerbungshelfer is privacy-first by design. All PDF generation, merging, compression and data storage happen **locally in your browser**.

- No files are uploaded, no accounts are created, and no tracking or analytics are used.
- Your profile, letters, companies and applications are stored in `localStorage` on your device.
- Use **Export backup** to save a JSON file and **Import backup** to restore it later; **Delete all my data** removes everything.
- The only network requests are the app's own static assets and links you choose to open (for example the YouTube tutorial or a company source URL).
- If you use an AI chatbot, that provider's privacy policy applies to the conversation. The prompt you copy is the only data you share with it.

## Good to know

- Compression rasterises pages, so text in compressed files is no longer selectable and fine details can soften. Targets are best-effort; the app always reports the real resulting size.
- The letter layout follows the spirit of DIN 5008 Form B but is not a certified DIN implementation. Always review the preview before sending.
- HEIC photos are converted in the browser on a best-effort basis. Some variants may fail; convert to JPG/PNG if needed.
- AI output can contain mistakes. Check names, addresses and sources before sending an application.

## Tech stack

| Area | Choice |
| --- | --- |
| App | Vite + React 18 + TypeScript |
| Styling | Tailwind CSS |
| PDF creation, merge and fonts | `pdf-lib` + `@pdf-lib/fontkit` |
| PDF rendering | `pdfjs-dist` |
| ZIP export | `jszip` |
| Drag & drop | `@dnd-kit` |
| HEIC photos | `heic2any` (lazy-loaded) |
| i18n | `i18next` + `react-i18next` |
| Tests | Vitest |

No paid APIs and no API keys are required.

## Local development

Requirements: Node.js 20+ and npm (tested with Node 22).

```bash
npm install
npm run dev
```

Open the URL printed by Vite, usually <http://localhost:5173>.

```bash
npm run build     # production build in dist/
npm run preview   # preview the production build
npm test          # unit tests
npm run typecheck # TypeScript checks
```

The `samples/` folder contains fictional test data for manual testing. Regenerate it with `node scripts/generate-samples.cjs`.

## Project structure

```
src/
  App.tsx                  # hash routing, theme, layout
  main.tsx                 # React entry + i18n
  i18n/                    # i18next setup + de/en/ar JSON
  components/              # header, preview, step indicator, notices
  tabs/
    AnschreibenTab.tsx     # 3-step cover letter flow
    CombinerTab.tsx        # merge, reorder, image support, compression
    TrackerTab.tsx         # application list, CSV, backup/import
  pages/PrivacyPage.tsx
  state/AppDataContext.tsx # localStorage-backed app state
  lib/                     # parser, PDF layout, compression, storage, prompts
  workers/compress.worker.ts
  assets/fonts/            # Liberation Sans TTF + OFL licence
samples/                   # fictional sample data for manual testing
scripts/generate-samples.cjs
docs/screenshots/          # README screenshots
```

## Deployment

The app is a static site with hash-based navigation, so no server rewrites are needed. The public deployment runs on Vercel:

**<https://bewerbungshelfer-six.vercel.app/>**

To deploy your own copy:

1. Push the repository to GitHub, GitLab or Bitbucket.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Vercel detects Vite automatically. If needed, set:
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
4. Deploy. No environment variables are required.

Or use the Vercel CLI:

```bash
npm i -g vercel
vercel
vercel --prod
```

## Contributing and feedback

Issues and pull requests are welcome: <https://github.com/Musn0o/Bewerbungshelfer/issues>.

- Keep the app fully client-side and privacy-first.
- Run `npm test && npm run build` before opening a pull request.
- To add a UI language, copy `src/i18n/locales/en.json`, translate the values only, and register the language in `src/i18n/index.ts`. Generated letters and AI prompts remain German by design.

## Credits

Created by **Moustafa Askar** — [github.com/Musn0o](https://github.com/Musn0o).

## License

MIT — see [LICENSE](LICENSE).

The bundled Liberation Sans font is licensed under the SIL Open Font License 1.1; see `src/assets/fonts/LICENSE.txt`. All sample data is fictional.
