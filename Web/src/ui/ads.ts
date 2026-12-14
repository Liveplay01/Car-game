/**
 * Google AdSense for H5 games (Ad Placement API), for the normal site and the Play app, which opens
 * it: never on a portal, itch.io or while developing. While ads are in testing the tag loads only
 * with `?werbung` (`testAds`). The consent message for the EEA and the UK is the one published in
 * AdSense (Privacy & messaging); it comes with this tag. The Privacy Policy (`present/legal.ts`)
 * and the Content-Security-Policy (`nginx.conf`) name the same services.
 *
 * Rewarded ads only (Leo, 05.10.2026), always the player's choice: never `adBreak` of another type.
 * The reward comes only with `adViewed`. The game asks for an ad ahead of time, so the offers show
 * only once one is ready (`beforeReward`). `?adtest` loads Google's test ads.
 */
import { inItch, inPortal, testAds } from '../storage/device';
import type { RewardedOutcome } from '../present/session';

const CLIENT = 'ca-pub-8814590710596560';
const SCRIPT_URL = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;

// Drop `testAds &&` here and in `ui/shell.ts` when ads go live for everyone.
const live = testAds && !inPortal && !inItch && import.meta.env.PROD;

interface AdPlacementInfo {
  breakStatus?: string;
}

interface AdBreak {
  type: 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAd: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (info: AdPlacementInfo) => void;
}

type AdCommand = AdBreak | { preloadAdBreaks?: 'on' | 'auto'; sound?: 'on' | 'off' };

declare global {
  interface Window {
    adsbygoogle?: AdCommand[];
  }
}

/** Development only (`?adfake`): a pretend ad of two seconds, so the offers can be tried before AdSense approves H5 Games Ads. Not in the production build. */
const fakeAds = import.meta.env.DEV && new URLSearchParams(location.search).has('adfake');
const FAKE_AD_MS = 2000;

/** How long a failed ask rests before the game asks again (an ad may be there next time). */
const RETRY_MS = 30_000;

let started = false;
/** The player asked: the ad is on screen, or about to be, and this hears how it went. */
let listener: ((outcome: RewardedOutcome) => void) | null = null;
/** Google has an ad ready: calling it plays it. */
let showAd: (() => void) | null = null;
let asking = false;
let lastAsk = -Infinity;
let quiet: (on: boolean) => void = () => undefined;

/** How the game's sound goes quiet while Google's ad plays, and comes back after. */
export function onRewardedAudio(fn: (on: boolean) => void): void {
  quiet = fn;
}

function push(command: AdCommand): void {
  (window.adsbygoogle ??= []).push(command);
}

export function startAds(): void {
  if (!live) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = SCRIPT_URL;
  script.dataset.adClient = CLIENT;
  script.dataset.adFrequencyHint = '30s';
  if (new URLSearchParams(location.search).has('adtest')) script.dataset.adbreakTest = 'on';
  // An ad blocker or no network: the game runs the same.
  script.onerror = () => script.remove();
  document.head.append(script);
  started = true;
  push({ preloadAdBreaks: 'on', sound: 'on' });
  prepare();
}

/** Asks Google for an ad to keep ready; at most one ask at a time and one every `RETRY_MS`. */
function prepare(): void {
  if (!started || asking || showAd || performance.now() - lastAsk < RETRY_MS) return;
  asking = true;
  lastAsk = performance.now();
  const settle = (outcome: RewardedOutcome): void => {
    const heard = listener;
    listener = null;
    heard?.(outcome);
  };
  push({
    type: 'reward',
    name: 'reward',
    beforeReward: (show) => {
      showAd = show;
    },
    beforeAd: () => quiet(true),
    afterAd: () => quiet(false),
    adViewed: () => settle('watched'),
    adDismissed: () => settle('dismissed'),
    adBreakDone: (info) => {
      asking = false;
      showAd = null;
      quiet(false);
      // Not watched, not dismissed: no ad came. Google says why; frequency capping is "not now".
      settle(info.breakStatus === 'frequencyCapped' ? 'cooldown' : 'unavailable');
      // The next one is asked for right away after an ad, later after a miss.
      if (info.breakStatus === 'viewed' || info.breakStatus === 'dismissed') lastAsk = -Infinity;
      window.setTimeout(prepare, info.breakStatus === 'viewed' || info.breakStatus === 'dismissed' ? 0 : RETRY_MS);
    },
  });
}

/**
 * An ad is ready to play: the offers show only then (Google's advice, and honest to the player).
 * Cheap enough to ask every frame; it also nudges the next ask along.
 */
export function adReady(): boolean {
  if (fakeAds) return true;
  if (!live) return false;
  if (showAd === null) prepare();
  return showAd !== null;
}

/**
 * Plays the ready ad and says how it went; only `watched` pays. False where Google's ads are not
 * on. The answer always comes later, never inside
 * this call.
 */
export function rewardedAdsense(done: (outcome: RewardedOutcome) => void): boolean {
  if (fakeAds) {
    quiet(true);
    window.setTimeout(() => {
      quiet(false);
      done('watched');
    }, FAKE_AD_MS);
    return true;
  }
  if (!live) return false;
  const play = showAd;
  if (!play || listener) {
    window.setTimeout(() => done('unavailable'), 0);
    return true;
  }
  showAd = null;
  listener = done;
  try {
    play();
  } catch {
    listener = null;
    quiet(false);
    window.setTimeout(() => done('unavailable'), 0);
  }
  return true;
}
