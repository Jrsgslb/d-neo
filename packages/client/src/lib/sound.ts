// ---------------------------------------------------------------------------
// Sound Manager v2 — 斗始皇 audio system (QQ斗地主 style)
//
// 4 layers (bottom to top):
//   1. BGM        — scene-based (lobby / bidding / playing), crossfade
//   2. SFX        — real card sounds (slam, deal, shuffle, alert, bomb)
//   3. Voice      — per-rank singles/pairs, short hand type names, variants
//   4. Chat voice — quick chat voice lines
//
// Key design: SFX and voice are separate channels, SFX plays immediately,
// voice plays after a 200ms delay for natural layering.
// ---------------------------------------------------------------------------

import { HandType } from '@ddz/shared';
import type { Rank } from '@ddz/shared';

// ---------------------------------------------------------------------------
// BGM: scene-based with crossfade
// ---------------------------------------------------------------------------

type Scene = 'lobby' | 'bidding' | 'playing' | 'none';

const BGM_FILES: Record<Exclude<Scene, 'none'>, string> = {
  lobby:   '/audio/bgm/lobby.mp3',
  bidding: '/audio/bgm/playing.mp3',
  playing: '/audio/bgm/bidding.mp3',
};

let bgmAudio: HTMLAudioElement | null = null;
let currentScene: Scene = 'none';
let bgmFadeTimer: ReturnType<typeof setInterval> | null = null;

export function switchBGM(scene: Scene): void {
  if (muted || scene === currentScene) return;
  currentScene = scene;

  if (bgmFadeTimer) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }

  if (scene === 'none') {
    fadeOutBGM();
    return;
  }

  const src = BGM_FILES[scene];

  if (bgmAudio) {
    const old = bgmAudio;
    bgmFadeTimer = setInterval(() => {
      old.volume = Math.max(0, old.volume - 0.02);
      if (old.volume <= 0) {
        old.pause();
        if (bgmFadeTimer) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }
      }
    }, 50);
  }

  const a = new Audio(src);
  a.loop = true;
  a.volume = 0;
  a.play().catch(() => {});
  bgmAudio = a;

  const fadeIn = setInterval(() => {
    if (bgmAudio !== a) { clearInterval(fadeIn); return; }
    a.volume = Math.min(0.25, a.volume + 0.01);
    if (a.volume >= 0.25) clearInterval(fadeIn);
  }, 50);
}

function fadeOutBGM(): void {
  if (!bgmAudio) return;
  const a = bgmAudio;
  const t = setInterval(() => {
    a.volume = Math.max(0, a.volume - 0.02);
    if (a.volume <= 0) { a.pause(); clearInterval(t); }
  }, 50);
  bgmAudio = null;
}

export function stopBGM(): void {
  currentScene = 'none';
  if (bgmAudio) { bgmAudio.pause(); bgmAudio = null; }
}

export function setBGMVolume(vol: number): void {
  if (bgmAudio) bgmAudio.volume = Math.max(0, Math.min(1, vol));
}

// ---------------------------------------------------------------------------
// SFX layer — real card sounds (separate from voice, can overlap with voice)
// ---------------------------------------------------------------------------

const SFX = {
  'card-slam':     '/audio/sfx/card-slam.wav',
  'card-deal':     '/audio/sfx/card-deal.wav',
  'card-shuffle':  '/audio/sfx/card-shuffle.wav',
  'alert-warn':    '/audio/sfx/alert-warn.wav',
  'bomb-boom':     '/audio/sfx/bomb-boom.wav',
  'rocket-launch': '/audio/sfx/rocket-launch.wav',
  'turn-bell':     '/audio/sfx/turn-bell.wav',
  'tick-clock':    '/audio/sfx/tick-clock.wav',
  'win-fanfare':   '/audio/sfx/win-fanfare.wav',
  'lose-sad':      '/audio/sfx/lose-sad.wav',
  'emote-splat':   '/audio/sfx/emote-splat.wav',
  'emote-splash':  '/audio/sfx/emote-splash.wav',
  'emote-chime':   '/audio/sfx/emote-chime.wav',
  'emote-slap':    '/audio/sfx/emote-slap.wav',
} as const;

type SfxName = keyof typeof SFX;

function playSfx(name: SfxName, volume = 0.6): void {
  if (muted) return;
  try {
    const a = new Audio(SFX[name]);
    a.volume = volume;
    a.play().catch(() => {});
  } catch {}
}

// ---------------------------------------------------------------------------
// Voice layer — character voices with anti-overlap
// ---------------------------------------------------------------------------

let currentVoice: HTMLAudioElement | null = null;

function stopVoice(): void {
  if (currentVoice) {
    currentVoice.pause();
    currentVoice.currentTime = 0;
    currentVoice = null;
  }
}

function playVoice(path: string, volume = 0.85): void {
  if (muted) return;
  stopVoice();
  try {
    const a = new Audio(path);
    a.volume = volume;
    a.play().catch(() => {});
    currentVoice = a;
    a.addEventListener('ended', () => { if (currentVoice === a) currentVoice = null; });
  } catch {}
}

function playVoiceDelayed(path: string, delayMs = 200, volume = 0.85): void {
  setTimeout(() => playVoice(path, volume), delayMs);
}

// ---------------------------------------------------------------------------
// Voice file lookup — per-rank singles/pairs + hand type names
// ---------------------------------------------------------------------------

type CharPrefix = 'lord' | 'bear';

function singleVoicePath(char: CharPrefix, rank: Rank): string {
  return `/audio/voice/${char}-single-${rank}.wav`;
}

function pairVoicePath(char: CharPrefix, rank: Rank): string {
  return `/audio/voice/${char}-pair-${rank}.wav`;
}

function handTypeVoicePath(char: CharPrefix, handType: HandType): string | null {
  const map: Partial<Record<HandType, string>> = {
    [HandType.TRIPLE]:            `${char}-triple`,
    [HandType.TRIPLE_ONE]:        `${char}-triple1`,
    [HandType.TRIPLE_TWO]:        `${char}-triple2`,
    [HandType.STRAIGHT]:          `${char}-straight`,
    [HandType.CONSECUTIVE_PAIRS]: `${char}-pairs`,
    [HandType.AIRPLANE]:          `${char}-airplane`,
    [HandType.AIRPLANE_WINGS]:    `${char}-airwings`,
    [HandType.BOMB]:              `${char}-bomb`,
    [HandType.KING_BOMB]:         `${char}-kingbomb`,
    [HandType.QUAD_TWO]:          `${char}-quad2`,
    [HandType.QUAD_FOUR]:         `${char}-quad4`,
  };
  const file = map[handType];
  return file ? `/audio/voice/${file}.wav` : null;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function passVoicePath(char: CharPrefix): string {
  const variant = pickRandom([1, 2, 3]);
  return `/audio/voice/${char}-pass-${variant}.wav`;
}

function bidVoicePath(char: CharPrefix, value: number): string {
  return `/audio/voice/${char}-bid${value}.wav`;
}

function eventVoicePath(char: CharPrefix, event: 'win' | 'lose' | 'spring'): string {
  return `/audio/voice/${char}-${event}.wav`;
}

function alertVoicePath(char: CharPrefix, remaining: 1 | 2): string {
  return `/audio/voice/${char}-alert${remaining}.wav`;
}

// ---------------------------------------------------------------------------
// Chat voice
// ---------------------------------------------------------------------------

const CHAT_VOICE: Record<string, string> = {
  '快点啊!':       '/audio/chat-hurry.wav',
  '我等的花都谢了': '/audio/chat-flower.wav',
  '大哥别杀我':    '/audio/chat-mercy.wav',
  '稳住,我们能赢': '/audio/chat-stable.wav',
  '你是故意的吧':  '/audio/chat-purpose.wav',
  '厉害厉害':     '/audio/chat-awesome.wav',
  '不可能!':      '/audio/chat-impossible.wav',
  '别走!':        '/audio/chat-stay.wav',
  '我太难了':      '/audio/chat-hard.wav',
  '给你点颜色看看': '/audio/chat-color.wav',
  '炸弹准备好了':  '/audio/chat-bomb-warn.wav',
  '春天来了':      '/audio/chat-spring-warn.wav',
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

let muted = false;

export function preloadSounds(): void {
  Object.values(SFX).forEach((p) => {
    const a = new Audio(p); a.preload = 'auto'; a.load();
  });
}

/**
 * Play card play sound: SFX slam + delayed voice (if human).
 *
 * @param handType  - the identified hand type
 * @param rank      - the leading card's rank (for single/pair voice lookup)
 * @param isHuman   - whether this is the local human player
 * @param isLandlord - whether the player is landlord (秦始皇 voice)
 */
export function playCardSound(
  handType: HandType,
  rank: Rank,
  isHuman: boolean,
  isLandlord: boolean,
): void {
  if (muted) return;

  const char: CharPrefix = isLandlord ? 'lord' : 'bear';

  if (handType === HandType.BOMB) {
    playSfx('bomb-boom', 0.7);
    if (isHuman) {
      playVoiceDelayed(handTypeVoicePath(char, handType)!, 300);
    }
    return;
  }

  if (handType === HandType.KING_BOMB) {
    playSfx('rocket-launch', 0.7);
    if (isHuman) {
      playVoiceDelayed(handTypeVoicePath(char, handType)!, 400);
    }
    return;
  }

  // Normal play: card slam SFX
  playSfx('card-slam', 0.7);

  if (!isHuman) return; // AI only gets SFX

  // Human voice: single/pair report rank, others report type name
  if (handType === HandType.SINGLE) {
    playVoiceDelayed(singleVoicePath(char, rank), 150);
  } else if (handType === HandType.PAIR) {
    playVoiceDelayed(pairVoicePath(char, rank), 150);
  } else {
    const path = handTypeVoicePath(char, handType);
    if (path) playVoiceDelayed(path, 200);
  }
}

/**
 * Play pass voice.
 */
export function playPassSound(isHuman: boolean, isLandlord: boolean): void {
  if (muted) return;
  if (isHuman) {
    playVoice(passVoicePath(isLandlord ? 'lord' : 'bear'));
  }
}

/**
 * Play bid voice.
 */
export function playBidSound(value: number, isHuman: boolean, isLandlord: boolean): void {
  if (muted) return;
  if (isHuman) {
    const char: CharPrefix = isLandlord ? 'lord' : 'bear';
    playVoice(bidVoicePath(char, value));
  }
}

/**
 * Play game event voice (win/lose/spring).
 */
export function playEventSound(event: 'win' | 'lose' | 'spring', isLandlord: boolean): void {
  if (muted) return;
  if (event === 'win') {
    playSfx('win-fanfare', 0.5);
    playVoiceDelayed(eventVoicePath(isLandlord ? 'lord' : 'bear', 'win'), 300);
  } else if (event === 'lose') {
    playSfx('lose-sad', 0.5);
    playVoiceDelayed(eventVoicePath(isLandlord ? 'lord' : 'bear', 'lose'), 300);
  } else {
    playVoice(eventVoicePath(isLandlord ? 'lord' : 'bear', 'spring'));
  }
}

/**
 * Play alert when a player has 1-2 cards remaining.
 */
export function playAlertSound(remaining: 1 | 2, isLandlord: boolean): void {
  if (muted) return;
  playSfx('alert-warn', 0.5);
  playVoiceDelayed(alertVoicePath(isLandlord ? 'lord' : 'bear', remaining), 200);
}

/**
 * Play basic SFX (no voice).
 */
export function playSfxOnly(name: SfxName, volume = 0.6): void {
  playSfx(name, volume);
}

/**
 * Play emote impact sound.
 */
const EMOTE_SFX_MAP: Record<string, SfxName> = {
  egg: 'emote-splat', water: 'emote-splash', tomato: 'emote-splat',
  flower: 'emote-chime', slap: 'emote-slap',
};

export function playEmoteSound(emoteType: string): void {
  if (muted) return;
  const name = EMOTE_SFX_MAP[emoteType];
  if (name) playSfx(name, 0.7);
}

/**
 * Play chat voice.
 */
export function playChatSound(message: string): void {
  if (muted) return;
  const path = CHAT_VOICE[message];
  if (path) playVoice(path);
}

// ---------------------------------------------------------------------------
// Mute controls
// ---------------------------------------------------------------------------

export function setMuted(value: boolean): void {
  muted = value;
  if (value) { stopVoice(); stopBGM(); }
}

export function isMuted(): boolean { return muted; }

export function toggleMute(): boolean {
  muted = !muted;
  if (muted) { stopVoice(); stopBGM(); }
  return muted;
}

// Backward compat
export function playBGM(): void { switchBGM('lobby'); }
