# Cron Explainer

A small, dependency-free web tool that turns a cron expression into plain English, shows the next 10 run times in your local timezone, and draws a 28-day heatmap of when the schedule fires. It also has a reverse mode: pick a few dropdowns and get a cron expression back.

## What it does

- **Explain**: parses a standard 5-field cron expression (`minute hour day-of-month month day-of-week`) and renders a plain-English sentence.
- **Next 10 runs**: lists the next 10 fire times in your local timezone, with the UTC equivalent alongside.
- **Heatmap**: shows the next 28 days as a grid; darker cells mean more fires that day.
- **Warnings**: flags the classic traps — day-of-month and day-of-week both restricted (cron ORs them), impossible dates like Feb 31, and similar.
- **Reverse mode**: choose every minute/hour/day/week/month plus a minute, hour, weekday and day-of-month, and it builds the expression and explains it.

Supported syntax: `*`, `?`, lists (`1,2,3`), ranges (`1-5`), steps (`*/15`, `0-30/5`), and month/day names (`JAN`, `MON`).

## How to run

Open `index.html` directly in a browser. There is no build step and no server required; it works offline from the file system.

## How to test

```
node tests/logic.test.js
```

The test file uses only Node's built-in `assert` and prints `ok - N checks passed` on success. It exits non-zero on failure.

## Limits

- Only standard 5-field cron is supported. Six-field (with seconds) and `@daily`-style macros are not.
- Day-of-week accepts `0`–`6` with `0` = Sunday; `7` is rejected.
- The next-runs search scans minute by minute up to a one-year horizon, so very sparse schedules (e.g. Feb 29) may return fewer than 10 results.
- DST handling relies on the browser's `Date`; times that fall in a spring-forward gap are skipped, and fall-back repeats are not de-duplicated.
- The heatmap counts fires per calendar day in local time; it does not visualize sub-day timing.
- No timezone conversion beyond the browser's local zone and UTC.
