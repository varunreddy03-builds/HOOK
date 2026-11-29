# HOOK — Catch what matters

A standalone, local-first technology news reader. It runs on Node.js alone: no npm install, package registry, API key, hosted database, or external font/image dependency is needed.

## Start HOOK

Requirements: Node.js 22 or newer.

1. Double-click `start-hook.cmd`. It starts the local server and opens HOOK in your browser.
2. Or open a terminal in this folder and run `node server.mjs`.
3. Open <http://localhost:5180>.
4. Leave the HOOK server window open while using the app. Press Ctrl+C there to stop HOOK.

The service binds to this computer only. Port 5180 avoids a conflict with the previously occupied 5173 port. If 5180 is already used, set a different port before starting:

```powershell
$env:PORT = '5181'
node server.mjs
```

Then open <http://localhost:5181>.

## What’s included

- Responsive discovery interface with For You, Latest, Trending, topic filters, source context, search, dark theme, and mobile navigation.
- Feed ranking based on selected interests, freshness, publisher provenance, impact cues, community activity, and explicit “more/less like this” feedback. Each story explains its ranking cues.
- Local sign-up and sign-in, profiles, topic preferences, follows, saves, likes, comments, reports, notifications, and share actions.
- Direct publisher and newsroom RSS feeds. HOOK keeps headlines, excerpts, provenance, and the original publisher link. It does not fetch a publisher’s full article page.
- URL and title deduplication, basic topic tagging, timeouts, polling, per-IP rate limits, request-size limits, same-origin checks, and browser security headers.
- No third-party JavaScript, CSS, font, or image request.

## News and offline behavior

Live feeds are checked when HOOK starts and can be refreshed with **Catch up**. RSS needs internet access. If the computer cannot reach publishers, the app shows sample cards marked **Local sample stories**; those examples are not live reporting. The feed panel shows individual source status and errors.

## Local data and accounts

HOOK data is saved in `.data/hook.json` and the local session signing key in `.data/session.key`. Account passwords are salted and hashed with Node’s built-in `scrypt`; they are not stored in plaintext. These files are created on first start and are excluded from the project ZIP. To clear this local installation, stop HOOK and remove only the `.data` folder.

This standalone build is designed for a single-user local demo and small local community testing. It does not send email, verify email addresses, provide password reset, or include staffed moderation. For a public launch, use a managed database, HTTPS, account recovery and verification, backups, privacy and retention policies, and a moderation process. Do not expose the local JSON store to multiple server instances.

## Feed scoring

The inspectable starter score is:

```text
0.42 × topic match
+ 0.24 × freshness (72-hour decay)
+ 0.19 × impact-language cue
+ 0.10 × configured source weight
+ 0.05 × community engagement
+ small adjustment from your “more/less like this” feedback
```

These are product heuristics, not fact checks, measured accuracy, or a promise of complete coverage. Publisher source labels show provenance, not truth. Topic tagging and impact cues are simple keyword rules and should be reviewed before relying on them for high-stakes decisions.
