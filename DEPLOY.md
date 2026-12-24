# Website deployment

Repository: https://github.com/thanushpatlolla/personal-website
Live site: https://thanushpatlolla.com
Local design preview: http://localhost:8765/

## Actual hosting configuration (verified 2026-11-17)

Cloudflare **Workers Builds**, Worker `personal-website`, hosts the static site.
The previous Pages instructions were inaccurate for this deployment.
Production branch: `main`. Build command: `exit 0`. Deploy command:
`npx wrangler deploy`. Root directory: `/`.

**Builds for Preview branches are disabled.** Keep them disabled unless preview
hosting is explicitly configured and verified to be isolated. Previously the
non-production version command was also `npx wrangler deploy`, so pushes to
`design/melting-landscape` unexpectedly overwrote production despite `main`
remaining unchanged. This was discovered and corrected on 2026-11-17.

## Workflow

- Make and preview design edits locally on `design/clock-and-discoveries`.
- Commit and push the design branch to preserve work; this must not deploy.
- Publish only after user authorization, by fast-forwarding `main` to the
  approved commit. Do not include unapproved later design commits.
- Verify the actual live HTML/script revision, not only the Git branch.
- A successful Git push is not deployment confirmation. On 2026-11-17,
  revision97 was on main while production still served94. The dashboard later
  showed the clock deployment completing and the label build in progress:
  deployment lag, not a timezone bug. GitHub check runs can lag or be absent;
  use Cloudflare's deployment history and verify served HTML/script versions.
- When changing hosting configuration, verify branch builds cannot overwrite
  production before resuming design pushes.

Local server: `python3 -m http.server 8765` from this directory.

## Current approved release

Revision 198 includes the sampler and the revised Countour project as its
only built-in example. The user approved this release to production.
Check / for the discovery flow and /?play=countour for the direct sampler.
The project opens on the ridge at 96 bpm and 14% swing. Direct entry
starts with Sweet Trip alone (1 of 7). The counter shows “find more!” until the first landmark unlocks the sampler.

## Previous release notes

Production is at 1a6daf2. The bio ends with “what it could tell us about
the world”. Release e9862d0 centered the turn label and set the pedal frame
to 5% white over charcoal. The existing lake unlock remains in place.
Verified the deployed HTML, CSS, scripts and photo assets. Live checks at
1280, 390 and 320px confirmed the bio, label position, square frame and
enlargement, links and song playback. All 19 regression tests passed.

The user explicitly excluded the sampler. Keep it on `design/landscape-sampler`.
Production serves identical HTML at / and /?play. The sampler script,
stylesheet and a representative audio sample all returned 404.

## Earlier releases

Revision 190 at 8d56e23 added the guitar pedal photo, updated the bio and
set the landscape captions to “moon”, “far away” and “an old game”.

Revision 186 at 35fb2e6 introduced the watch photo with separate caption
and expand actions, plus repeat clock discovery after visiting the lake.

Revision 183 at d150d1b introduced the daily lighting cycle, normal melt
on release at night and the framed photo viewer.

Revision 182 at 243daf0 introduced the raised single-column layout.
Verified the live HTML, versioned scripts, CSS, audio, dance asset and six
discovery interactions on desktop and mobile after fast-forwarding main.

User authorized all current design through revision172 on 2026-11-17.
Includes clear startup that automatically melts with stronger activated text melting, gentler swirling terrain, removed birds and tuning panel, revised songs (Nardis peak, Mysterons forest, Weird Fishes lake), protected music/time controls, and removed Spotify social link. Preview-branch builds remain disabled. Verify live revision172 after pushing main.

Release162 also includes finer stronger sky melt, localized mountain drips, reduced text descent, immediate5.5s melting, and state-dependent click/wind cue tracking a more restrained clock.

Revision163 approved for production:15% more variation in word melt heights with unchanged mean descent; source commit a6ebf8f.

Revision164 approved for production: opening photos starts music and switching/closing photos preserves playback; source commit4bde115.

Revision166 approved for production on2026-11-18: narrow-screen time control stays native/fixed, visible and clickable; source commit7561a0b. Also includes reading heading from165.

Revision167: Nardis by Bill Evans Trio replaces Ipanema at the peak; approved for production.

Revision168: Start fully melted (except reduced-motion preference), approved alongside Nardis update.

Revision169: Mysterons by Portishead replaces Westside Gunn at the forest photo; approved for production.

Revision170: Load unmelted and immediately animate into melted state; reduced-motion stays still. Approved with Mysterons update.

Revision171: Releasing the clock after winding immediately resumes melting, including full winding. Approved for production.

Revision172: Winding takes50% longer; desktop3 turns and touch1.5 turns. Approved2026-11-26.

## Revision 194 · published 2026-12-23

Production commit `0971d64` keeps the numbered 6 / 6 review, normal sky,
discovery playback and smaller downloads. The sampler remains separate.
Cloudflare Workers Builds succeeded. Verified the live HTML, all seven
versioned styles/scripts and seven new images against the release files.
One mobile check during rollout fetched the watch photo early. Three
subsequent desktop and mobile runs passed the initial download, first
discovery, playback, counter and review checks.
