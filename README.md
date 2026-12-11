# SZALA.COACH

Premium bilingual, static-first website for Tomasz Szala: professional triathlete, Kona qualifier and triathlon coach.

## Stack

Astro, TypeScript, Tailwind CSS, Decap CMS (Git-based), and Cloudflare Pages. The website has Polish (`/pl/`) and English (`/en/`) routes, sitemap generation, metadata, canonical and alternate-language tags, Open Graph metadata, structured person data and responsive layouts.

## Run locally

Node.js 20 LTS or newer is required. It was not present in the build environment at implementation time, so dependency installation and build verification remain a required handoff step.

```bash
npm install
npm run dev
```

Open the address printed by Astro (usually `http://localhost:4321/pl/`). Run `npm run build` for the production check, then `npm run preview` to inspect the production bundle.

## CMS

The CMS lives at `/admin/` and uses Decap CMS with GitHub authentication. Before enabling it:

1. Create the GitHub repository and replace `REPLACE_WITH_GITHUB_OWNER/szala-coach` in `public/admin/config.yml`.
2. Configure a GitHub OAuth provider compatible with Decap CMS (for example Decap's OAuth gateway or a Cloudflare Worker gateway).
3. Configure the CMS `backend` URLs appropriate to that gateway.
4. Add `/public/images/uploads` through the CMS or repository. Content folders map to editable pages, athletes, case studies, testimonials, services, articles, achievements and photography metadata.

The files under `src/content/` are intentionally empty until verified content is supplied. The initial editorial copy is in components and must be migrated into those collections during CMS completion.

## Contact form

The form is implemented as a real POST form, but it needs a configured delivery provider before it can send email. A suitable free option is Formspree: create a form, then add its endpoint in Cloudflare Pages as `PUBLIC_CONTACT_FORM_ENDPOINT` (for example `https://formspree.io/f/xxxxx`). Rebuild after setting it. Add the provider’s spam protection / Turnstile according to its setup instructions. Do not launch the contact form with `#` as the endpoint.

## Cloudflare Pages

- Framework preset: Astro
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: 20 or newer
- Environment variable required for contact: `PUBLIC_CONTACT_FORM_ENDPOINT`

Connect the GitHub repository first and use the Pages preview deployment URL to test the full site. Do not attach `szala.coach` or modify DNS until the launch checklist is complete.

## Image library

Put owner-approved, web-optimized images into `public/images/`:

`hero/`, `racing/`, `cycling/`, `running/`, `swimming/`, `coaching/`, `podium/`, `athletes/`, `brand/`.

Use descriptive names such as `tomasz-szala-ironman-racing-hero.webp`. Replace image slots only with authentic images and concise, factual alt text. Export wide images as WebP/AVIF where possible, preserve originals outside the site repository, and avoid embedding photographer credits in filenames. The homepage uses locally available wind-tunnel and mobility photographs from the SZALA.COACH archive. The approved additional Wix source images could not be downloaded because `static.wixstatic.com` did not resolve.

## Analytics and privacy

No analytics script has been installed. Add GA4 only after a measurement ID, consent approach and privacy policy are approved. Track the coaching CTA and successful form submit only with that approval.
