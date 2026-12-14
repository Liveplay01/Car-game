# Car Game – Web

A browser version of the roundabout timing game: one tap sends the front car into the
spinning roundabout. It runs on desktop and phones, saves progress on the device and can
be installed as a PWA ("Add to Home Screen").

This is **the** game (the earlier Swift/iOS version was removed on 29.09.2026). The rules
live in `src/core/`, every tuning value in `src/core/config.ts`, with a fixed 120 Hz step.
The rules themselves are described in `../FOUNDATION.md`, the whole game in `../Spiel.md`.

## Commands

```bash
cd Web
npm install
npm run dev        # http://localhost:5050, also reachable from a phone on the same network
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on port 5050 (with the service worker)
npm run sim        # balancing bots: node scripts/sim.mjs [shifts] [level]
npm run sim:versus # multiplayer bots (the lobby bots): never out for a crash, same seed = same match
npm run sim:casino # casino fairness: every game returns what its odds sheet says, the coin is fair
npm run sim:auction # Auction House: how often each bidding limit wins, what a win costs, same seed = same auction
npm test           # node:test: replays, the careful bot, saves (old, broken, imported file), unlocks, notices
```

`npm run sim` must show **0 crashes for the careful bot** at every level. A random
tapper should crash in almost every shift.

### Checking the game without screenshots

`npm run dev` only: `window.__probe` (`src/ui/devProbe.ts`) gives the game as a few lines of text, so a browser
check (Playwright, `npm run e2e`) does not need a picture. `state()` says where the game is (screen, level, money,
the shift, the result, the visible text of the DOM layers), `play('careful' | 'random' | 'none', seconds)` plays
one whole shift faster than real time (about half a second) and returns the result, `wait(seconds)` lets time pass,
`perform(action)` does a screen action (`{ k: 'showSocial', section: 1 }`). `cues()` returns (and clears) the sounds and haptics the game asked for since the last call, with world time and pitch. `perf(frames)` times the frames of what is showing (building the scene and drawing it, in ms, with the item count); use it with CPU throttling (Chrome DevTools, 4×) for a phone-like number, before and after a rendering change. Start with `/?demo&level=12` for a
save to look around in. The careful bot here taps once per display frame, so it now and then crashes where
`npm run sim` (120 Hz) does not: use `sim` for balance, the probe for "does the screen flow work".

### Drawing performance

The canvas drawer keeps a frame cheap by painting what does not change once and copying it (`present/draw.ts`):
the ground and the road are baked (`RenderList.bake`), light and plain cars are **sprites** (`RenderItem` kind `sprite`,
`SpriteArt` in `present/render.ts`: painted once per zoom step, at twice the pixels for cars so turned edges stay sharp,
then one `drawImage` each: headlight cones and bulbs in `present/headlights.ts`, unhurt cars in `CarArt.addCached`), the
glass panel's shadow is a copied picture, and the frost under a shift's top bar is remade every third frame
(`RenderList.frostEvery`). What animates, dents, fades or flashes (a wreck, a skin effect, a siren, a fading car) is still
drawn shape by shape. A new kind of shape in the list needs a case in `CanvasDrawer.item`, `offscreen`, `sameItem`,
`signatureOf` (`ui/shell.ts`) and `svg.ts`. Measure a change with `__probe.perf()` under 4× CPU throttling; the first
numbers (night level 20, 4×): 7.2 ms a frame before, 4.4 ms after.

## Controls

| Input | Action |
| --- | --- |
| Tap / click / Space | send the front car (the first tap starts the shift); Space and Enter play even on a button the mouse left focused, only a control reached with `Tab` keeps them |
| Swipe left/right on the waiting screen, `←` / `→` | Shift · Unlimited · Mayhem · Multiplayer (after Level 5 a toast and a “Swipe for more modes” hint point it out, until the first switch) |
| Tap after a lost shift | the next try at once |
| Dispatch button, `D`, `E`, right-click | turn the next car into a police car (costs part of the combo; 3 a shift, one more per Dispatch Radio step) |
| Tab bar, `Tab` | Progress · Game · Shop · Build (Upgrades, Street Builder) |
| Top card on the waiting screen | money → Chests, cars → Collection, best → Records |
| `Enter` | start / buy the open upgrade |
| `Esc`, Android back gesture or button | settings on the waiting screen, back to the game from a page, closes a sheet (`ui/backGesture.ts`: one history entry above the page; at the start of the game Back leaves; a shift in progress ignores it). A touch within 24 px of the sides and top or 40 px of the bottom edge is the system's (home, back), never a tap |
| `R` | restart the shift |
| `↑` / `↓`, Page Up/Down, Home/End | scroll the open list (Collection, Upgrades, Progress), gliding like the wheel |

There is no pause screen, as in the app: leaving the tab freezes the world, coming back
counts in. Taps are timestamped on `pointerdown`, so the car leaves at the moment of the
touch, not at the next frame.

## Structure

```
src/
  core/       rules, no DOM: world, roundabout, traffic, drivers, crash
              physics, scoring, levels, specials, explosions, modules, loot, daily,
              store, career
  present/    presentation: render list, scene, effects, weather, city, map
              skins, HUD, ring signals, banners, tutorial, camera perspectives, screen
              transitions, mode swipe, pages (Shop, Progress, Upgrades, Street Builder),
              feedback + music mix, and the session that runs it all
  audio/      Web Audio: the real sound samples with pitch, adaptive music stems
  storage/    localStorage save (v2, migrates v1)
  net/        multiplayer room (PeerJS/WebRTC): code, lobby, bots, pings, reconnect; the tap
              messages and their checks (`messages.ts`: every field read, floods dropped);
              PeerJS loads only when a room opens
  ui/         the DOM shell: canvas, native-like tab bar, settings sheet, multiplayer lobby
public/audio/ sounds (50) and music stems (7) as AAC
icon/        the icon master (AppIcon.png, from Marketing/AppIcon-1d; make_pwa_icons.py → public/icons)
scripts/sim.mjs   headless balancing bots
```

The canvas draws everything in the game (scene, HUD and pages); the DOM only carries what should feel native: the tab bar, the settings sheet, two buttons.

## What is in

The core loop, real crash physics, police, criminals,
transporters, lorries, tankers and military trucks with explosions, the three modes
(Shift, Unlimited, Mayhem) with the swipe between them, weather and city events, the
Street Builder with arms and ring modules, 13 upgrades, chests with the juicy reveal,
the collection with map skins and albums, the Daily Shift with streaks and challenges,
mastery, records, the tutorial and the adaptive music. The store is gone (28.09.2026):
nothing can be bought with real money; only the free ad chest is left (paid only for a watched ad).

Only in the browser version:

- **Night and blackout** (from level 10 / 20, `nightLevel`, `blackoutLevel`): the city goes
  dark and the lights of the cars show the traffic; only the view changes, the pay rises a
  little. Drawn in `present/night.ts`.
- **Syndicate convoy** (every 15th level, `convoyEvery`): the criminal is a boss with
  armoured escorts right behind it; a police car must be timed into the gap. Busting it pays
  the heist back and counts as a trophy in Records (`core/specials.ts`).
- **Challenge links** (`core/challenge.ts`): after a shift, Social → Friends → "Challenge a friend" makes a
  link (`#challenge=…`) with the seed and everything that shapes that shift. A challenge
  always starts from a fresh world, so everyone who opens the link meets the same traffic;
  it earns nothing, the score to beat is the goal.
- **Mastery trials** (`core/trials.ts`, Progress → Goals): seven fixed shifts with a goal,
  some with an extra rule that ends the shift as `failed` when broken; each pays once.
- **Casino** (`core/casino.ts`, `present/casino.ts`, `present/casinoFlow.ts`, Shop → Casino): Crash, Slots and a Skin
  Upgrade, and double or nothing on a fair coin after any win. Play money and skins only;
  odds and returns in the sheet behind "Odds" (LOOT.md, Casino). Its looks and rounds are a
  chunk of their own (`present/casinoLoader.ts`), loaded when the Shop opens with the casino
  unlocked; the Shop's money chip (`casinoWallet.ts`) works without it.
- **The Club** (Leo, 10.10.2026; Social → Club, from Level 50): three sinks for big balances on the Social tab (`ui/clubPanel.ts`).
  The **Auction House** (`core/auction.ts`): three lots a day against computer-controlled collectors, most of them sharks
  that push the price over the estimate; the hammer price plus a 10 % premium is paid, walking away is free. The **City
  Fund** (`core/fund.ts`, `net/fund.ts`, the service's `fund` module): everyone gives to the same projects; a gift of
  100,000 or more earns the skin of a built project, which the game picks up at the start and when the Club opens.
  Also the Diamond Chest and the casino's High Roller stakes (`Casino.highRoller`). The odds, prices and limits are in
  LOOT.md, "Der Club"; the fund is gone without the service (`VITE_API_URL`), the rest plays offline.
- **Cloud sync** in Settings moves the progress to another device by code (01.10.2026: export
  and "Import a save file" are gone).
- Tyre marks after a skilled merge, stereo placement of sounds, keyboard hints on desktop.

## Multiplayer

The last page of the mode swipe. Up to four players on one roundabout, one lane each
(eight arms: the players sit apart, AI traffic comes in between). Whoever's car crashes
**while merging** is out; so is a lane that sends no car for too long. The last one left
wins. Every value below is in `core/config.ts` (`versus…`).

- **Escalation:** after 30 s *rush hour* (ring +15 %, a little more traffic), after 60 s
  *sudden death* (ring +30 %, the stall clock drops from 10 s to 4 s and restarts for
  everyone). Wrecks on the road hold the stall clock, but only for 3 s per car.
- **Risk pays:** every merge fills your pressure bar (clean 1, tight fit / near miss 3,
  perfect 4); a full bar (16) sends a lorry in your colour onto the arm just before a
  rival's lane, once round the ring. Five merges without a cut-off earn a **shield** that
  forgives one light bump (impact ≤ 60).
- **Type and colour (Leo, 04.10.2026):** the accent is street-lamp amber (`COLORS.accent` in `present/theme.ts` = `--accent` in `ui/shell.css`; the PWA icons come from `icon/AppIcon.png` via `make_pwa_icons.py`). Titles and big numbers are Overpass Variable, italic 900, like the website's headings: `@font-face` in `ui/shell.css` (latin italic only, bundled and precached), `FONT_DISPLAY` for the canvas, `main.ts` waits for it up to 1.5 s and `forgetMeasures` re-measures when it arrives.
- **Identity:** each lobby slot has a colour (mint, coral, violet, gold; `player1…4` in
  `theme.ts`, never a vehicle colour): the roof and glow of that player's cars, their lane
  line, pill and badge. The top shows clock, phase and one badge per player (cars sent,
  stall countdown pulsing red under 3 s, ping, series crowns).
- **Feel:** a tap is answered at once on your device (haptic, click, headlight flash, the
  car leaning forward) while the car itself leaves after the input delay. The music runs
  in multiplayer and builds with the phases; the final duel muffles it to a heartbeat.
  Count-in ticks, merge sounds for your merges, a gong when someone is out, confetti for the
  winner (not with Reduce Motion).
- **Out, not bored:** tap to follow another lane (the camera leans towards it), send
  reactions (🔥 💀 👏 😮, keys 1–4) that float up from your lane on every screen, and send
  one lorry from the stands per match (`T`).
- **Rounds:** single match, best of 3 or best of 5. Points per round: 3 / 2 / 1 by place,
  last place 0, +1 for most cars sent, +1 for the tightest merge. The result lists place,
  cars, risky merges and points; after it everyone taps *Ready* (Enter) and the next round
  starts when all are ready. The host can go back to the *Lobby* instead.
- **Lobby:** your name (saved as `carGame.player.v1`), an *Invite* link
  (`#join=1234`: opens the game and joins at once; the share sheet on a phone, the clipboard
  elsewhere), bots for open lanes (a friend who joins takes a bot's seat), and *Practise
  against bots* on this device without any network.
- **Network:** peer to peer over WebRTC with [PeerJS](https://peerjs.com). PeerJS's free
  public broker (`0.peerjs.com`) only introduces the devices by the code (peer id
  `car-game-roundabout-v2-<code>`). There is no server of our own, nginx still serves only
  static files. Nothing is saved but your name.
- **Mobile data:** Google's public STUN servers are built in. Behind carrier NAT some phones
  need a TURN relay; set `VITE_TURN_URL` (comma-separated `turn:`/`turns:` URLs),
  `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL` when building (Docker build args, e.g. in
  Coolify). Without them the game still works wherever a direct connection is possible.
- **Reconnect:** a guest whose connection drops keeps the seat; the room retries a few
  times, the host sends the match so far (seed and every input) and the guest replays it
  and catches up. A lane that stays away stalls out like any other. The host is the clock:
  when the host leaves, the match ends for everyone (no host migration).
- **Sync (lockstep):** every device runs the same deterministic world (same seed, same
  taps, 120 Hz). The host keeps the clock, gives every tap its step (6 steps ≈ 50 ms input
  delay for everyone) and tells the guests how far they may run. Who is out and every
  lorry from the stands come from the host's world and travel as inputs too, so every
  screen shows the same result. Bots run on the host; their taps travel like everyone's.
- Code: rules in `core/world.ts` (seats, phases, pressure, shield, `eliminate`,
  `stalledSeats`) and `core/versus.ts` (standings, series, `VersusBot`), the rival lorry in
  `core/traffic.ts`, the match in `present/versus.ts`, the room in `net/room.ts`, the sheet
  in `ui/versusLobby.ts`, the name in `storage/profile.ts`.

## Leaderboard

Unlimited and Daily records go up with a replay proof (`core/proof.ts`, kept in `storage/proof.ts`, recorded by `present/session.ts`). The service replays it; `npm run build:proof` bundles the core for it into `Server/proof/`. `PROOF_RULES` is a hash of `core/` (`coreRules.ts`, injected at build), so a game and a service built from different rules report `stale` instead of flagging honest players: after a `core/` change, deploy the game and the service together. If the golden run scores differently, `npm test` fails until `node scripts/proof-check.mjs --golden` rewrites the fixture.

Social → **Ranks** (the Rank chip beside the balance on Progress leads there too; it shows the Shift level rank once known) is
`ui/ranksPanel.ts`: everyone or friends only, four boards (Shift level, Unlimited, Daily, Casino), the top 50 and your own place.
There is no sign-up: the player enters a name, and the records come from this device's save. The
service (`../Server/`) answers with a secret token kept in `carGame.account.v1`; the name is the
multiplayer name too (`carGame.player.v1`), and renaming in either place renames both (the
leaderboard may refuse a name: then both keep the old one).

- `net/leaderboard.ts`: the client. `syncScores` runs on every save (`GameSession.persist`) and
  sends only a record better than the one the service confirmed this session; offline or failed
  sends wait a minute. Without `VITE_API_URL` in the build everything here is off.
- The service's address must be in `connect-src` in `nginx.conf` (both CSP lines).
- Privacy: `present/legal.ts`, section Leaderboard.

## Invite a friend

The friend code is the invite (`net/invite.ts`, `Server/src/modules/referrals`): Social → **Friends** (`ui/friendsPanel.ts`, one page, top to bottom: code, add, list, play together, invite) has
a name field (if there is no name yet), your friend code with Copy, adding a friend by code, Challenge a friend (the last finished shift) and the way to Multiplayer, an **invite link** (the share sheet on a phone, the clipboard elsewhere), the friends you brought and how far they
are. The ranking among friends is Ranks → Friends. A friend opens `…/i/K7M29QXA` (a preview with the inviter's name that sends on to the game) or a
challenge link its sender shared, and arrives with `?ref=K7M29QXA`. `readInviteLink` keeps it (`carGame.invite.v1`)
for a player below level 5 and takes it out of the address; once there is a leaderboard name `redeemInvite` hands it in
(at start and on every account change). When the friend reaches `INVITE_LEVEL` (`core/config.ts`, the same number as
the service's) both get a Standard Chest, which the game picks up like any gift from the team (`net/rewards.ts`:
`collectRewards` runs at start, when the tab comes back, and after a record reached the service). A one-time message tells every player
who knows the game (`hints: invite`); a new
player is told they need a name. Without `VITE_API_URL` none of it exists.

## The Mafia

Social → Mafia (from the first boss, not inside CrazyGames): `core/mafia.ts` has the rules, `ui/mafiaPanel.ts` the page, `ui/mafia.css` the room. One loan at a
time, in three sizes that grow with the level. The deal is struck on a bar: a pointer sweeps across it (faster for a bigger loan), the tap stops it, the green zone
is a deal and its middle a Perfect (less interest, more days); a miss is the plain offer. A steady hand (switch on the page) slows the pointer and rules out a
Perfect. The term runs in real time (`loan.seen` keeps a clock set back from giving days back); letters arrive at half time, one day before and when it falls
due. A loan that fell due while the game was shut gets one day of grace (`Mafia.returned`). Repaid in time: the next loan is cheaper and the zone wider
(`career.cleanLoans`). **Late:** the debt grows 3 % a day (up to +50 %), 25 % of every career shift's pay goes to the Family (`Mafia.garnish`), career shifts
bring no transporter, criminal or boss (`Mafia.withoutLoot`; Unlimited, Daily and Trials are untouched), the Casino is shut (`Unlocks.isOpen`) and the boards show
a "Mafia" badge (the title id `mafia`, sent like any worn title). After 14 days late the Family writes the debt off and takes no calls for 14 days. Values:
`mafia*` in `core/config.ts`. In `npm run dev` the browser console has `mafiaDebug` (`ui/mafiaDebug.ts`) to set any state.

## Notifications

Web Push through the service (`net/push.ts`, `Server/src/modules/push`, Leo, 08.10.2026): only what matters,
at most one a day besides the streak, never at night on the player's clock. The game works out its reminders
from the save (`pushTimers`: the Daily streak of two days or more this evening, or tomorrow evening once today's
is played; tomorrow's free chest at 10:00; the next Season Pass on its first morning) and hands them to the
service when it starts, when it goes to the background (`keepalive`) and when a name is entered. The service adds
a rank lost in the top 20, an invite's chest and a nudge after 3, 7, 14 and 30 days away (from 7 days on it names the Premium Chest that waits: `Careers.giveComebackChest`, `comebackDays`, given on every return after 7 days or more). The service worker shows
them (`push`) and opens or focuses the game on a tap (`notificationclick`, at `/?googleplaystore` in the app).

With the main switch on, Settings lists one switch per kind (`PUSH_CHOICES`: streak, free chests = the Daily chest and invite gifts, new season, overtaken, come back). The choices stay on this device (`carGame.push.muted.v1`)
and go to the service with every sync as `muted`: the game leaves those timers out, the service drops them (`push_subs.muted`).

The row is always in Settings; turning it on asks the browser and shows one notification at once (`confirm`). Without the service or a service worker (`npm run dev`, a build without `VITE_API_URL`; `pushDelivers`) it still works for that, but sends no reminders and says so. Inside a portal it is greyed out.

Turned on in **Settings → Account → Notifications**, or from an offer. **The way back** (16.10.2026, `hints: tomorrow`,
`bookShift`, `Shell.askWayBack`): when the first Daily is done ("back tomorrow"), or after Level 4 for a player who skips
it, the visit's one question (`takeTip`) asks for a way back to tomorrow: **installing** where the device can (iPhone and
iPad: the three-step Home Screen dialog; Chrome and Edge: a dialog whose button opens the browser's own install prompt),
else notifications. The reason is tomorrow's free chest while it waits, else the streak. Notifications after an install
question come on a later visit (`hints: notifications`), and once more when a Daily streak reaches two days
(`notificationsStreak`). "Not now" costs nothing: only "Turn on" asks the browser, which asks once. On an
iPhone the offer waits until the game is on the Home Screen. Chrome, Edge, Firefox and the Play Store app everywhere; Safari only from the Home Screen (iOS 16.4+).
Not on CrazyGames or itch.io, not without `VITE_API_URL`, and not in `npm run dev` (no service worker): try it
with `npm run build` + `npm run preview` and a service with `VAPID_*` set. Delete account turns it off too.

## Changelog API

`/changelog.json` is the game's What's new as data, written at every build from `present/patchNotes.ts` (plugin
`changelogApi` in `vite.config.ts`; `changelogFile()` is the shape, tested in `npm test`). `nginx.conf` serves it with
`Access-Control-Allow-Origin: *` and five minutes of cache; the service worker leaves it out of the precache. The
website (timing.love/changelog and the home page's "Latest update") reads it in the browser, so a patch note shows
there with the next deploy of the game, without `npm run content` or a commit in the website repo. The file is
`{version: 1, game, updated: <newest day>, days: [{id, date, title, impact, summary: [{text, from?}], items: [{text, from?}]}]}`:
`summary` is the short version (up to four lines) to show at once, `items` the long list to fold open. Add fields,
never rename them.

## Site data API

`/data/*.json` is what the website (timing.love) shows of the game besides What's new: `museum.json` (every boss,
special vehicle, condition and failure with the game's own text), `collection.json` (every skin, map and vehicle,
where it comes from, the chests with their odds), `progress.json` (trials and titles), `game.json` (counts, languages,
the Daily Shift's events, the glyphs of the places) and `index.json` with a fingerprint per file. The pictures are
the game's own art as SVG strings (`present/svg.ts` turns the same render list the canvas draws into SVG; the shop,
museum and intro art are reused, nothing is redrawn). Written at every build from `present/siteData.ts` (plugin
`siteDataApi` in `vite.config.ts`); `nginx.conf` serves them like the changelog, with CORS and five minutes of cache,
and the service worker leaves them out of the precache. The website compares the live `index.json` with the one it was
built with and fetches only the files that changed, so a new boss, skin or trial shows there with the next deploy of
the game. `npm test` checks every file (`siteFiles()`). Add fields, never rename them; raise `version` only when an old
reader would break.

## Saving

Everything is stored in `localStorage` under `carGame.save.v2`, on this device only (an
older `carGame.career.v1` is migrated). Loading is defensive: a damaged save falls back
field by field instead of breaking the game. "Delete account" in Settings erases it (and the leaderboard entry, friend code and cloud copy on the server).
Cloud sync (Settings, `net/cloud.ts`) keeps an optional copy, live: a change goes up 2 s later,
and a game on screen looks every 10 s (and on coming back or online) whether another device moved
on. Newer cloud progress replaces the save by itself when this device has nothing unsent, between
shifts and not on a page; when both devices played, the player chooses. With a cloud copy the
day's login income is booked after that first look. The file export and the
import of a save file are gone since 01.10.2026.
**Sign out (23.10.2026):** a device that leaves the cloud (`signOutCloud`) pushes what is unsent, then starts empty (`resetProgress`, local player removed), so no unlinked copy of a cloud save can be played and merged back or put into a second cloud copy (savescumming the Casino, duplicating accounts). Typing a code is a login: the cloud replaces the device, and only a device that is further asks (`connectCloud`). Playing offline on a still-linked device and reloading the cloud afterwards remains possible: the save belongs to the client.

**One page plays at a time:** each page loads the save once and writes all of it, so two pages (two tabs, or the installed app next to a tab) would overwrite each other. `main.ts` takes a Web Lock (`rat-play`) before the game starts; a second page shows "The roundabout is open elsewhere" on the boot screen and starts by itself when the first one is closed. A browser without locks, or a sandboxed frame that refuses them, plays as before.

**Sealed save (04.10.2026, players edited their money in DevTools):** `writeSave` adds a seal
(`_seal`, HMAC-SHA-256 over the save's JSON, `storage/seal.ts`) and keeps the same text under
`carGame.save.v2.bak`; `carGame.sealed.v1` marks that this browser has sealed once. `loadSave`
checks the seal: a save that does not match (or lost its seal after the marker was set) is replaced
by the backup (`saveTrust()` = `restored`), without a backup money and chests are reset
(`distrusted`); the session tells the player. A save from before the seal is taken in once and sealed by
its next write. Cloud copies carry the seal too (`net/cloud.ts`, `payload`); `parseImport` refuses a
copy that does not match, and one without a seal after `UNSEALED_UNTIL` (01.11.2026). The key ships
with the game, so this stops editing the stored text, not someone who reads the code. The casino
draws on real randomness besides the saved seed (`Casino.useEntropy`, `main.ts`) and a Crash drive's
seed is not saved. What stays open: copying the whole origin's storage back after a loss
(save scumming) and a key taken from the bundle. A real guarantee needs the money on the server.

**Big Screen** (Prestige ★5, `ui/backdrop.ts`): the player's own picture or video behind the
roundabout, kept apart from the save under `carGame.backdrop.v1` (always plain `localStorage`,
also on CrazyGames: an uploaded picture is hundreds of kilobytes). An upload is shrunk to a
JPEG data URL; a link is kept as text. It sits in a DOM layer behind the canvas; the scene
leaves its ground see-through only then (`RenderList.backdrop`). YouTube plays through
youtube-nocookie.com, so `nginx.conf` allows `https:` images and media and that one frame.

Keeping it safe (`storage/device.ts`, one-time `hints` in the save): Safari clears a site's
storage after about a week without a visit unless the game is on the home screen. After
Level 4 the game asks the browser to keep its storage (`navigator.storage.persist()`, never
on the first visit, since Firefox may ask the player) and recommends the Home Screen (on an
iPhone: a full-screen tip, Share → Add to Home Screen; elsewhere a line, when the browser can
install). After Level 12 it recommends Cloud sync while this device has no cloud copy. Cloud
sync comes with the player name (Leo, 15.10.2026, `ui/accountSheet.ts`): after Level 5 (`accountPromptAfterLevel`, or after a
Prestige) the game asks once for "Your player", one name that opens Ranks, Friends, multiplayer and Cloud sync together and asks the
browser to keep name and sync code like a login. "No thanks" asks twice (hint `account`). Friends, Ranks and the Club need the
player and open the sheet without one; the Mafia does not. A name from before without a cloud copy gets one by itself, shown with
its code (not where syncing was stopped on purpose, `cloudStoppedHere`). From then on every visit asks again where
asking is silent (Chrome, Safari; not Firefox), and installing the game asks at once. If a
write fails (private window, full storage), the game says so once per session and points to
Cloud sync.

## Unlocks and notices

- `core/unlocks.ts`: the Daily Shift opens at Level 3 (since 16.10.2026; Level 2 from 08.10.2026, before that 4), the Trials at 9 (each trial at its own level), the Casino at 12
  (`*UnlockLevel` in `config.ts`); whoever used one before keeps it. Locked segments stay in
  place, faded, and say when they open. The Casino opens quietly (nothing points there).
- After Level 5 a pill on the Game tab says "Swipe for more modes" until the first switch.
- `present/notices.ts`: news (what a shift earned, an unlock, a hint) takes turns in the
  notice pill; a reply to the player's own action shows at once. A result tells at most three
  lines and counts the rest (`GameSession.budget`). An achievement is the one news item with a
  look of its own (`NoticeQueue.achieve`, `addAchievementCard` in `readyScreen.ts`): a gold card
  with a tier medal, longer on screen, never folded into the tail of a list. A chest found, a gift
  waiting and the like get no notice: the chest pill and the Shop badge show them. Tips (install,
  backup, invite, the website, Tight Fit, the other modes) are no notices: `TipQueue` shows them on
  the waiting screen's top card, like the swipe hint, five seconds each, one after the other; a
  tip cut off before it was read starts over (`GameSession.tip`, `Booking.tips`).
- The first shift is only the game: no tab bar and no Settings until it is over
  (`GameSession.showsChrome`). Chests open on the Game tab from the "Open chest" pill
  (`GameSession.sceneChest`, the Shop's reveal over the scene). Under it the round button
  Picture sits in its own row (`.run-icons`, its name on hover with a mouse). The
  picture is the way to send a challenge (Leo, 08.10.2026): opening it makes the short link,
  and "Send as challenge" shares the photo with the dare and the link (`PhotoHooks.challenge`;
  not on CrazyGames). News waits while a shift runs (`NoticeQueue.held`); replies to the
  player's own action still show.
- `present/booking.ts`: books a finished career shift into the save and lists its news. It also
  hands back the Elite track as an `EliteBar` (`Elite.bar`): on the result the island's rim is that
  bar (`RingSignals.elite`, gold, running from the player's arm; the shift's ticks wait until the
  next shift's banner arrives) and the middle says the XP missing (`S.elite.toGo`).

## PWA

- `public/manifest.webmanifest`: name, portrait, full screen, icons (made from
  `icon/AppIcon.png`, the maskable one is the master itself, its motif sits in the safe zone).
- `sw.js` is generated at build time (`vite.config.ts`): it precaches every built file,
  so the game runs offline after the first visit ("Ready to play offline" says so once).
  Navigations go network-first, so a new deploy shows up on the next start; after 3 s, or
  without network, the cached page comes instead, and only a good response is cached. The
  cache name (build time + content hash) changes with every build; the cache of the version
  before stays, so a tab still running it can load its lazy files (PeerJS, the casino).
- Updates while the game is open (`main.ts`): a game coming back from the background looks
  for a new version. Once one took over, the page reloads the next time it is hidden, and
  only when nothing would be lost (no shift running, no match or lobby, no photo); afterwards
  "Updated · See what's new in Settings" if there are unread patch notes.
- iOS: Safari → Share → "Add to Home Screen". Android/Chrome: Settings → Install.
- **App shortcuts** (a long press on the app icon; manifest `shortcuts`, icons from
  `icon/make_shortcut_icons.py`): Daily Shift (`/?start=shift`, the Shift page, which brings the
  Daily Shift when it is open), Unlimited (`/?start=unlimited`), Multiplayer
  (`/?start=multiplayer`, opens the lobby) and Ranks (`/?start=ranks`, the Social ranking; Android
  allows four shortcuts, so the list is full). `ui/shell.ts` (`readStartLink`) reads `start` once and
  takes it out of the address; before the tutorial is done it is ignored. Installed PWAs pick
  them up from the manifest; the Play app only with its next wrapper build (Google Play below).
- Link previews (`index.html`, Open Graph): `public/og-image.jpg`, the CrazyGames landscape
  cover (`../Marketing/covers`) cut to 1200×630. Not precached: only link previews load it.
  Challenge links keep their own picture with the score (`Server/`, `/c/:id/preview.png`).

## Deploying (Docker, Coolify)

The game is a static site: `npm run build` writes it to `dist/`, nginx serves it. The
container listens on **port 5050**.

| File | What it does |
| --- | --- |
| `../Dockerfile` | Stage 1 `node:22-alpine`: `npm ci`, `npm run build` (type-check included). Stage 2 `nginx:alpine`: only `dist/` and the config, `EXPOSE 5050`, health check on `/healthz` |
| `../.dockerignore` | Only `Web/` goes into the build context, without `node_modules` and `dist` |
| `nginx.conf` | Port 5050, gzip, SPA fallback (`try_files $uri $uri/ /index.html`), `/assets/*` cached for a year, `index.html` / `sw.js` / manifest always revalidated (`no-cache`), a missing asset is a real 404, security headers including a Content-Security-Policy (own files only, PeerJS's broker for multiplayer, the leaderboard service at `api-game.gustaff.dev`; another address for the service needs a change in both `connect-src` entries). `npm run preview` sends the same policy, read from this file, so a change can be tried locally |

Locally (with Docker installed):

```bash
docker build -t car-game .          # from the repository root
docker run --rm -p 5050:5050 car-game
# → http://localhost:5050
```

**Coolify:** New Resource → your GitHub repository → Build Pack **Dockerfile**. Base
directory `/`, Dockerfile location `/Dockerfile` (both are the defaults). Set **Ports
Exposes** to `5050` and add the domain; Coolify's proxy handles HTTPS. Every push to
`main` can then redeploy (auto deploy on). No environment variables are needed.

HTTPS matters: the service worker (offline play, install prompt) only works on
`https://` or `localhost`.

**When something goes wrong, the player still sees the game's look:**
- **404:** the game is `/` (plus `/privacy`, `/imprint`); every other address gets
  `public/404.html` ("This road is closed", a roundabout with one arm closed, a button back) with
  a real 404 status (`error_page` in `nginx.conf`). Self-contained: no bundle, no script. The
  service worker passes a 404 through instead of the cached game; a server that is down (5xx) or
  no network still gets the cached game.
- **The game does not start:** `index.html` holds a boot screen (the car circling the ring) that
  `main.ts` fades out once the game is on screen. If that never happens, it turns into "The
  roundabout did not start" with *Try again* after 20 s, by CSS alone (the CSP allows no inline
  script); an error during the start shows it at once.
- Not covered: a first visit while the container is down. Then Coolify's proxy answers before
  nginx does (its own error page, configurable in Coolify).

## Playgama

Playgama hosts the game itself: their page sets `default-src 'self' data: blob:` plus their own domains, so no other
address can be framed ("This content is blocked") and a wrapper iframe cannot work. `npm run playgama` builds the
game with `vite build --mode playgama` into `playgama/game/` (relative paths, no service worker, no site files,
no source maps, Bridge script first in `<head>`, `public/playgama-bridge-config.json` at the root) and zips it to
`playgama/roundabout-timing-playgama.zip` (about 4 MB; their limit is 300 MB). That mode sets `inPortal`
(`storage/device.ts`; `?playgama` does the same on any build, to try it).
The game starts the Bridge itself (`src/ui/playgama.ts`): the save goes through `bridge.storage` (`storage/store.ts` is
switched before the save is read; read once up front, written back in batches; a save already in that browser is copied
over once), `game_ready` is sent when the game is on screen, and the platform's pause and audio events stop the game
and the sound. No install or export hints, no analytics, no crews or Mafia there. Without the SDK (6 s timeout) the game
saves in `localStorage` as usual.
- **Rewarded ad** (`advertisement.showRewarded('free_chest')`) for the Shop's free Standard Chest, still three a
  day: paid only on the `rewarded` state, never on `closed`. Everywhere else without a real ad there is no
  offer and no reward. No midgame ads: the shifts flow into each other without a break (IDEA.md principle 11).
- **Their policy blocks** the leaderboard service, PeerJS and Umami (not in `default-src`): those stay offline there,
  and inline `style` attributes and `<style>` elements are refused (the game renders; check the look in a Playgama test).
Submission texts: `Marketing/store-listings/PLAYGAMA.md`. A change to the game needs a new zip (`npm run playgama`).

## GameDistribution

`npm run gamedistribution` builds `--mode gamedistribution` into `gamedistribution/game/` (same build as Playgama, without
the Bridge) and zips it to `gamedistribution/roundabout-timing-gamedistribution.zip` (about 4 MB; their limit is 500 MB;
`index.html` at the zip root). `inGameDistribution` (`storage/device.ts`) also counts as `inPortal`; `/?gamedistribution` does the
same on any build, with its own policy line in `nginx.conf`. The SDK (`ui/gamedistribution.ts`, game id inside) is loaded by the
game at start, never awaited. Their pause and start events stop and resume the game and its sound. Only the free chest's rewarded
ad is offered, and unlike everywhere else it is live without `?werbung` (their check needs one ad watched to the end in their
iframe); it pays on `SDK_REWARDED_WATCH_COMPLETE`. The "Rewarded ads" flag must be on for the game in their developer
dashboard. A change to the game needs a new zip.

## itch.io

The itch.io page holds one file: `itch/index.html`, a full-screen iframe on
`https://game.timing.love/?itch`. No separate build: every deploy reaches itch.io at once.
`npm run itch` packs it into `itch/roundabout-timing-itch.zip` (only needed if the address or the
iframe changes). Upload it as *Kind of project: HTML*, tick *This file will be played in the
browser*, a portrait viewport (e.g. 480 × 854) and *Fullscreen button*.

The frame's origin is the game's own, so the leaderboard, friends, cloud sync, TURN and challenge
links work as on the website. `inItch` (`src/storage/device.ts`) leaves out what needs a top-level
site: ads (and the free upgrade step and boost that only exist with them), the service worker
(blocked or partitioned in a nested frame), the install tip and row, and the link to CrazyGames.
nginx gives `?itch` its own policy, with no ad hosts. The save lives in `localStorage` of the
nested frame (partitioned per itch.io; Safari may clear it), which is what cloud sync is for.

## GamePix

GamePix frames `https://game.timing.love/?gamepix`. No build, no wrapper: `inItch` and the nginx policy treat
`?gamepix` exactly like `?itch` (see above), so every deploy reaches GamePix at once.

## Google Play

The Play Store app is a Trusted Web Activity (made with PWABuilder or Bubblewrap): a small
Android wrapper that opens `https://game.timing.love/?googleplaystore` in Chrome, full screen.
No separate build: every deploy reaches the app at once, and it shares save, offline mode and
service worker with the browser game. `inPlayStore` (`src/storage/device.ts`) recognises the app
by the query or Chrome's `android-app://` referrer and keeps that for the tab; the app shows no
install tip or install row and no link to CrazyGames. Ads (AdSense) run as on the website.
The query gets the default Content-Security-Policy.

- **Start URL in the wrapper:** `/?googleplaystore`. Display fullscreen, orientation portrait.
- **Digital Asset Links:** `public/.well-known/assetlinks.json` with the package name and the
  SHA-256 fingerprints of the **app signing key from Play** (Play Console → App integrity) and of
  the upload key. Without it the app shows an address bar. nginx answers a missing file with a 404,
  never `index.html`. After a deploy, check with Google's Statement List tester; Cloudflare's bot
  protection must let Google's fetcher through.
- **Deleting data** (Data safety form): `https://game.timing.love/privacy` → "Deleting your data".
- `iarc_rating_id` goes into the manifest once Play has issued the rating.
- **A new wrapper build** (wrapper options, name, icon, manifest `shortcuts`, a permission) is collected
  in [NEW-PLAYSTORE-BUILD.md](../NEW-PLAYSTORE-BUILD.md), with the steps to build and release it. First on
  the list: notification delegation, so notifications reach the app.
- **App shortcuts** come from the manifest's `shortcuts` when the wrapper is built (PWABuilder or
  Bubblewrap): a change there needs a new wrapper build and release. Home-screen widgets would be
  native Android code in the wrapper and could not read the game's save (it lives in Chrome's
  storage): not planned (Leo, 27.10.2026). Instead the four shortcuts can be dragged onto the home
  screen as icons.

## iOS and App Store decision

The supported iPhone/iPad route for now is the PWA: Safari → Share → Add to Home Screen. On iOS/iPadOS
16.4 and later, an installed Home Screen web app can use the same Web Push implementation; a normal
Safari tab cannot receive Web Push. The service worker updates the game from the web deployment.

Do not treat a thin WKWebView/Capacitor wrapper that loads the live game as an approved App Store
plan. Apple App Review guideline 4.2 expects an app to offer more than a repackaged website, and
2.5.2 restricts downloading and executing code that changes app features. A remote web game can
raise review questions even when the game itself is substantial. Revisit an App Store build only
when there is a concrete native experience to add and its update model has been reviewed against
the current Apple rules. A native wrapper does not by itself make unrestricted remote game-code
updates safe or guaranteed to pass review. Keep the PWA as the iOS release path in the meantime.

## Updates and notifications

Web deployments update the web game; the service worker checks for a new build when the app returns
to the foreground and reloads only when the game can safely do so. Offline players keep the cached
build until they reconnect. Web Push is only for player-facing notifications and does not deliver
app updates. On Android, TWA wrapper changes (permissions, native integrations, name/icon, or
manifest shortcuts copied at build time) still require a new Play Store build. See
[NEW-PLAYSTORE-BUILD.md](../NEW-PLAYSTORE-BUILD.md) for the build checklist.

## AdSense

`ui/ads.ts` injects Google's AdSense tag (publisher `ca-pub-8814590710596560`) and uses the Ad
Placement API for H5 games. Only `adBreak({ type: 'reward' })`: no interstitials, no banners; keep
Auto ads off in AdSense. The tag loads only in the production build, on the normal address and only
with `?werbung`; `?werbung&adtest` asks for Google's test ads.

Needed outside the repo: the site approved in AdSense and for H5 Games Ads, a GDPR message published
under Privacy & messaging, and `ads.txt` on the root domain (`https://timing.love/ads.txt`, website
repo; `public/ads.txt` here serves the same line on `game.timing.love`). The default
Content-Security-Policy in `nginx.conf` lets Google's ad and consent hosts through; the `?itch`
policy stays closed to them.

### Rewarded ads

The only ads the game itself shows, and always the player's tap (Leo, 05.10.2026): the free Standard
Chest (3 a day), a **free step of one upgrade** the game picks (once a day, a "Free step" badge on its
card and an action in its sheet) and **+10 points on the Skin Upgrade's chance** (3 a day, a row above
the dial; it is used up by one round, won or lost, and the dial shows the chance it really rolls).
`present/adFlow.ts` is the one place all three go through; the rules are `Careers.rewardAd*` and
`Casino.upgradeChance` in `core/`. The reward is paid only when the ad was watched to the end.

- **Playgama** (`?playgama`): their rewarded ad, for the chest only. The other two are not offered there.
- **Normal site and Google Play app** (the app opens the same page): Google (`ui/ads.ts`). The
  offers show only once an ad is ready (`adReady`); sound is off while the ad plays. The reward
  is paid only on `adViewed`.
  Without the tag (blocker, offline) no ad plays and the offers pay nothing. **Ads are in testing
  (31.10.2026): every offer, on every channel, shows only with `?werbung` in the address** (`testAds`,
  gated in `ui/shell.ts`: `adReady`, `adOffers`). Remove the `testAds &&` there and in `ui/ads.ts` to release them.
- Where the chance of an ad is limited (`frequencyCapped`), the game says "try again in a few minutes".
- **Streak ads and the Doubled pay** (16.10.2026): three more offers, one pill under the top card of the Game tab
  (`present/adPill.ts`, `GameSession.gameAd`), shown only once an ad is ready: the broken Daily streak back (3 days or
  more, once in 7 days), a Streak Freeze in the last `streakWarningHours` before it breaks (once a day), and the Daily
  Shift's pay doubled on its result (once a day). The rules are `Careers.adRescue/adFreezeOpen/adDoubleOpen` and
  `rewardAd*`, the values `streakRescue*` in `core/config.ts`. Every ad step goes to Umami as `ad` (`reward`, `step`).
- **A career shift's pay doubled** (18.10.2026): on the result of a won career shift (not the Daily, Unlimited, a
  challenge, trial or match, not on the first day) the same pill pays the shift's own pay (`config.shiftPay`, no tips,
  transporters or boni) once more, `adShiftDoublesPerDay` (3) times a day (`Careers.adShiftDoublesLeft/rewardAdShiftDouble`,
  `GameSession.shiftPay`). No celebration: the result's money counts up. Umami `reward = pay`.
- **The Daily's second try** (16.10.2026): a Daily Shift that was lost can be played once more, once a day, for an ad
  (`Careers.adRetryOpen/rewardAdRetry`, the pill on the result). Same seed; the streak counts once. The score sent to
  the Daily board carries `tries: 2` (`save.dailyTries`), the board shows "2 tries" (`ui/ranksPanel.ts`).
- **Keep driving** (18.10.2026): when a crash ends an Unlimited run, or a career shift after `reviveMinShare` (60 %) of
  its cars, and an ad is ready (not on the first day, the Daily, a trial, challenge or match), the road holds still after
  `reviveBreath` (1.2 s) and a pill offers the ad for `reviveWindow` (5 s); any other tap ends the run as before.
  Watched, `World.revive` tows the wrecks, forgives the last strike and gives `reviveGrace` (2 s) in which no crash ends
  the run, then a count-in. Once a run, `reviveAdsPerDay` (3) a day (`Careers.adRevivesLeft/rewardAdRevive`). The result
  carries `revived`: no Perfect Run, no Tailwind, no challenge link, and an Unlimited record from it goes to the board with
  `revived: 1` ("kept driving"). Same seed, taps and revive give the same run (`npm test`). Umami `reward = revive`.
  The probe's `play('reckless')` crashes the run (`npm run e2e`).

## Legal pages

Privacy Policy and Imprint live in `src/present/legal.ts`: the game shows them under
Settings → Legal, and the build writes them as `/privacy.html` and `/imprint.html` (nginx also
answers `/privacy` and `/imprint`), for forms that ask for a link. The build warns while
`OPERATOR` or `HOSTING` is empty. A new service the game talks to (ads, analytics, another
server) needs a paragraph there and a new `LEGAL_UPDATED`. Licenses of the bundled open-source
code come straight from `node_modules` (`src/present/licenses.ts`).
