import { Shell } from './ui/shell';
import { inGameDistribution, inItch, inPortal } from './storage/device';
import { adoptMoved, leaveOldHost } from './storage/move';
import { gameLoaded, startPlaygama } from './ui/playgama';
import { startGameDistribution } from './ui/gamedistribution';
import { startCloud } from './net/cloud';
import { startTuning } from './net/tuning';
import { S } from './present/strings';
import { currentLanguage } from './present/i18n';
import { startAds } from './ui/ads';
import { startAnalytics } from './ui/analytics';
import { reportState, startErrorReports } from './ui/errors';
import { Casino } from './core/casino';
import { forgetMeasures } from './present/measure';
import { Careers, HINTS, newSave } from './core/career';
import { Elite } from './core/elite';
import { SAVE_KEYS, writeSave } from './storage/save';
import { storage } from './storage/store';
import { shelfEntries, museumId } from './core/museum';
import type { Probe } from './ui/devProbe';
import { streakEndsIn } from './present/readyScreen';
import { dayNumber } from './core/daily';
import { baseConfig } from './core/config';

declare global {
  interface Window {
    __game?: Shell;
    __probe?: Probe;
  }
}

/** The first visit's lesson runs once through (one loop of `.boot-learn` in index.html, if the game is still loading after that, a button to skip it appears); nothing else waits longer than `BOOT_WAIT_MS`. */
const LEARN_MS = 10800;
const BOOT_WAIT_MS = 8000;

// The casino draws on real randomness besides the save's seed, so no result can be worked out beforehand.
Casino.useEntropy(() => crypto.getRandomValues(new Uint32Array(1))[0]);

// The old address hands its save to the new one; the new one takes it in before anything reads the save (`storage/move.ts`).
await adoptMoved();
if (await leaveOldHost()) await new Promise<never>(() => undefined);

document.documentElement.lang = currentLanguage();

const app = document.getElementById('app')!;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const layers = document.getElementById('layers')!;

// The boot screen (index.html) turns into its "did not start" message at once if the start throws.
const boot = document.getElementById('boot');
let broken = false;
const bootFailed = (): void => {
  if (!boot || broken) return;
  broken = true;
  if (!navigator.onLine && failTitle && failBody) {
    failTitle.textContent = S.shell.bootOfflineTitle;
    failBody.textContent = S.shell.bootOfflineBody;
  }
  // Already over the real map: it still comes down, and the message rises over a skeleton of the chrome.
  if (boot.classList.contains('live')) {
    void shell.game.bootFail().then(() => boot.classList.add('failed'));
    return;
  }
  boot.classList.add('failed');
};
// A browser refusing something on the way (autoplay, a permission, an aborted fetch) is no failed start.
const bootRejected = (e: PromiseRejectionEvent): void => {
  if (!(e.reason instanceof DOMException)) bootFailed();
};
// Only the game's own scripts: the ad and statistics scripts load during the boot screen and may throw on their own.
const bootErrored = (e: ErrorEvent): void => {
  if (!e.filename || e.filename.startsWith(location.origin)) bootFailed();
};
window.addEventListener('error', bootErrored);
window.addEventListener('unhandledrejection', bootRejected);
// index.html can only say it in English; from here on the message is in the player's language.
const [failTitle, failBody, failLink] = (['h1', 'p', 'a'] as const).map((tag) => boot?.querySelector(`.boot-fail ${tag}`));
if (failTitle && failBody && failLink) {
  failTitle.textContent = S.shell.bootTitle;
  failBody.textContent = S.shell.bootBody;
  failLink.textContent = S.shell.bootRetry;
}

/** Holds the lock for as long as this page lives; false when another page has it (with `ifAvailable`). A browser that refuses locks here (a sandboxed frame) plays on. */
const holdPlay = (options: LockOptions): Promise<boolean> =>
  new Promise((resolve) => {
    navigator.locks
      .request('rat-play', options, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<never>(() => undefined) : undefined;
      })
      .catch(() => resolve(true));
  });

// One page plays at a time: each keeps its own copy of the save and writes all of it, so a second page would write over the first one's progress.
const fail = boot?.querySelector('.boot-fail');
if (boot && fail && 'locks' in navigator && !(await holdPlay({ ifAvailable: true }))) {
  const message = fail.innerHTML;
  fail.innerHTML = `<h1>${S.shell.openElsewhere}</h1><p>${S.shell.openElsewhereBody}</p>`;
  boot.classList.add('failed');
  await holdPlay({});
  fail.innerHTML = message;
  boot.classList.remove('failed');
}

// `npm run dev` only: `?demo` replaces this address's save with one to look around in (Level 30, two Shield steps,
// two chests waiting, every vehicle met but no weather or city event yet, so the condition icons show their dot).
// `?demo=night` has met the weather: no forced rain, and the first shift is still the guaranteed first night.
// `&level=12&money=5000000` set the level and the money instead of 30 and 50,000.
// `&elite=300` opens the Elite track (Level 50 unless `level` says otherwise) with that much Elite XP; `&elite=near`
// stops a few XP short of Elite 2, so the next shift climbs a level.
// `&streak=12` has played today's Daily on a 12-day streak and met every hint and weather, so the streak card stays up.
// `npm run dev` only: `?drift` (also with `?demo&level=N`) sends drift cars one after another and no other specials,
// into any traffic and never called off; `?drift=abort` calls them off on a full ring, as in the game.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('drift')) {
  const abort = new URLSearchParams(location.search).get('drift') === 'abort';
  Object.assign(baseConfig, {
    driftLevel: 1, driftChance: 1, driftEvery: 1, driftWindow: 1, driftFirst: { lo: 1, hi: 2 }, driftRepeat: 1.5, driftMaxTraffic: 99, driftAbortTraffic: abort ? baseConfig.driftAbortTraffic : 99,
    criminalChance: 0, militaryChance: 0, militaryLevelChance: 0, ambulanceChance: 0, learnerChance: 0, oversizeChance: 0, racerChance: 0, weddingChance: 0,
    transporterFirst: { lo: 1e9, hi: 1e9 }, cityEventChance: 0,
  });
}

if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
  const query = new URLSearchParams(location.search);
  const demo = newSave();
  demo.tutorialDone = true;
  demo.shiftsPlayed = 40;
  Object.assign(demo.career, { level: Number(query.get('level') ?? 30), money: Number(query.get('money') ?? 50000), chests: ['premium', 'standard'], upgrades: { shield: 2 } });
  const elite = query.get('elite');
  if (elite !== null) {
    if (!query.has('level')) demo.career.level = 50;
    demo.career.eliteXp = elite === 'near' ? Elite.xpTo(2) - 5 : Number(elite);
    demo.career.eliteClaimed = Elite.level(demo.career);
  }
  const streak = Number(query.get('streak'));
  if (streak > 0) {
    Object.assign(demo.career, { dailyStreak: streak, dailyPlayed: dayNumber(), dailyDone: dayNumber() });
    demo.hints = [...HINTS];
  }
  const weather = query.get('demo') === 'night' || streak > 0 ? shelfEntries(2).filter((e) => e.k === 'weather') : [];
  // `&failures` has lost every way there is (the Museum's Failures shelf is full).
  const failures = query.has('failures') ? shelfEntries(3) : [];
  demo.career.museumSeen = [...shelfEntries(0), ...shelfEntries(1), ...weather, ...failures].map(museumId);
  writeSave(demo);
  history.replaceState(null, '', location.pathname);
}

// Opened by Playgama (`?playgama`): the save lives in their SDK, which has to be ready
// before the game reads it.
if (inGameDistribution) startGameDistribution();
else if (inPortal) await startPlaygama();

// `npm run dev` only, to look at the boot screen: `?boot=wait` keeps it (hovering over the map, as on a start that
// hangs), `?boot=fail` lands on the failed start, `?boot=learn` keeps the first visit's lesson.
const bootDemo = import.meta.env.DEV ? new URLSearchParams(location.search).get('boot') : null;

// The very first visit (no save at all) learns the one move while the game loads (Leo, 22.10.2026).
const hasSave = (): boolean => {
  try {
    return SAVE_KEYS.some((key) => storage().getItem(key) !== null);
  } catch {
    // Blocked storage forgets every visit: no lesson each time.
    return true;
  }
};
const firstVisit = (!inPortal && !hasSave()) || bootDemo === 'learn';
const learn = boot?.querySelector('.boot-learn');
if (boot && learn && firstVisit) {
  const L = S.shell.learn;
  const titles = [L.waitTitle, L.tapTitle, L.comboTitle];
  learn.querySelectorAll('strong').forEach((el, i) => (el.textContent = titles[i]));
  const labels = learn.querySelectorAll('text');
  labels[0].textContent = L.clean;
  labels[1].textContent = L.comboLabel;
  learn.querySelector('.learn-wait > span')!.textContent = L.loading;
  learn.querySelector('.learn-late p')!.textContent = L.skipNote;
  learn.querySelector('.learn-late button')!.textContent = L.skip;
  boot.classList.add('learn');
}
// The lesson's loop began here; the game takes over only where a loop ends, never mid-scene (Leo, 11.11.2026).
const learnStart = performance.now();

// The heading face (Overpass, `ui/shell.css`) is measured and drawn by the canvas. Nothing waits for it: the way in
// shows no text, so the game starts with the stand-in and measures again when the font is there (it is bundled).
document.fonts?.addEventListener('loadingdone', forgetMeasures);
document.fonts?.load('italic 900 30px "Overpass Variable"').catch(() => undefined);

startTuning();
const shell = new Shell(app, canvas, layers);
// The boot screen clears off the scene, which comes down from the clouds onto the player's map (Leo, 29.10.2026).
// In the frame the canvas first draws (its loop asked first), so the sky in index.html and the canvas's own never
// show together or not at all. The first visit's lesson stays in front; the scene hovers behind it.
if (!firstVisit) requestAnimationFrame(() => boot?.classList.add('live'));
// Ads and visit statistics load while the boot screen stands too, so nothing arrives once the game shows (Leo, 22.10.2026).
startAds();
startAnalytics();
startErrorReports();
reportState(() => {
  const g = shell.game;
  return `screen ${g.screen.k}${g.screen.k === 'page' ? ':' + g.screen.tab : ''}, mode ${g.playingMode}, level ${g.save.career.level}, phase ${g.world.shift.phase}, lang ${localStorage.getItem('carGame.lang') ?? 'auto'}`;
});
// The boot screen stands until the sounds are in, while the scene already draws behind it, so the first seconds of
// play do not stutter (Leo, 22.10.2026). The first visit's lesson plays once through (then a skip button, until the game is ready); a tap
// goes on at once on later visits, and a slow network never holds the game back longer than `BOOT_WAIT_MS`.
const pause = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));
const tapped = new Promise<void>((resolve) => {
  if (firstVisit) boot?.querySelector('.learn-late button')?.addEventListener('click', () => resolve(), { once: true });
  else boot?.addEventListener('pointerdown', () => resolve(), { once: true });
});
if (firstVisit) {
  void pause(LEARN_MS).then(() => boot?.classList.add('late'));
  void shell.preload().then(() => {
    // Ready before the lesson ends: the loud button now starts the game, so it says so.
    const button = boot?.querySelector('.learn-late button');
    if (button) button.textContent = S.shell.learn.play;
    boot?.classList.add('ready');
  });
}
await Promise.race([
  firstVisit ? shell.preload().then(() => pause(LEARN_MS - ((performance.now() - learnStart) % LEARN_MS))) : shell.preload(),
  tapped,
  pause(firstVisit ? 2 * LEARN_MS : BOOT_WAIT_MS),
]);
gameLoaded();
// The game is on screen: the boot screen fades away, and later errors are the game's own business.
window.removeEventListener('error', bootErrored);
window.removeEventListener('unhandledrejection', bootRejected);
if (bootDemo === 'fail') bootFailed();
else if (bootDemo !== 'wait') shell.game.bootLand();
// Hidden, not removed: should the game stop later, the shell shows it again with a reload (`Shell.stalled`).
if (boot && !broken && (bootDemo === null || bootDemo === 'learn')) {
  boot.classList.add('gone');
  window.setTimeout(() => (boot.hidden = true), 450);
}
// The probe once the game shows: a test starts where a player would.
if (import.meta.env.DEV) {
  window.__game = shell;
  (await import('./ui/devProbe')).installProbe(shell);
}
// Cloud sync, when the player turned it on: newer progress from another device comes over by itself.
startCloud({
  save: () => shell.game.save,
  canTake: () => shell.canTakeCloud,
  take: (save) => shell.game.takeCloudSave(save),
  ready: () => shell.game.collectLoginIncome(),
});

// Offline and installable: the service worker caches the built app (production only). Not on a portal:
// there the game lives in someone else's page, and the portal ships the updates. Nor on itch.io:
// a service worker in a nested frame is blocked or partitioned, and the wrapper always loads the live game.
if ('serviceWorker' in navigator && import.meta.env.PROD && !inPortal && !inItch) {
  const firstVisit = !navigator.serviceWorker.controller;
  // A notification put a dot on the installed app's icon (sw.js); the game is open, so it has been seen.
  const clearBadge = (): void => {
    if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => undefined);
  };
  clearBadge();
  // Leaving in the last hours of a streak with today's Daily still open: a dot on the installed app's icon says so.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !('setAppBadge' in navigator)) return;
    const career = shell.game.save.career;
    const day = dayNumber();
    if (Careers.isDailyOpen(career, day) && streakEndsIn(career, day, shell.game.config) !== null) navigator.setAppBadge().catch(() => undefined);
    else clearBadge();
  });
  const register = (): void => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        // A game left open for days (an installed one in the background) looks for a new
        // version whenever it comes back.
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) return;
          registration.update().catch(() => undefined);
          clearBadge();
        });
      })
      .catch(() => {
        /* no offline mode, the game still runs */
      });
  };
  // After the page has loaded, so the worker's downloads do not slow the start. The wait for the font above can
  // outlast the page's load event, which then never comes again: register at once in that case.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);

  // A new version took over while this page runs the old one. The page reloads while nobody
  // looks at it (the tab or app in the background) and only when nothing would be lost; the
  // player comes back to the new version; the dot on Settings says if it brought patch notes.
  if (!firstVisit) {
    let updated = false;
    const reloadIfQuiet = (): void => {
      if (!updated || !document.hidden || !shell.canReload) return;
      location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      updated = true;
      reloadIfQuiet();
    });
    document.addEventListener('visibilitychange', reloadIfQuiet);
  }
}
