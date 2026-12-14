# Ultimate Body Tracker

A lab notebook for one subject: you. Ultimate Body Tracker (UBT) records body measurements, food, training, supplements, sleep, vitals, blood work and daily events in one place, forecasts weight and body fat from your own numbers, and lets you plot any variable against any other with a correlation coefficient.

It does not coach, nag, score or recommend. It tracks, calculates and shows. The conclusions are yours.

<p align="center">
  <img src="docs/day.png" alt="Day screen on a phone" width="260">
  &nbsp;
  <img src="docs/analysis.png" alt="Analysis: weight against energy balance, example data" width="260">
</p>
<p align="center">
  <img src="docs/overview.png" alt="Overview table on the desktop" width="760">
</p>

## What it does

- **Day**: weight, circumferences, vitals, skinfold or scale body fat, sleep, steps, activity factor, training chips, a 7×7 activation/tone grid, tags and a comment, all on one screen.
- **Food**: diary by meal with per-100 g snapshots, your own food database, recipes, template meals and days, the French ANSES Ciqual table built in for generic foods, insulin and pre-meal glucose per meal.
- **Sport**: strength, cardio and mobility sessions with sets, reps, load, rest, RPE, and programmable session templates.
- **Supplements**: morning/evening plan with weekday rules and on/off cycles, daily checklist, nutrients counted toward intake.
- **Events**: caffeine (by drink), nicotine (by product), ketones, cold exposure, thermal sensation (ASHRAE scale), bowel movements, and user-defined events with count, amount, level or duration.
- **Blood**: lab sheets with reference ranges, templates, a marker catalogue, and a glucose management indicator (GMI) calculated from daily glucose averages.
- **Diet**: named diet sprints (loss, gain, maintenance) with a weight or body-fat goal, a forecast from Mifflin-St Jeor and your logged intake, and a review that back-calculates your real expenditure from the weight trend.
- **Analysis**: any variable on either axis, time series with a second y-axis, Pearson and Spearman correlation with a plain-language reading and an honest confidence interval.
- **Overview**: a desktop table of every day and every value, filterable, sortable, editable, with saved views and CSV export.
- **Export**: full CSV zip (one file per record group, documented in its README) and a JSON backup that the app can restore.
- **Sync**: offline-first local database, sync through Supabase, optional end-to-end encryption with a passphrase and recovery key.
- **Android**: a Capacitor shell that imports steps, resting heart rate, HRV and calories from Health Connect on demand.

## How it is built

React 19, TypeScript, Vite, Dexie (IndexedDB) for the local store, Supabase (Postgres, Auth, Storage) as the backend, Capacitor for Android, hash-wasm for key derivation. One generic `records` table holds every record type as a JSON payload; sync is cursor-based and conflict-free by timestamp; with encryption on, the server sees only ciphertext under a keyed id. The calculation engine lives in `src/engine/` as small typed modules.

```
src/
  engine/      forecasts, sprint reviews, analysis variables, glucose estimate, CSV export
  data/        local database, record types, sync, stores per screen
  crypto/      end-to-end encryption, key store, server migration
  screens/     one component per tab
  day/ food/ sport/ supps/   configuration and calculations per domain
  health/      Health Connect mapping and import
supabase/migrations/   the database schema and policies
android/     Capacitor project with the native Health Connect plugin
.github/workflows/   deploy (FTPS), Android release, nightly encrypted backup
```

## Run it yourself

### 1. Supabase project

Create a project (choose the region you want your data in), open **SQL Editor** and run the files in `supabase/migrations/` in order. Under **Authentication → Sign In / Providers → Email**, switch **Allow new users to sign up** and **Confirm email** on for an open instance, or leave sign-up off and invite users one by one; set the minimum password length to 10. Under **URL Configuration**, set the site URL and the redirect to your web origin. For an open instance, protect the forms against automated sign-ups: create a Cloudflare Turnstile widget for your host names (and `localhost` for the Android app), put its site key into `VITE_TURNSTILE_SITE_KEY`, and enter its secret key under **Authentication → Attack Protection**. Without a site key the app runs without a bot check.

### 2. Configuration

```
cp .env.example .env.local
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project's API settings. `VITE_TURNSTILE_SITE_KEY` is optional (bot check on sign-up, sign-in and password reset). `VITE_WEB_ORIGIN` is only needed for the Android build.

### 3. Develop and build

```
npm ci
npm run dev        # http://localhost:5173
npm run build      # type check + production build into dist/
```

### 4. Deploy

`dist/` is a static site. Any host that serves files works. The included `public/.htaccess` configures Apache: HTTPS redirect, SPA routing, long cache for hashed assets, no cache for the files that decide which version runs. `.github/workflows/deploy.yml` uploads the build over FTPS on every push to `main`; it needs the secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `FTP_HOST`, `DEPLOY_FTP_USER`, `DEPLOY_FTP_PASSWORD`. The file `public/ubt-deploy-target.txt` must already exist on the server; the workflow refuses to mirror into a directory that lacks it.

### 5. Android (optional)

`android/` is a standard Capacitor project; open it in Android Studio (JDK 21) and build, or let `.github/workflows/android.yml` build, sign and upload a release APK to a private Supabase storage bucket from which signed-in users can download it in the app. The workflow needs `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `SUPABASE_SERVICE_KEY` and the repository variable `VITE_WEB_ORIGIN`. Before you build, change the application id in `capacitor.config.ts`, `android/app/build.gradle`, `android/app/src/main/res/values/strings.xml` and the Java package folder to one of your own.

### 6. Backups (optional)

`.github/workflows/backup.yml` dumps the database nightly with the Supabase CLI, encrypts the dump with [age](https://age-encryption.org) and uploads it over FTPS. It needs `SUPABASE_DB_URL`, `AGE_PUBLIC_KEY`, `FTP_HOST`, `BACKUP_FTP_USER`, `BACKUP_FTP_PASSWORD`.

## Privacy and encryption

Each user sees only their own rows (row-level security). Under **More → Settings → Account** a user can change the sign-in address and delete the account with all its records; the deletion runs through the database function `delete_own_account`, which removes only the calling user's data. One account holds at most 200,000 records. With end-to-end encryption switched on under **More → Settings → Encryption**, records are encrypted on the device before upload; the operator of the instance cannot read them, and neither can anyone who obtains the database. The price is real: if a user loses both the passphrase and the recovery key, the data is gone for everyone. Before a new account can be used, the app shows a short notice and asks for two things: explicit consent to the processing of health data, and confirmation of being 16 or older. The notice (`src/legal/notice.ts`) names the operator of ubt.mobi and links to that site's privacy notice and Impressum; an operator of another instance replaces the text and the two links with their own.

UBT is a tracking and visualisation tool. It is not a medical device and gives no medical advice.

## Data sources and attribution

- **Ciqual** food composition table © ANSES, published under the [Licence Ouverte / Open Licence 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/); `public/ciqual.tsv` is a reduced extract.
- Body fat: Jackson & Pollock 3-site equations with the Siri conversion. Basal rate: Mifflin-St Jeor. Glucose management indicator (GMI): Bergenstal et al., 2018. Thermal sensation: ASHRAE 7-point scale with McIntyre preference. Nicotine uptake per cigarette after Benowitz.
- Fonts: Barlow and Barlow Condensed (SIL Open Font License) via Fontsource.

## Contributing

Bug reports and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
