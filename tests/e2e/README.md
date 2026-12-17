# Browser tests

These play the real game pages in headless Chromium: a laptop stage and phones join one room and play the opening of
Big Night Quiz, Thirty Seconds Flat and Forehead Frenzy, plus Hit the Buzzer's one-phone test mode.

Supabase is swapped for `fake-supabase.js`, which relays the rooms table and realtime messages between the test pages,
so no network or real rooms are used. Cameras are fake and there is no sound.

What they check:
- the room is created on a phone, a second phone joins and the laptop connects with the code;
- TV Comedy Night questions and cards come from `games/data/tv-*.js` (400 per show);
- the laptop never shows a quiz answer before the reveal, or a Thirty Seconds/Forehead card;
- the Forehead guesser's own phone stays blank;
- no page throws an error.

Run locally (once): `cd tests/e2e && npm install && npx playwright install chromium`, then `npm test`.
GitHub runs them on every pull request and push to main that touches the games (`.github/workflows/check-games.yml`).
A test that hits a timing hiccup is retried once; a real failure fails both attempts.
