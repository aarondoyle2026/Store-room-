# Seanie's Game Night

Open `/games/` for the shared menu. Every selection has its own game setup and room; players and teams do not carry between games. Saved preferences are retained. The existing game engines still handle scoring, turns, marking and judging.

## Linked laptop locations

Select **Linked laptops + cameras** at `/games/?mode=laptop`. Every location uses a laptop as a public display and can join a separate, explicit camera/microphone call. Players still use phones for buzzers and private controls. `/games/laptops.html` explains the setup.

For Hit the Buzzer, the first laptop starts the authoritative studio. Other laptops open the invitation to the same four-letter show code and use a read-only public watcher; phones at every location join that studio. The watcher receives public questions, scores and speech sequence IDs, so Seanie's existing recordings play locally without capturing the host laptop's game sound through its microphone.

For the other games, a phone creates the room and stays open as its game engine. Every laptop joins that same five-letter room and shows the shared question, board or public round. Public start, spin and next-round controls are available on the laptop when the host device offers them; answering, private cards and judging remain on phones. Laptop invitations and phone invitations have separate links. The camera call can be left without leaving the game. With other locations connected, the camera rail hides the local preview and gives the remote faces its space; a four-laptop call shows the other three locations. The join code remains available from Show join code.

`camera.js` is used by laptop location panels. Phone game pages do not load the camera engine or request media. Media starts only on an explicit join action and browser permission. The module stops tracks, peer connections and signaling on leave, including cancelled permission requests. The existing public configuration supplies STUN and any configured relay service; this change does not provision a TURN service. Tests with synthetic media verify browser behavior; restrictive real-world network combinations may still require configured TURN servers.

## Playing on a TV

The Android/Google TV app opens `/games/?app=1` and uses the remote's arrows, OK and Back. Browser users can select **Seanie on TV** in the menu.

Hit the Buzzer has its original TV display and phone buzzers. For another game:

1. Scan the TV's QR code on the first phone.
2. Select online play and create a room on that phone.
3. Enter its five-letter room code on the TV. A remote letter keypad is provided.
4. Other players scan the connected TV's QR code and join on their phones. The first phone controls the game.

The TV companion subscribes to an existing `hb_rooms` row without adding a player or changing state. Realtime updates are backed by five-second polling. Public projectors explicitly select scores, player names, phase and timer metadata. Current quiz questions and choices, public card prompts and board positions are shown on the shared display. Secret words, private roles, hands and team answer sheets stay on phones. Quiz answers are published only after their reveal, and the Spoofer word stays hidden until the final guess is resolved. Phones opened from the TV link use `quiet=1` to avoid duplicate commentary.

## Seanie's voice

`host.js` provides captions, the voice switch, game rules and menu navigation on the six other game pages. Narration uses phase cues from `lines.json`; it does not read arbitrary game data. Timed guessing cancels speech and hides the panel immediately. In online play the designated game host is the speaker. Browsers require a tap or keypress before playing sound.

All games use the recorded voice manifest in `/quizshow/voice/`. Ed's catalog contains the original 117 Hit the Buzzer lines plus 64 shared-menu/game cues. Run `node quizshow/voice/build.js` to publish a complete imported cache; future new recordings require the existing ElevenLabs API secret. The Actions job uses `quizshow/voice/config.json` for its voice/model so an older repository variable cannot switch the published voice back. Existing recordings are reused by their content/voice/model hash. Unavailable clips fall back to device speech.

## Animated host

`/games/seanie/preview.html` demonstrates the entrance, speech, rules, time-up and winner reactions without creating a game room. The menu and TV companion mount the same illustrated actor at `[data-dessie-actor]` stages.

`quizshow/dessie2d.js` articulates the existing art with a continuous Canvas 2D mesh: head, free hand and microphone move around independent joints, with short blends between body poses. The shared host passes only public phase cues and actual speech playback state. Hit the Buzzer supplies the current voice clip's amplitude for mouth intensity. Mouth shapes are speech-timed rather than phoneme matched.

Animation pauses off screen and on hidden pages, cleans up when a stage is removed, and uses a static illustration when reduced motion is requested. Timed guessing still cancels narration and hides the shared host. No new recordings are needed for movement changes.

## Checks

```sh
node --test quizshow/voice/*.test.js games/dessie/*.test.js quizshow/*.test.js
```

The tests cover private-data projection, phase hooks, fresh room entry, voice cancellation/fallback, room subscription cleanup and version ordering, routes and remote navigation.


## TV comedy packs

Big Night Quiz, Thirty Seconds Flat and Forehead Frenzy each carry The Simpsons, Friends and The Big Bang Theory, with exactly 400 playable items per show per game (3,600 in total):

| Show | Big Night Quiz | Thirty Seconds Flat | Forehead Frenzy |
|---|---|---|---|
| Friends | 400 (218 standard, 182 hard) | 400 | 400 |
| The Big Bang Theory | 400 (264 standard, 136 hard) | 400 | 400 |
| The Simpsons | 400 (284 standard, 116 hard) | 400 | 400 |

The show material lives only in `games/data/tv-*.js` and **replaces** the older Friends/Big Bang/Simpsons rows and cards, which have been removed from `quiz.html`, `thirty.html` and `forehead.html`. The same 400 terms serve as Thirty Seconds clues and Forehead cards; an item never repeats within one game. If a show's data script fails to load, that show's deck is withdrawn and presets skip it, rather than falling back to old material. Deck IDs (`simpsons`, `friends`, `bbt`), their position, the TV Comedy Night preset and every other deck are unchanged.

`games/data/tv-src/` holds the plain-text sources (`<show>_q*.txt` as `e|h|question|correct|wrong|wrong|wrong`, `<show>_t*.txt` one term per line, `<show>_p8.txt` the PR #8 rows kept after review). `games/dessie/fixtures/tv-retired.json` lists the retired pre-PR #8 material; the tests check no refreshed question stem or card repeats it.

Hit the Buzzer (`/quizshow/`) uses the same quiz rows: `quizshow/index.html` loads the three data files before `questions.js`, which fills its `friends` and `bbt` decks and adds `simpsons` after them (400 questions each). Its retired show questions are removed; a missing data file withdraws that deck.

Correct answers remain private until their normal game reveal; word cards stay on their players' phones.
