# Vitals Chart — Blood Pressure & Sugar Diary

A small, private, date-and-time logged diary for blood pressure and blood
sugar readings. Plain HTML/CSS/JS — no framework, no build step, no backend.
Entries are stored in the browser's `localStorage`, so they stay on whichever
device/browser you use it on.

## Features

- Log blood pressure (systolic/diastolic/pulse) and blood sugar (with
  fasting / after-meal / random context) together or separately, each with
  its own date and time.
- Automatic categorization (Normal / Elevated / High / Low) based on standard
  clinical reference ranges, shown as colored tags.
- Dashboard strip with latest readings and 7-day averages.
- Table view (sortable by newest first) and a trend chart view.
- Edit or delete any past entry.
- Export everything to CSV at any time.
- mg/dL or mmol/L unit toggle for blood sugar (Settings).

## Running it locally

No install needed — just open `index.html` in a browser. Or serve it with
any static server, e.g.:

```bash
npx serve .
```

## Deploying to Vercel

This is a zero-config static site, so any of these work:

**Option A — Vercel CLI**
```bash
npm install -g vercel   # if you don't have it already
cd bp-sugar-diary
vercel                  # follow the prompts
vercel --prod           # promote to production
```

**Option B — GitHub + Vercel dashboard**
1. Push this folder to a new GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import that repository.
3. Leave the framework preset as "Other" — no build command or output
   directory is needed.
4. Click Deploy.

Either way, Vercel will serve `index.html` and its assets directly — there's
nothing to build.

## A note on data

Because this stores data in the browser only, it's private to you by default
but it **won't sync between devices or browsers**, and clearing site data/
cache will erase it. Use the Export CSV button periodically if you want a
backup. If you later want sync across devices, the natural next step is to
add a small database (e.g. Vercel Postgres or KV) and a couple of API routes
— happy to help with that if you want it.

This tool is for personal record-keeping only and isn't a substitute for
medical advice — bring your logs and trends to your doctor.
