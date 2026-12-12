# Cron Expression Explainer

Paste a 5-field cron expression and get:

- A plain-English sentence describing when it fires.
- A table of the next 20 fire times in your browser's local timezone (with UTC alongside).
- A per-field breakdown (minute, hour, day-of-month, month, day-of-week) with each token decoded.
- Warnings for common mistakes: impossible dates (e.g. Feb 30), the day-of-month AND day-of-week OR trap, out-of-range values, and the `5/10` step-start gotcha.

Everything runs client-side. No expression ever leaves the page, and there are no network calls.

## Run

Open `index.html` directly in a browser (works offline from the file system). No build step, no server, no dependencies.

## Test

```
node tests/logic.test.js
```

Uses only Node's built-in `assert`. Prints `ok - N checks passed` and exits non-zero on failure.

## What makes this different

Unlike a plain cron-to-English tool, this one **computes the actual next 20 fire times** using real calendar arithmetic, so you can see the OR-trap in action: `0 0 13 * 5` visibly fires on both the 13th and every Friday. It also flags impossible dates by cross-checking day-of-month against month length.

## Limits

- Only standard 5-field cron. No seconds field, no `@daily`-style macros, no `L`/`W`/`#` extensions.
- Day-of-week is 0-6 (Sunday-Saturday). `7` is flagged as ambiguous.
- DST transitions are handled by the browser's `Date`, so a fire time that falls in a spring-forward gap is skipped and one in a fall-back overlap appears once.
- The next-20 search gives up after 5 years of simulated time; expressions that never fire (e.g. Feb 30) return an empty list.
- No timezone selection: times are shown in the browser's local timezone plus UTC.
