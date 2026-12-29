import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithCustomToken,
  signInAnonymously,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  onSnapshot,
} from 'firebase/firestore';
import {
  Beer,
  Crown,
  QrCode,
  Users,
  CheckCircle2,
  XCircle,
  Sparkles,
  Trophy,
  ArrowRight,
  Copy,
  Check,
  UserPlus,
  RefreshCw,
  Volume2,
  VolumeX,
  PartyPopper,
  AlertCircle,
  Eye,
  Play,
  Award,
  GlassWater,
  ChevronLeft,
  HelpCircle,
  Link2,
  Share2,
  Edit3,
  ExternalLink,
  Star,
  Zap,
  Maximize2,
  X,
  Database,
} from 'lucide-react';

// ==========================================
// 基本定数（5種類の候補から4杯 A〜D を当てる新ルール）
// ==========================================
const CUP_LABELS = ['A', 'B', 'C', 'D'];
const TOTAL_CUPS = CUP_LABELS.length; // 4杯

// デフォルトの5種類
const DEFAULT_BEERS = [
  'オリオンビール',
  '晴れ風',
  '本麒麟',
  'エビスビール',
  '黒ラベル',
];

// 予定銘柄6種（ワンタップ入れ替え・6種拡張用プリセット）
const PLANNED_BEER_PRESETS = [
  'オリオンビール',
  '晴れ風',
  '本麒麟',
  'エビスビール',
  '黒ラベル',
  'アサヒゼロ',
];

const makeEmptyCupMap = () =>
  CUP_LABELS.reduce((acc, cup) => {
    acc[cup] = '';
    return acc;
  }, {});

const makeDefaultHostSelections = (beersList = DEFAULT_BEERS) =>
  CUP_LABELS.reduce((acc, cup, idx) => {
    acc[cup] = beersList[idx] || beersList[0] || '';
    return acc;
  }, {});

const NL = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const IDEOGRAPHIC_SPACE = String.fromCharCode(12288);
const STORAGE_FB_CFG_KEY = 'beer_party_firebase_cfg_v1';
const STORAGE_FALLBACK_UID_KEY = 'beer_party_fallback_uid_v1';

const getOrCreateFallbackUid = () => {
  try {
    const existing = window.localStorage.getItem(STORAGE_FALLBACK_UID_KEY);
    if (existing) return existing;
    const created = `guest_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    window.localStorage.setItem(STORAGE_FALLBACK_UID_KEY, created);
    return created;
  } catch (e) {
    return `guest_${Date.now().toString(36)}`;
  }
};

// URL文字列だけを安全に抽出（正規表現・バックスラッシュ不使用）
const extractHttpUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const httpsIdx = trimmed.indexOf('https://');
  const httpIdx = trimmed.indexOf('http://');
  const startIdx = httpsIdx !== -1 ? httpsIdx : httpIdx;
  if (startIdx === -1) {
    return trimmed.split('#')[0].trim();
  }
  let sub = trimmed.slice(startIdx);
  const delimiters = [' ', IDEOGRAPHIC_SPACE, '"', "'", '<', '>', NL, CR];
  delimiters.forEach((sep) => {
    const idx = sub.indexOf(sep);
    if (idx !== -1) {
      sub = sub.slice(0, idx);
    }
  });
  return sub.split('#')[0].trim();
};

const detectSandboxUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('usercontent.goog') ||
    lower.includes('scf.usercontent') ||
    lower.includes('googleusercontent.com') ||
    lower.includes('sandbox') ||
    lower.includes('about:srcdoc') ||
    lower.startsWith('blob:') ||
    lower.startsWith('data:')
  );
};

const detectPrivateEditorUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('gemini.google.com/app') ||
    (lower.includes('gemini.google.com/u/') && lower.includes('/app'))
  );
};

const isBarePlatformOrigin = (url) => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'gemini.google.com' || host === 'aistudio.google.com') &&
      (parsed.pathname === '/' || !parsed.pathname)
    ) {
      return true;
    }
    return false;
  } catch (e) {
    return true;
  }
};

const classifyPublicUrl = (rawInput) => {
  const cleanUrl = extractHttpUrl(rawInput);
  if (!cleanUrl) {
    return { status: 'empty', cleanUrl: '', message: '' };
  }
  if (detectSandboxUrl(cleanUrl)) {
    return {
      status: 'sandbox',
      cleanUrl,
      message:
        'プレビュー専用の一時URLのため、外部スマホで読み取ると404エラーになります。公開URLを貼り付けてください。',
    };
  }
  if (detectPrivateEditorUrl(cleanUrl)) {
    return {
      status: 'private',
      cleanUrl,
      message:
        '編集画面URL（/app/）はあなた専用のため外部スマホでは開けません。GitHub Pages等の公開URLをご利用ください。',
    };
  }
  let parsed = null;
  try {
    parsed = new URL(cleanUrl);
  } catch (e) {
    return {
      status: 'invalid',
      cleanUrl,
      message: 'https:// から始まる完全なURLを貼り付けてください。',
    };
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    isBarePlatformOrigin(cleanUrl)
  ) {
    return {
      status: 'invalid',
      cleanUrl,
      message: '有効な公開URL（https://...）を貼り付けてください。',
    };
  }
  return { status: 'valid', cleanUrl, message: '' };
};

const getAutoDetectedPublicUrl = () => {
  if (typeof window === 'undefined') return '';
  const currentCheck = classifyPublicUrl(
    window.location.href.split('#')[0].split('?')[0]
  );
  if (currentCheck.status === 'valid') {
    return currentCheck.cleanUrl;
  }
  if (typeof document !== 'undefined' && document.referrer) {
    const refCheck = classifyPublicUrl(document.referrer);
    if (refCheck.status === 'valid') {
      return refCheck.cleanUrl;
    }
  }
  return '';
};

const extractConfigField = (text, fieldName) => {
  if (!text || typeof text !== 'string') return '';
  const idx = text.indexOf(fieldName);
  if (idx === -1) return '';
  const afterKey = text.slice(idx + fieldName.length);
  const colonIdx = afterKey.indexOf(':');
  if (colonIdx === -1) return '';
  const afterColon = afterKey.slice(colonIdx + 1).trim();
  const quoteChar = afterColon[0];
  if (quoteChar !== '"' && quoteChar !== "'") return '';
  const endQuoteIdx = afterColon.indexOf(quoteChar, 1);
  if (endQuoteIdx === -1) return '';
  return afterColon.slice(1, endQuoteIdx).trim();
};

const parsePastedFirebaseConfig = (rawText) => {
  const apiKey = extractConfigField(rawText, 'apiKey');
  const projectId = extractConfigField(rawText, 'projectId');
  const authDomain =
    extractConfigField(rawText, 'authDomain') ||
    (projectId ? `${projectId}.firebaseapp.com` : '');
  const appIdVal = extractConfigField(rawText, 'appId');

  if (!apiKey || !projectId) return null;
  const result = { apiKey, authDomain, projectId };
  if (appIdVal) result.appId = appIdVal;
  return result;
};

const encodeFirebaseCfgParam = (cfg) => {
  if (!cfg || !cfg.apiKey || !cfg.projectId) return '';
  try {
    const compact = { k: cfg.apiKey, p: cfg.projectId };
    if (cfg.appId) compact.a = cfg.appId;
    if (cfg.authDomain && cfg.authDomain !== `${cfg.projectId}.firebaseapp.com`) {
      compact.d = cfg.authDomain;
    }
    return btoa(JSON.stringify(compact))
      .split('+')
      .join('-')
      .split('/')
      .join('_')
      .split('=')
      .join('');
  } catch (e) {
    return '';
  }
};

const decodeFirebaseCfgParam = (encoded) => {
  if (!encoded || typeof encoded !== 'string') return null;
  try {
    let b64 = encoded.trim().split('-').join('+').split('_').join('/');
    while (b64.length % 4 !== 0) {
      b64 += '=';
    }
    const parsed = JSON.parse(atob(b64));
    if (!parsed || !parsed.k || !parsed.p) return null;
    const cfg = {
      apiKey: parsed.k,
      projectId: parsed.p,
      authDomain: parsed.d || `${parsed.p}.firebaseapp.com`,
    };
    if (parsed.a) cfg.appId = parsed.a;
    return cfg;
  } catch (e) {
    return null;
  }
};

const getHashAndQueryParam = (key) => {
  if (typeof window === 'undefined') return '';
  try {
    const rawHash = window.location.hash || '';
    const cleanHash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
    const hashParams = new URLSearchParams(cleanHash);
    const fromHash = hashParams.get(key);
    if (fromHash) return fromHash.trim();

    const searchParams = new URLSearchParams(window.location.search || '');
    const fromSearch = searchParams.get(key);
    if (fromSearch) return fromSearch.trim();
  } catch (e) {
    // ignore
  }
  return '';
};

const extractRoomCodeFromLocation = () => {
  const val = getHashAndQueryParam('room');
  return val ? val.toUpperCase() : '';
};

const resolveInitialFirebaseConfig = () => {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    try {
      const envCfg =
        typeof __firebase_config === 'string'
          ? JSON.parse(__firebase_config)
          : __firebase_config;
      if (envCfg && envCfg.apiKey) {
        return { config: envCfg, source: 'env', customCfg: null };
      }
    } catch (e) {
      // ignore
    }
  }

  if (typeof window !== 'undefined') {
    const urlCfgEncoded = getHashAndQueryParam('cfg');
    const decodedFromUrl = decodeFirebaseCfgParam(urlCfgEncoded);
    if (decodedFromUrl) {
      try {
        window.localStorage.setItem(
          STORAGE_FB_CFG_KEY,
          JSON.stringify(decodedFromUrl)
        );
      } catch (e) {
        // ignore
      }
      return {
        config: decodedFromUrl,
        source: 'custom',
        customCfg: decodedFromUrl,
      };
    }

    try {
      const savedRaw = window.localStorage.getItem(STORAGE_FB_CFG_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && parsed.apiKey && parsed.projectId) {
          return { config: parsed, source: 'custom', customCfg: parsed };
        }
      }
    } catch (e) {
      // ignore
    }
  }

  return { config: null, source: 'none', customCfg: null };
};

const appId =
  typeof __app_id !== 'undefined' && __app_id
    ? __app_id
    : 'blind-beer-tasting-party';

// ==========================================
// Web Audio API ゴージャス・サウンドエンジン
// ==========================================
let sharedAudioCtx = null;
let sharedNoiseBuffer = null;
let sharedMasterBus = null;
let sharedDrumrollBuffers = new Map();

const getSharedAudioContext = () => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioContextClass();
    sharedNoiseBuffer = null;
    sharedMasterBus = null;
    sharedDrumrollBuffers = new Map();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

const getMasterAudioBus = (ctx) => {
  if (sharedMasterBus) return sharedMasterBus;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, ctx.currentTime);
  compressor.knee.setValueAtTime(18, ctx.currentTime);
  compressor.ratio.setValueAtTime(6, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.22, ctx.currentTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.85, ctx.currentTime);

  const delay = ctx.createDelay(1.0);
  delay.delayTime.setValueAtTime(0.17, ctx.currentTime);
  const feedback = ctx.createGain();
  feedback.gain.setValueAtTime(0.26, ctx.currentTime);
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.setValueAtTime(3200, ctx.currentTime);
  const wetGain = ctx.createGain();
  wetGain.gain.setValueAtTime(0.24, ctx.currentTime);

  delay.connect(echoFilter);
  echoFilter.connect(feedback);
  feedback.connect(delay);
  echoFilter.connect(wetGain);

  compressor.connect(masterGain);
  wetGain.connect(masterGain);
  masterGain.connect(ctx.destination);

  sharedMasterBus = {
    dry: compressor,
    reverb: delay,
  };
  return sharedMasterBus;
};

const getNoiseBuffer = (ctx) => {
  if (sharedNoiseBuffer) return sharedNoiseBuffer;
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
};

const triggerBrassVoice = (ctx, bus, freq, startTime, duration, volume = 0.16) => {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.8, startTime);
  filter.frequency.setValueAtTime(Math.min(freq * 1.4, 900), startTime);
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(freq * 6.5, 6800),
    startTime + Math.min(0.07, duration * 0.35)
  );
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(freq * 3.8, 3800),
    startTime + duration
  );

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
  gain.gain.setValueAtTime(volume * 0.88, startTime + Math.min(0.08, duration * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.06);

  [-6, 6].forEach((detuneCents, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.setValueAtTime(detuneCents, startTime);
    osc.connect(filter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.08);
  });

  filter.connect(gain);
  gain.connect(bus.dry);
  gain.connect(bus.reverb);
};

const triggerBellNote = (ctx, bus, freq, startTime, duration, volume = 0.14) => {
  const oscMain = ctx.createOscillator();
  const oscOvertone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(freq, startTime);

  oscOvertone.type = 'triangle';
  oscOvertone.frequency.setValueAtTime(freq * 2.0, startTime);
  overtoneGain.gain.setValueAtTime(0.3, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscMain.connect(gain);
  oscOvertone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(bus.dry);
  gain.connect(bus.reverb);

  oscMain.start(startTime);
  oscOvertone.start(startTime);
  oscMain.stop(startTime + duration + 0.04);
  oscOvertone.stop(startTime + duration + 0.04);
};

const triggerSnareHit = (ctx, bus, startTime, velocity = 0.2) => {
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(2200, startTime);
  bandpass.Q.setValueAtTime(0.9, startTime);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(velocity, startTime);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);

  noiseSrc.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(bus.dry);

  noiseSrc.start(startTime);
  noiseSrc.stop(startTime + 0.08);

  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(210, startTime);
  bodyOsc.frequency.exponentialRampToValueAtTime(115, startTime + 0.045);
  bodyGain.gain.setValueAtTime(velocity * 0.65, startTime);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.05);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(bus.dry);
  bodyOsc.start(startTime);
  bodyOsc.stop(startTime + 0.055);
};

const triggerTimpaniHit = (ctx, bus, freq, startTime, duration = 0.45, volume = 0.35) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 1.32, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.07);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(bus.dry);
  gain.connect(bus.reverb);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
};

const triggerCymbalCrash = (ctx, bus, startTime, duration = 1.4, volume = 0.22) => {
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(5200, startTime);

  const shimmerFilter = ctx.createBiquadFilter();
  shimmerFilter.type = 'peaking';
  shimmerFilter.frequency.setValueAtTime(8500, startTime);
  shimmerFilter.gain.setValueAtTime(5, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  noiseSrc.connect(highpass);
  highpass.connect(shimmerFilter);
  shimmerFilter.connect(gain);
  gain.connect(bus.dry);
  gain.connect(bus.reverb);

  noiseSrc.start(startTime);
  noiseSrc.stop(startTime + duration + 0.05);
};

// 生ドラムのプレスロール（ドルルルルル…）＋クラッシュシンバル（ジャン！）を高精細ステレオ波形として合成・キャッシュ
const getRealisticDrumrollBuffer = (ctx, rollDuration = 1.24) => {
  const cacheKey = `${ctx.sampleRate}_${rollDuration.toFixed(2)}`;
  if (sharedDrumrollBuffers.has(cacheKey)) {
    return sharedDrumrollBuffers.get(cacheKey);
  }

  const sr = ctx.sampleRate;
  const tailSec = 1.38;
  const totalSamples = Math.ceil((rollDuration + tailSec) * sr);
  const buffer = ctx.createBuffer(2, totalSamples, sr);
  const outL = buffer.getChannelData(0);
  const outR = buffer.getChannelData(1);

  // 再現性の高い擬似乱数（左右スティックやシンバルのステレオ広がり生成用）
  let rngState = 2463534242;
  const nextRand = () => {
    rngState ^= rngState << 13;
    rngState ^= rngState >>> 17;
    rngState ^= rngState << 5;
    return ((rngState >>> 0) / 4294967296) * 2 - 1;
  };

  // スネア単発波形プロトタイプ生成（メイン打撃用 / プレスバウンス用）
  const buildSnarePrototype = (overtoneHz, isBuzzBounce) => {
    const dur = isBuzzBounce ? 0.075 : 0.135;
    const len = Math.floor(sr * dur);
    const proto = new Float32Array(len);

    const svfF = 2 * Math.sin((Math.PI * Math.min(3400, sr * 0.28)) / sr);
    const svfQ = 0.72;
    let low = 0;
    let band = 0;
    let headPhase = 0;

    const headDecay = isBuzzBounce ? 0.015 : 0.028;
    const overtoneDecay = isBuzzBounce ? 0.011 : 0.019;
    const wireDecay = isBuzzBounce ? 0.031 : 0.048;
    const headAmp = isBuzzBounce ? 0.26 : 0.48;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const white = nextRand();
      low += svfF * band;
      const high = white - low - svfQ * band;
      band += svfF * high;

      // スナッピー（響き線）のザラッとした高域成分
      const wireNoise = band * 0.65 + high * 0.52;
      const wireEnv = (1 - Math.exp(-t / 0.0011)) * Math.exp(-t / wireDecay);

      // 打面の胴鳴り（アタック直後のわずかなピッチ下降を含む）
      const instHeadFreq = 188 + 56 * Math.exp(-t / 0.0055);
      headPhase += (2 * Math.PI * instHeadFreq) / sr;
      const headBody = Math.sin(headPhase) * Math.exp(-t / headDecay) * headAmp;
      const headOvertone =
        Math.sin(2 * Math.PI * overtoneHz * t) *
        Math.exp(-t / overtoneDecay) *
        (isBuzzBounce ? 0.14 : 0.22);

      // スティックが皮を叩くアタックトランジェント
      const stickClick =
        (Math.sin(2 * Math.PI * 2850 * t) * Math.exp(-t / 0.0013) * 0.34 +
          Math.sin(2 * Math.PI * 1280 * t) * Math.exp(-t / 0.0024) * 0.24) *
        (isBuzzBounce ? 0.78 : 1.0);

      proto[i] = headBody + headOvertone + stickClick + wireNoise * wireEnv * 0.74;
    }
    return proto;
  };

  const fullSnareL = buildSnarePrototype(342, false);
  const fullSnareR = buildSnarePrototype(354, false);
  const buzzSnareL = buildSnarePrototype(346, true);
  const buzzSnareR = buildSnarePrototype(358, true);

  const mixPrototype = (proto, startSec, gain, panL, panR) => {
    const startIdx = Math.max(0, Math.floor(startSec * sr));
    const endIdx = Math.min(totalSamples, startIdx + proto.length);
    const gL = gain * panL;
    const gR = gain * panR;
    for (let i = startIdx; i < endIdx; i++) {
      const v = proto[i - startIdx];
      outL[i] += v * gL;
      outR[i] += v * gR;
    }
  };

  // 1. 緻密なスネア・プレスロール（「ドルルルルルルル……」）
  const rollStopSec = Math.max(0.2, rollDuration - 0.038);
  let tCursor = 0.0;
  let strokeCount = 0;

  while (tCursor < rollStopSec) {
    const progress = tCursor / rollStopSec;
    const isRight = strokeCount % 2 === 1;
    const panL = isRight ? 0.82 : 1.0;
    const panR = isRight ? 1.0 : 0.82;

    // 最初から勢いよく鳴り、終盤に向けて自然にクレッシェンド
    const baseGain = 0.58 + 0.42 * Math.pow(progress, 1.5);
    const humanVel = 0.94 + 0.06 * ((nextRand() + 1) * 0.5);

    // メインストローク
    mixPrototype(
      isRight ? fullSnareR : fullSnareL,
      tCursor,
      baseGain * humanVel,
      panL,
      panR
    );

    // スティックが打面で細かく弾むプレスロールのバウンス（3連バウンス）
    const buzzProto = isRight ? buzzSnareR : buzzSnareL;
    const bounces = [
      { dt: 0.012, g: 0.64 },
      { dt: 0.0225, g: 0.42 },
      { dt: 0.0315, g: 0.25 },
    ];
    bounces.forEach((b) => {
      if (tCursor + b.dt < rollStopSec + 0.012) {
        mixPrototype(buzzProto, tCursor + b.dt, baseGain * b.g, panL, panR);
      }
    });

    const interval = 0.053 - 0.007 * progress + nextRand() * 0.0018;
    tCursor += Math.max(0.041, interval);
    strokeCount++;
  }

  // 2. 締めのフラム＋リムショットスネア＋バスドラム＋鮮やかなクラッシュシンバル（「ジャン！！／シャーン！！」）
  const hitSec = rollDuration;
  // 直前のフラム装飾音（タ・ダン！）
  mixPrototype(fullSnareL, Math.max(0, hitSec - 0.022), 0.62, 1.0, 0.8);
  // メインのリムショット強打
  mixPrototype(fullSnareR, hitSec, 1.32, 0.9, 1.0);

  const hitIdx = Math.floor(hitSec * sr);
  const crashSamples = Math.min(totalSamples - hitIdx, Math.floor(tailSec * sr));

  // シンバルの非調和金属モード周波数群（ブロンズシンバル特有の倍音構成）
  const cymbalModes = [337, 461, 619, 829, 1103, 1487, 1993, 2677, 3581, 4789, 6323];
  const cymF = 2 * Math.sin((Math.PI * Math.min(4800, sr * 0.34)) / sr);
  let cLowL = 0;
  let cBandL = 0;
  let cLowR = 0;
  let cBandR = 0;
  let kickPhase = 0;

  for (let i = 0; i < crashSamples; i++) {
    const t = i / sr;
    const idx = hitIdx + i;

    // バスドラム（重心の低いアコースティックキック） + リムショットの木の鳴り
    let punch = 0;
    if (t < 0.24) {
      const kickFreq = 51 + 92 * Math.exp(-t / 0.018);
      kickPhase += (2 * Math.PI * kickFreq) / sr;
      const kickBody = Math.sin(kickPhase) * Math.exp(-t / 0.085) * 0.68;
      const rimCrack =
        (Math.sin(2 * Math.PI * 940 * t) * Math.exp(-t / 0.008) * 0.26 +
          Math.sin(2 * Math.PI * 2180 * t) * Math.exp(-t / 0.0045) * 0.22);
      punch = kickBody + rimCrack;
    }

    // クラッシュシンバル（金属倍音シマー ＋ ステレオ高域シズル）
    let modalSum = 0;
    if (t < 1.15) {
      const fm = Math.sin(2 * Math.PI * 43 * t) * 1.8 * Math.exp(-t / 0.25);
      for (let m = 0; m < cymbalModes.length; m++) {
        modalSum += Math.sin(2 * Math.PI * cymbalModes[m] * t + fm * (m + 1) * 0.25);
      }
      modalSum *= 0.026 * Math.exp(-t / 0.36);
    }

    const nL = nextRand();
    cLowL += cymF * cBandL;
    const cHighL = nL - cLowL - 0.55 * cBandL;
    cBandL += cymF * cHighL;

    const nR = nextRand();
    cLowR += cymF * cBandR;
    const cHighR = nR - cLowR - 0.55 * cBandR;
    cBandR += cymF * cHighR;

    const attackEnv = 1 - Math.exp(-t / 0.003);
    const decayEnv = 0.44 * Math.exp(-t / 0.14) + 0.56 * Math.exp(-t / 0.48);
    const endFade =
      t > tailSec - 0.18 ? Math.max(0, (tailSec - t) / 0.18) : 1.0;
    const cymEnv = attackEnv * decayEnv * endFade;

    const sizzleL = (cHighL * 0.72 + cBandL * 0.36) * cymEnv * 0.56;
    const sizzleR = (cHighR * 0.72 + cBandR * 0.36) * cymEnv * 0.56;

    outL[idx] += punch + modalSum * endFade + sizzleL;
    outR[idx] += punch + modalSum * endFade + sizzleR;
  }

  // ピーク正規化＆自然なスタジオコンプレッション（音割れ防止・音圧調整）
  let peak = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const aL = Math.abs(outL[i]);
    const aR = Math.abs(outR[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  const norm = 1.12 / peak;
  for (let i = 0; i < totalSamples; i++) {
    outL[i] = Math.tanh(outL[i] * norm) * 0.86;
    outR[i] = Math.tanh(outR[i] * norm) * 0.86;
  }

  sharedDrumrollBuffers.set(cacheKey, buffer);
  return buffer;
};

const playSoundEffect = (type, enabled = true) => {
  if (!enabled) return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const bus = getMasterAudioBus(ctx);
    const now = ctx.currentTime;

    if (type === 'drumroll' || type === 'drumroll_finale') {
      const rollDuration = type === 'drumroll_finale' ? 1.62 : 1.24;
      const rollBuf = getRealisticDrumrollBuffer(ctx, rollDuration);
      const src = ctx.createBufferSource();
      src.buffer = rollBuf;

      const dryGain = ctx.createGain();
      dryGain.gain.setValueAtTime(0.95, now);

      const reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(0.16, now);

      src.connect(dryGain);
      dryGain.connect(bus.dry);
      src.connect(reverbSend);
      reverbSend.connect(bus.reverb);

      src.start(now);
    } else if (type === 'correct') {
      [
        { f: 1046.5, t: 0, d: 0.22 },
        { f: 1318.51, t: 0.14, d: 0.48 },
        { f: 1046.5, t: 0.28, d: 0.22 },
        { f: 1567.98, t: 0.42, d: 0.7 },
      ].forEach((n) => {
        triggerBellNote(ctx, bus, n.f, now + n.t, n.d, 0.22);
      });

      const chordT = now + 0.16;
      [261.63, 329.63, 392.0, 523.25].forEach((f) => {
        triggerBrassVoice(ctx, bus, f, chordT, 0.55, 0.1);
      });
      const sparkleNotes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
      sparkleNotes.forEach((f, idx) => {
        triggerBellNote(ctx, bus, f, now + 0.25 + idx * 0.045, 0.55, 0.13);
      });
      triggerCymbalCrash(ctx, bus, now + 0.42, 0.9, 0.14);
    } else if (type === 'wrong') {
      const wahHits = [
        { freqs: [185.0, 233.08, 311.13], t: 0, d: 0.19, slide: 0.96 },
        { freqs: [164.81, 207.65, 277.18], t: 0.21, d: 0.48, slide: 0.86 },
      ];
      wahHits.forEach((hit) => {
        hit.freqs.forEach((f) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, now + hit.t);
          osc.frequency.linearRampToValueAtTime(f * hit.slide, now + hit.t + hit.d);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1600, now + hit.t);
          filter.frequency.exponentialRampToValueAtTime(480, now + hit.t + hit.d);

          gain.gain.setValueAtTime(0.14, now + hit.t);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + hit.t + hit.d + 0.04);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(bus.dry);
          osc.start(now + hit.t);
          osc.stop(now + hit.t + hit.d + 0.05);
        });
      });
      triggerTimpaniHit(ctx, bus, 73.42, now + 0.21, 0.45, 0.25);
    } else if (type === 'suspense') {
      const introHits = [
        { t: 0.0, freqs: [130.81, 261.63, 392.0], timp: 98.0 },
        { t: 0.34, freqs: [138.59, 277.18, 415.3], timp: 103.83 },
        { t: 0.68, freqs: [146.83, 293.66, 440.0], timp: 110.0 },
      ];
      introHits.forEach((h) => {
        triggerTimpaniHit(ctx, bus, h.timp, now + h.t, 0.35, 0.32);
        h.freqs.forEach((f) => triggerBrassVoice(ctx, bus, f, now + h.t, 0.26, 0.11));
      });
    } else if (type === 'magic') {
      const harpScale = [
        293.66, 329.63, 369.99, 415.3, 466.16, 523.25, 587.33, 659.25, 739.99,
        830.61, 932.33, 1046.5, 1174.66, 1318.51, 1479.98, 1661.22, 1864.66,
      ];
      harpScale.forEach((f, idx) => {
        triggerBellNote(ctx, bus, f, now + idx * 0.052, 0.9, 0.14);
      });
      [293.66, 440.0, 554.37, 659.25, 880.0].forEach((f) => {
        triggerBrassVoice(ctx, bus, f, now + 0.45, 1.5, 0.07);
      });
      triggerCymbalCrash(ctx, bus, now + 0.85, 1.3, 0.12);
    } else if (type === 'fanfare') {
      triggerCymbalCrash(ctx, bus, now, 1.5, 0.24);
      triggerTimpaniHit(ctx, bus, 130.81, now, 0.6, 0.38);

      const fanfareScore = [
        { t: 0.0, d: 0.15, freqs: [130.81, 261.63, 392.0, 523.25] },
        { t: 0.16, d: 0.15, freqs: [261.63, 392.0, 659.25] },
        { t: 0.32, d: 0.15, freqs: [329.63, 523.25, 783.99] },
        { t: 0.48, d: 0.42, freqs: [130.81, 261.63, 523.25, 659.25, 1046.5], timp: 130.81 },
        { t: 0.93, d: 0.22, freqs: [174.61, 349.23, 523.25, 698.46, 880.0], timp: 174.61 },
        { t: 1.17, d: 0.22, freqs: [196.0, 392.0, 587.33, 783.99, 987.77], timp: 98.0 },
        {
          t: 1.42,
          d: 1.45,
          freqs: [130.81, 261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5],
          timp: 130.81,
          crash: true,
        },
      ];

      fanfareScore.forEach((step) => {
        step.freqs.forEach((f) => {
          triggerBrassVoice(ctx, bus, f, now + step.t, step.d, 0.11);
        });
        if (step.timp) {
          triggerTimpaniHit(ctx, bus, step.timp, now + step.t, 0.55, 0.34);
        }
        if (step.crash) {
          triggerCymbalCrash(ctx, bus, now + step.t, 1.8, 0.25);
        }
      });

      const victoryBells = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
      victoryBells.forEach((f, idx) => {
        triggerBellNote(ctx, bus, f, now + 1.45 + idx * 0.06, 1.1, 0.15);
      });
    } else if (type === 'beer_pour_build') {
      // グラスに黄金のビールがトクトク注がれ、きめ細かい炭酸が立ち昇るリアル環境音
      for (let i = 0; i < 9; i++) {
        const gt = now + i * 0.15 + (i % 2) * 0.03;
        const glugOsc = ctx.createOscillator();
        const glugGain = ctx.createGain();
        glugOsc.type = 'sine';
        const baseF = 240 + i * 22;
        glugOsc.frequency.setValueAtTime(baseF * 0.78, gt);
        glugOsc.frequency.exponentialRampToValueAtTime(baseF * 1.45, gt + 0.065);
        glugGain.gain.setValueAtTime(0.0001, gt);
        glugGain.gain.linearRampToValueAtTime(0.11, gt + 0.015);
        glugGain.gain.exponentialRampToValueAtTime(0.0001, gt + 0.085);
        glugOsc.connect(glugGain);
        glugGain.connect(bus.reverb);
        glugOsc.start(gt);
        glugOsc.stop(gt + 0.095);
      }

      const fizzSrc = ctx.createBufferSource();
      fizzSrc.buffer = getNoiseBuffer(ctx);
      const fizzBand = ctx.createBiquadFilter();
      fizzBand.type = 'bandpass';
      fizzBand.Q.setValueAtTime(0.85, now);
      fizzBand.frequency.setValueAtTime(1600, now);
      fizzBand.frequency.exponentialRampToValueAtTime(5800, now + 1.65);

      const fizzGain = ctx.createGain();
      fizzGain.gain.setValueAtTime(0.0001, now);
      fizzGain.gain.linearRampToValueAtTime(0.14, now + 0.35);
      fizzGain.gain.linearRampToValueAtTime(0.22, now + 1.45);
      fizzGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);

      fizzSrc.connect(fizzBand);
      fizzBand.connect(fizzGain);
      fizzGain.connect(bus.dry);
      fizzSrc.start(now);
      fizzSrc.stop(now + 1.8);
    } else if (type === 'beer_pop_shower') {
      // ビール瓶の王冠が「プシュッ！ポン！」と弾け飛び、ビールかけの泡が豪快に噴き出す音＋ジョッキ乾杯音
      [0, 0.11].forEach((offset, idx) => {
        const pt = now + offset;
        // 王冠の金属クリック音
        [3900, 6450].forEach((mf) => {
          const mOsc = ctx.createOscillator();
          const mGain = ctx.createGain();
          mOsc.type = 'triangle';
          mOsc.frequency.setValueAtTime(mf + idx * 240, pt);
          mGain.gain.setValueAtTime(0.18, pt);
          mGain.gain.exponentialRampToValueAtTime(0.0001, pt + 0.028);
          mOsc.connect(mGain);
          mGain.connect(bus.dry);
          mOsc.start(pt);
          mOsc.stop(pt + 0.032);
        });

        // 瓶口の「ポンッ！」という共鳴ポップ音
        const popOsc = ctx.createOscillator();
        const popGain = ctx.createGain();
        popOsc.type = 'sine';
        popOsc.frequency.setValueAtTime(165 + idx * 18, pt + 0.01);
        popOsc.frequency.exponentialRampToValueAtTime(490 + idx * 35, pt + 0.065);
        popGain.gain.setValueAtTime(0.32, pt + 0.01);
        popGain.gain.exponentialRampToValueAtTime(0.0001, pt + 0.085);
        popOsc.connect(popGain);
        popGain.connect(bus.dry);
        popOsc.start(pt + 0.01);
        popOsc.stop(pt + 0.09);
      });

      // 「プシュワァァァーーッ！！」高圧ビール＆クリーミー泡シャワー音
      for (let layer = 0; layer < 2; layer++) {
        const spraySrc = ctx.createBufferSource();
        spraySrc.buffer = getNoiseBuffer(ctx);
        spraySrc.loop = true;

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(layer === 0 ? 2400 : 4800, now + 0.02);

        const peak = ctx.createBiquadFilter();
        peak.type = 'peaking';
        peak.frequency.setValueAtTime(layer === 0 ? 4200 : 7600, now + 0.02);
        peak.gain.setValueAtTime(6, now + 0.02);

        const sprayGain = ctx.createGain();
        sprayGain.gain.setValueAtTime(0.0001, now + 0.02);
        sprayGain.gain.linearRampToValueAtTime(
          layer === 0 ? 0.24 : 0.16,
          now + 0.1
        );
        sprayGain.gain.exponentialRampToValueAtTime(
          layer === 0 ? 0.11 : 0.08,
          now + 1.2
        );
        sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);

        spraySrc.connect(hp);
        hp.connect(peak);
        peak.connect(sprayGain);
        sprayGain.connect(bus.dry);
        sprayGain.connect(bus.reverb);
        spraySrc.start(now + 0.02);
        spraySrc.stop(now + 3.15);
      }

      // 厚手ガラスジョッキの「カチン！！」乾杯クリスタル共鳴音
      const clinkT = now + 0.32;
      [1420, 2195, 3540, 4980].forEach((cf, idx) => {
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(cf, clinkT);
        cGain.gain.setValueAtTime(0.14 / (idx * 0.55 + 1), clinkT);
        cGain.gain.exponentialRampToValueAtTime(0.0001, clinkT + 0.55 - idx * 0.08);
        cOsc.connect(cGain);
        cGain.connect(bus.reverb);
        cOsc.connect(cGain);
        cGain.connect(bus.dry);
        cOsc.start(clinkT);
        cOsc.stop(clinkT + 0.6);
      });
    } else if (type === 'error') {
      [330, 261.63].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.11);
        gain.gain.setValueAtTime(0.22, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.12);
        osc.connect(gain);
        gain.connect(bus.dry);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.13);
      });
    }
  } catch (err) {
    // 自動再生制限時は無視
  }
};

// ==========================================
// 背景泡＆ド派手エフェクトコンポーネント群
// ==========================================
const BeerBubblesBackground = () => {
  const bubbles = useMemo(
    () =>
      Array.from({ length: 22 }).map((_, i) => ({
        id: i,
        left: `${(i * 19 + 7) % 96}%`,
        size: 6 + (i % 5) * 5,
        duration: 6 + (i % 6) * 2.2,
        delay: (i % 7) * 0.9,
      })),
    []
  );

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {bubbles.map((b) => (
        <div
          key={b.id}
          className="absolute bottom-[-30px] rounded-full bg-amber-200/30 border border-amber-100/40"
          style={{
            left: b.left,
            width: `${b.size}px`,
            height: `${b.size}px`,
            animation: `riseBubble ${b.duration}s infinite ease-in`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
};

const VictoryConfetti = ({ fading = false }) => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 110 }).map((_, i) => {
        const colors = [
          '#FFD700',
          '#F59E0B',
          '#FEF08A',
          '#FFFFFF',
          '#FB7185',
          '#38BDF8',
          '#A855F7',
          '#34D399',
        ];
        const emojis = ['🍺', '🍻', '👑', '✨', '🎉'];
        return {
          id: i,
          isEmoji: i % 8 === 0,
          emoji: emojis[i % emojis.length],
          left: `${(i * 13.7) % 100}%`,
          color: colors[i % colors.length],
          size: 9 + (i % 6) * 3,
          duration: 2.2 + (i % 5) * 0.65,
          delay: (i % 12) * 0.2,
          rotate: (i * 45) % 360,
        };
      }),
    []
  );

  const fireworks = useMemo(
    () => [
      { id: 1, top: '16%', left: '18%', delay: '0s', color: '#FDE047' },
      { id: 2, top: '22%', left: '80%', delay: '0.6s', color: '#FB7185' },
      { id: 3, top: '45%', left: '12%', delay: '1.2s', color: '#38BDF8' },
      { id: 4, top: '38%', left: '86%', delay: '1.7s', color: '#FBBF24' },
      { id: 5, top: '14%', left: '50%', delay: '0.9s', color: '#C084FC' },
    ],
    []
  );

  return (
    <div
      className={`fixed inset-0 pointer-events-none overflow-hidden z-[55] transition-opacity duration-[2200ms] ease-out ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {fireworks.map((fw) => (
        <div
          key={fw.id}
          className="absolute w-36 h-36 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            top: fw.top,
            left: fw.left,
            boxShadow: `0 0 30px ${fw.color}, inset 0 0 25px ${fw.color}`,
            border: `4px dotted ${fw.color}`,
            animation: `fireworkBurst 2.2s infinite ease-out`,
            animationDelay: fw.delay,
          }}
        />
      ))}

      {pieces.map((p) =>
        p.isEmoji ? (
          <div
            key={p.id}
            className="absolute top-[-40px] text-2xl select-none drop-shadow"
            style={{
              left: p.left,
              animation: `fallConfetti ${p.duration + 0.6}s infinite linear`,
              animationDelay: `${p.delay}s`,
            }}
          >
            {p.emoji}
          </div>
        ) : (
          <div
            key={p.id}
            className="absolute top-[-20px] rounded-sm shadow-sm"
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size * 1.7}px`,
              backgroundColor: p.color,
              transform: `rotate(${p.rotate}deg)`,
              animation: `fallConfetti ${p.duration}s infinite linear`,
              animationDelay: `${p.delay}s`,
            }}
          />
        )
      )}
    </div>
  );
};

const GoldenSunburst = ({
  colorClass = 'from-yellow-300/35 via-amber-400/10 to-transparent',
}) => (
  <div className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0">
    <div
      className="w-[180vmax] h-[180vmax] rounded-full opacity-75"
      style={{
        background:
          'repeating-conic-gradient(from 0deg, rgba(253, 224, 71, 0.26) 0deg 12deg, transparent 12deg 24deg)',
        animation: 'spinSlow 18s linear infinite',
      }}
    />
    <div
      className={`absolute w-[90vmin] h-[90vmin] rounded-full bg-radial ${colorClass} blur-3xl animate-pulse`}
    />
  </div>
);

const CupRevealCutInModal = ({ cutIn, onClose }) => {
  if (!cutIn) return null;

  const {
    phase,
    cupLabel,
    beerName,
    isPlayerView,
    myGuess,
    isCorrect,
    correctCountPlayers,
  } = cutIn;

  return (
    <div
      onClick={phase === 'revealed' ? onClose : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-hidden"
    >
      {phase === 'revealed' && (
        <div
          className="fixed inset-0 pointer-events-none bg-amber-200"
          style={{ animation: 'flashBang 0.65s ease-out forwards' }}
        />
      )}

      <div
        className="fixed w-[180vmax] h-[180vmax] pointer-events-none opacity-45"
        style={{
          background:
            phase === 'rolling'
              ? 'repeating-conic-gradient(from 0deg, rgba(245, 158, 11, 0.28) 0deg 10deg, transparent 10deg 20deg)'
              : isPlayerView && !isCorrect
              ? 'repeating-conic-gradient(from 0deg, rgba(244, 63, 94, 0.25) 0deg 12deg, transparent 12deg 24deg)'
              : 'repeating-conic-gradient(from 0deg, rgba(250, 204, 21, 0.35) 0deg 10deg, transparent 10deg 20deg)',
          animation:
            phase === 'rolling'
              ? 'spinSlow 3.5s linear infinite'
              : 'spinSlow 14s linear infinite',
        }}
      />

      {phase === 'rolling' ? (
        <div
          className="relative z-10 text-center space-y-6 max-w-lg w-full px-4"
          style={{ animation: 'shakeHard 0.16s infinite' }}
        >
          <div className="inline-block px-5 py-1.5 rounded-full bg-amber-500 text-amber-950 font-black text-sm tracking-widest uppercase shadow-lg">
            🥁 DRUMROLL... ドドドドドド！！
          </div>

          <div className="w-32 h-32 mx-auto rounded-full bg-gradient-to-br from-yellow-300 via-amber-500 to-amber-700 flex items-center justify-center shadow-[0_0_80px_rgba(251,191,36,0.9)] border-4 border-white">
            <span className="text-6xl font-black text-white drop-shadow">
              {cupLabel}
            </span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-100 drop-shadow-lg leading-tight">
            カップ {cupLabel} の正体は…！？
          </h2>

          {isPlayerView && myGuess && (
            <div className="bg-amber-950/90 border-2 border-amber-400/70 rounded-2xl p-3.5 text-amber-100 font-bold text-sm shadow-xl">
              あなたの予想：
              <strong className="text-yellow-300 text-base">{myGuess}</strong>
            </div>
          )}
        </div>
      ) : (
        <div
          className="relative z-10 text-center max-w-xl w-full bg-gradient-to-b from-amber-950 via-stone-950 to-amber-950 border-4 border-yellow-300 rounded-3xl p-6 sm:p-9 shadow-[0_0_90px_rgba(250,204,21,0.75)] space-y-5"
          style={{
            animation: 'slamDown 0.45s cubic-bezier(0.22, 1.35, 0.36, 1) forwards',
          }}
        >
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-yellow-400 text-amber-950 font-black text-xs sm:text-sm tracking-widest shadow">
            <Zap className="w-4 h-4 fill-current" />
            <span>カップ {cupLabel} 正解発表！！</span>
          </div>

          <div className="py-3 px-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-200 to-yellow-300 text-amber-950 shadow-inner border-2 border-white">
            <div className="text-xs font-black text-amber-800 mb-1">
              注がれていたビールは…
            </div>
            <div className="text-2xl sm:text-4xl font-black tracking-tight text-amber-950 leading-snug">
              🍺 {beerName} ！！
            </div>
          </div>

          {isPlayerView ? (
            <div
              className={`rounded-3xl p-5 border-4 shadow-2xl ${
                isCorrect
                  ? 'bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600 border-emerald-200 text-white'
                  : 'bg-gradient-to-br from-rose-700 via-red-700 to-stone-900 border-rose-300 text-rose-50'
              }`}
              style={{
                animation: isCorrect
                  ? 'stampSlam 0.5s cubic-bezier(0.18, 1.4, 0.36, 1) forwards'
                  : 'shakeHard 0.25s 2',
              }}
            >
              <div className="text-5xl sm:text-6xl font-black mb-1 drop-shadow-md">
                {isCorrect ? '⭕ 大正解！！' : '❌ 残念っ！！'}
              </div>
              <div className="text-sm sm:text-base font-extrabold opacity-95">
                {isCorrect
                  ? 'キターーー！！鳥肌モノの「神の舌」です！！✨'
                  : `あなたの予想「${myGuess || '未回答'}」…くぅ〜惜しい！！`}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl p-4 bg-amber-900/60 border-2 border-amber-400/60 text-amber-100 space-y-2">
              <div className="text-lg sm:text-2xl font-black text-yellow-300">
                🎉 見事当てた人：{correctCountPlayers.length} 名！！
              </div>
              {correctCountPlayers.length > 0 ? (
                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  {correctCountPlayers.map((p) => (
                    <span
                      key={p.id}
                      className="px-3 py-1 rounded-full bg-emerald-500 text-white font-black text-xs shadow"
                    >
                      ⭕ {p.nickname}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-sm font-extrabold text-rose-300">
                  まさかの正解者ゼロ！！大波乱の展開です！！😱
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-8 py-3 rounded-2xl bg-yellow-400 hover:bg-yellow-300 text-amber-950 font-black text-sm shadow-lg transition"
          >
            画面をタップして閉じる
          </button>
        </div>
      )}
    </div>
  );
};

// ==========================================
// 順位計算と一言コメント生成ロジック（4杯ルール対応）
// ==========================================
const calculateRankingsAndResults = (
  participants,
  correctBeersByCup,
  allCandidateBeers
) => {
  const pouredSet = new Set(Object.values(correctBeersByCup || {}));
  const dummyBeers = (allCandidateBeers || []).filter(
    (beer) => !pouredSet.has(beer)
  );
  const dummyBeerLabel = dummyBeers.length > 0 ? dummyBeers.join('・') : null;
  const dummySet = new Set(dummyBeers);

  const scoredList = participants
    .filter((p) => p.submitted)
    .map((p) => {
      let correctCount = 0;
      const pickedDummyCups = [];
      const pickedDummyNames = [];

      CUP_LABELS.forEach((cup) => {
        const ans = p.answers?.[cup];
        const truth = correctBeersByCup?.[cup];
        if (ans && truth && ans === truth) {
          correctCount += 1;
        }
        if (ans && dummySet.has(ans)) {
          pickedDummyCups.push(cup);
          if (!pickedDummyNames.includes(ans)) {
            pickedDummyNames.push(ans);
          }
        }
      });

      return {
        ...p,
        correctCount,
        pickedDummy: pickedDummyCups.length > 0,
        pickedDummyCups,
        dummyBeerName:
          pickedDummyNames.length > 0
            ? pickedDummyNames.join('・')
            : dummyBeerLabel,
      };
    });

  scoredList.sort((a, b) => b.correctCount - a.correctCount);

  let currentRank = 1;
  scoredList.forEach((item, index) => {
    if (index > 0 && item.correctCount < scoredList[index - 1].correctCount) {
      currentRank = index + 1;
    }
    item.rank = currentRank;
  });

  return {
    rankedParticipants: scoredList,
    dummyBeer: dummyBeerLabel,
    dummyBeers,
  };
};

const getPersonalizedComment = (playerResult) => {
  if (!playerResult) return null;

  if (playerResult.pickedDummy && playerResult.dummyBeerName) {
    return {
      isMagicTongue: true,
      badge: '✨ 幻のテイスター賞 ✨',
      mainComment: `飲んでもいないビールの味を感じるなんて魔法の舌ですね！（選んだ幻のビール：${playerResult.dummyBeerName}）`,
      subComment: `カップ${playerResult.pickedDummyCups.join(
        '・'
      )}には実は注がれていなかったビールでした！想像力とビール愛が豊かすぎます🍺`,
    };
  }

  const score = playerResult.correctCount;
  if (score >= 3) {
    return {
      isMagicTongue: false,
      badge: '🥈 惜しい！準マイスター級',
      mainComment: 'あと一歩！ビールの泡のように儚い1問差でした！',
      subComment:
        '幻のダミービールも見事に回避！ほぼプロ級の利きビール力です！',
    };
  }
  if (score === 2) {
    return {
      isMagicTongue: false,
      badge: '🍺 名ソムリエの風格',
      mainComment:
        '半分ピタリ！ほろ酔い加減がちょうどいい名回答っぷりです！',
      subComment:
        '注がれていないダミービールにも惑わされない堅実な舌をお持ちです！',
    };
  }
  if (score === 1) {
    return {
      isMagicTongue: false,
      badge: '🌟 新発見チャレンジャー',
      mainComment:
        '貴重な1問正解！今日から新しい推しビールが見つかりそうですね！',
      subComment:
        'ブラインドで飲むと普段のビールも新鮮な味わいに感じられますよね！',
    };
  }
  return {
    isMagicTongue: false,
    badge: '🎉 幸せなビール党賞',
    mainComment:
      'どのビールも「とにかく美味しい！」と感じられる最高に幸せな舌の持ち主です！',
    subComment:
      '全種類違う銘柄に感じるほど繊細…かも？今夜は楽しく乾杯しましょう！',
  };
};

// ==========================================
// 実写CM＆優勝ビールかけ級・高精細シネマティック流体キャンバス
// （琥珀色の透過光・きめ細かい生ビール泡・王冠発射・ビールかけ噴射・レンズ水滴）
// ==========================================
const createPhotorealBeerSprites = () => {
  if (typeof document === 'undefined') return null;

  // 1. 屈折ハイライト付きのリアルな炭酸気泡スプライト
  const bubbleCanvas = document.createElement('canvas');
  bubbleCanvas.width = 64;
  bubbleCanvas.height = 64;
  const bCtx = bubbleCanvas.getContext('2d');
  if (bCtx) {
    const rimGrad = bCtx.createRadialGradient(32, 32, 6, 32, 32, 28);
    rimGrad.addColorStop(0, 'rgba(255, 250, 220, 0.03)');
    rimGrad.addColorStop(0.68, 'rgba(253, 224, 71, 0.14)');
    rimGrad.addColorStop(0.88, 'rgba(255, 251, 235, 0.68)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    bCtx.fillStyle = rimGrad;
    bCtx.beginPath();
    bCtx.arc(32, 32, 28, 0, Math.PI * 2);
    bCtx.fill();

    // 左上のスタジオ照明スペキュラ反射
    const specGrad = bCtx.createRadialGradient(22, 20, 1, 22, 20, 9);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    bCtx.fillStyle = specGrad;
    bCtx.beginPath();
    bCtx.arc(22, 20, 9, 0, Math.PI * 2);
    bCtx.fill();

    // 右下の琥珀色コースティクス反射
    const caustGrad = bCtx.createRadialGradient(41, 43, 1, 41, 43, 8);
    caustGrad.addColorStop(0, 'rgba(254, 240, 138, 0.78)');
    caustGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    bCtx.fillStyle = caustGrad;
    bCtx.beginPath();
    bCtx.arc(41, 43, 8, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 2. きめ細かいクリーミーな生ビール泡クラスタースプライト
  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = 96;
  foamCanvas.height = 96;
  const fCtx = foamCanvas.getContext('2d');
  if (fCtx) {
    const fGrad = fCtx.createRadialGradient(44, 42, 4, 48, 48, 44);
    fGrad.addColorStop(0, 'rgba(255, 255, 252, 0.96)');
    fGrad.addColorStop(0.45, 'rgba(255, 251, 235, 0.82)');
    fGrad.addColorStop(0.75, 'rgba(254, 243, 199, 0.36)');
    fGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
    fCtx.fillStyle = fGrad;
    fCtx.beginPath();
    fCtx.arc(48, 48, 44, 0, Math.PI * 2);
    fCtx.fill();

    // 泡の微細な気泡ディテール
    const microPositions = [
      [34, 34, 6],
      [56, 36, 5],
      [44, 54, 7],
      [60, 52, 4],
      [32, 49, 4.5],
    ];
    microPositions.forEach(([mx, my, mr]) => {
      const mg = fCtx.createRadialGradient(mx - 1.5, my - 1.5, 0.5, mx, my, mr);
      mg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      mg.addColorStop(0.7, 'rgba(254, 249, 195, 0.35)');
      mg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      fCtx.fillStyle = mg;
      fCtx.beginPath();
      fCtx.arc(mx, my, mr, 0, Math.PI * 2);
      fCtx.fill();
    });
  }

  // 3. 黄金色に輝くリアルなビール飛沫（液滴）スプライト
  const dropCanvas = document.createElement('canvas');
  dropCanvas.width = 64;
  dropCanvas.height = 64;
  const dCtx = dropCanvas.getContext('2d');
  if (dCtx) {
    const dGrad = dCtx.createRadialGradient(35, 36, 2, 32, 32, 24);
    dGrad.addColorStop(0, 'rgba(254, 249, 195, 0.98)');
    dGrad.addColorStop(0.42, 'rgba(251, 191, 36, 0.92)');
    dGrad.addColorStop(0.78, 'rgba(180, 83, 9, 0.78)');
    dGrad.addColorStop(1, 'rgba(120, 53, 15, 0)');
    dCtx.fillStyle = dGrad;
    dCtx.beginPath();
    dCtx.arc(32, 32, 24, 0, Math.PI * 2);
    dCtx.fill();

    const dSpec = dCtx.createRadialGradient(23, 22, 0.5, 23, 22, 6.5);
    dSpec.addColorStop(0, 'rgba(255, 255, 255, 1)');
    dSpec.addColorStop(1, 'rgba(255, 255, 255, 0)');
    dCtx.fillStyle = dSpec;
    dCtx.beginPath();
    dCtx.arc(23, 22, 6.5, 0, Math.PI * 2);
    dCtx.fill();
  }

  // 4. 大口径シネマレンズの玉ボケ（Bokeh）スプライト
  const bokehCanvas = document.createElement('canvas');
  bokehCanvas.width = 96;
  bokehCanvas.height = 96;
  const kCtx = bokehCanvas.getContext('2d');
  if (kCtx) {
    const kGrad = kCtx.createRadialGradient(48, 48, 10, 48, 48, 44);
    kGrad.addColorStop(0, 'rgba(253, 224, 71, 0.14)');
    kGrad.addColorStop(0.72, 'rgba(251, 191, 36, 0.22)');
    kGrad.addColorStop(0.9, 'rgba(254, 243, 199, 0.38)');
    kGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
    kCtx.fillStyle = kGrad;
    kCtx.beginPath();
    kCtx.arc(48, 48, 44, 0, Math.PI * 2);
    kCtx.fill();
  }

  return {
    bubble: bubbleCanvas,
    foam: foamCanvas,
    drop: dropCanvas,
    bokeh: bokehCanvas,
  };
};

// 3D陰影・ガラスハイライト・金箔ネック付きのリアルなビール瓶描画
const drawRealisticBeerBottle = (
  ctx,
  x,
  y,
  angleRad,
  scale,
  shakeOffset,
  hasCap,
  foamPressure
) => {
  ctx.save();
  ctx.translate(x + shakeOffset.x, y + shakeOffset.y);
  ctx.rotate(angleRad);
  ctx.scale(scale, scale);

  // 瓶のシルエットパス（原点 (0, 0) が瓶の口先端、下方向 +Y が瓶底）
  const traceBottlePath = () => {
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, 0);
    ctx.lineTo(14, 10);
    ctx.bezierCurveTo(15, 45, 19, 82, 34, 118);
    ctx.bezierCurveTo(44, 140, 45, 158, 45, 245);
    ctx.lineTo(-45, 245);
    ctx.bezierCurveTo(-45, 158, -44, 140, -34, 118);
    ctx.bezierCurveTo(-19, 82, -15, 45, -14, 10);
    ctx.closePath();
  };

  // 琥珀色ガラスの重厚な透過グラデーション
  traceBottlePath();
  const glassGrad = ctx.createLinearGradient(-45, 0, 45, 0);
  glassGrad.addColorStop(0, '#0f0401');
  glassGrad.addColorStop(0.18, '#451a03');
  glassGrad.addColorStop(0.45, '#b45309');
  glassGrad.addColorStop(0.58, '#d97706');
  glassGrad.addColorStop(0.82, '#3b1302');
  glassGrad.addColorStop(1, '#0c0301');
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // 内部で発光する黄金のビール＆上昇する泡の輝き
  ctx.save();
  traceBottlePath();
  ctx.clip();

  const innerGlow = ctx.createRadialGradient(0, 115, 6, 0, 135, 68);
  innerGlow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
  innerGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.42)');
  innerGlow.addColorStop(1, 'rgba(69, 26, 3, 0)');
  ctx.fillStyle = innerGlow;
  ctx.fillRect(-50, 0, 100, 250);

  // プレミアム金箔ホイルネック（高級ビール瓶仕様）
  const foilGrad = ctx.createLinearGradient(-22, 0, 22, 0);
  foilGrad.addColorStop(0, '#78350f');
  foilGrad.addColorStop(0.28, '#fde047');
  foilGrad.addColorStop(0.52, '#fffbeb');
  foilGrad.addColorStop(0.76, '#d97706');
  foilGrad.addColorStop(1, '#451a03');
  ctx.fillStyle = foilGrad;
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(18, 6);
  ctx.lineTo(24, 72);
  ctx.quadraticCurveTo(0, 80, -24, 72);
  ctx.closePath();
  ctx.fill();

  // 胴体のゴールドエンボス・ラベル
  ctx.fillStyle = 'rgba(255, 251, 235, 0.92)';
  ctx.beginPath();
  ctx.ellipse(0, 175, 34, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#78350f';
  ctx.font = '900 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PREMIUM', 0, 172);
  ctx.font = '900 14px sans-serif';
  ctx.fillText('DRAFT', 0, 188);

  // スタジオソフトボックスの鋭い縦ハイライト反射（ガラスの艶感）
  const leftSpec = ctx.createLinearGradient(-34, 0, -18, 0);
  leftSpec.addColorStop(0, 'rgba(255,255,255,0)');
  leftSpec.addColorStop(0.5, 'rgba(255,255,255,0.48)');
  leftSpec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = leftSpec;
  ctx.beginPath();
  ctx.moveTo(-11, 8);
  ctx.bezierCurveTo(-13, 52, -26, 110, -32, 235);
  ctx.lineTo(-22, 235);
  ctx.bezierCurveTo(-18, 110, -8, 52, -7, 8);
  ctx.closePath();
  ctx.fill();

  // 右端のリムライト
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(12, 10);
  ctx.bezierCurveTo(16, 65, 39, 122, 41, 235);
  ctx.stroke();

  ctx.restore();

  // 瓶口のリップ（ガラスの厚み）
  const lipGrad = ctx.createLinearGradient(-15, 0, 15, 0);
  lipGrad.addColorStop(0, '#451a03');
  lipGrad.addColorStop(0.4, '#fef08a');
  lipGrad.addColorStop(1, '#451a03');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(0, 3, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 噴射直前の内圧で溢れ出すクリーミーな泡
  if (foamPressure > 0.05) {
    const pGrad = ctx.createRadialGradient(0, -2, 2, 0, -2, 18 + foamPressure * 14);
    pGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    pGrad.addColorStop(0.6, 'rgba(254, 243, 199, 0.72)');
    pGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, -2, 18 + foamPressure * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // ギザギザ付きの黄金の王冠（発射前のみ瓶口に装着）
  if (hasCap) {
    const capGrad = ctx.createLinearGradient(-16, -6, 16, 2);
    capGrad.addColorStop(0, '#92400e');
    capGrad.addColorStop(0.35, '#fef08a');
    capGrad.addColorStop(0.6, '#ffffff');
    capGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.moveTo(-15, -5);
    ctx.lineTo(15, -5);
    ctx.lineTo(17, 3);
    for (let cx = 15; cx >= -15; cx -= 5) {
      ctx.lineTo(cx - 2.5, 5.5);
      ctx.lineTo(cx - 5, 3);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
};

const RealisticBeerCinemaCanvas = ({ stage, isMagicMode, burstSeed }) => {
  const canvasRef = useRef(null);
  const stageRef = useRef(stage);
  const magicRef = useRef(isMagicMode);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    magicRef.current = isMagicMode;
  }, [isMagicMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = createPhotorealBeerSprites();
    let animId = null;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // 初期パーティクル群の生成
    const bokehOrbs = Array.from({ length: 24 }).map((_, i) => ({
      x: Math.random() * (width || 1200),
      y: Math.random() * (height || 800),
      r: 28 + (i % 6) * 18,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -0.2 - Math.random() * 0.45,
      alpha: 0.16 + (i % 5) * 0.08,
      phase: Math.random() * Math.PI * 2,
    }));

    const liquidBubbles = Array.from({ length: 165 }).map(() => ({
      xRatio: Math.random(),
      yOffset: Math.random(),
      r: 2.2 + Math.pow(Math.random(), 2.2) * 9.5,
      speed: 0.35 + Math.random() * 0.95,
      wobbleAmp: 4 + Math.random() * 14,
      wobbleFreq: 1.5 + Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const foamCrestPuffs = Array.from({ length: 38 }).map((_, i) => ({
      xRatio: i / 37,
      rFactor: 0.75 + (i % 4) * 0.22,
      yJitter: ((i * 17) % 18) - 9,
      phase: i * 0.6,
    }));

    let sprayParticles = [];
    let flyingCaps = [];
    let lensDroplets = [];
    let fillLevel = 0.18;
    let climaxTriggered = false;
    let climaxStartTime = 0;
    let lastSeed = burstSeed;
    let prevTime = performance.now();

    const triggerBeerShowerExplosion = (nowMs) => {
      climaxTriggered = true;
      climaxStartTime = nowMs;

      const isPortrait = width < height;
      const leftBottle = {
        x: width * (isPortrait ? 0.12 : 0.15),
        y: height * (isPortrait ? 0.86 : 0.9),
        angle: isPortrait ? 0.32 : 0.52,
      };
      const rightBottle = {
        x: width * (isPortrait ? 0.88 : 0.85),
        y: height * (isPortrait ? 0.86 : 0.9),
        angle: isPortrait ? -0.32 : -0.52,
      };

      // 左右の王冠がリアルな物理軌道で弾け飛ぶ
      flyingCaps = [
        {
          x: leftBottle.x + Math.sin(leftBottle.angle) * 20,
          y: leftBottle.y - Math.cos(leftBottle.angle) * 20,
          vx: 5.5 + Math.random() * 3,
          vy: -17 - Math.random() * 4,
          rot: leftBottle.angle,
          vRot: 0.28,
          spin3D: 0,
        },
        {
          x: rightBottle.x + Math.sin(rightBottle.angle) * 20,
          y: rightBottle.y - Math.cos(rightBottle.angle) * 20,
          vx: -5.5 - Math.random() * 3,
          vy: -17 - Math.random() * 4,
          rot: rightBottle.angle,
          vRot: -0.31,
          spin3D: 1.2,
        },
      ];

      // カメラのレンズに直接飛び散って垂れるリアルなビール水滴＆白い泡粒
      lensDroplets = Array.from({ length: 24 }).map((_, idx) => {
        const isFoamFleck = idx % 3 === 0;
        const edgeBias = idx % 2 === 0 ? Math.random() * 0.32 : 0.68 + Math.random() * 0.32;
        return {
          x: width * (idx < 6 ? Math.random() : edgeBias),
          y: height * (0.06 + Math.random() * 0.82),
          r: isFoamFleck ? 10 + Math.random() * 22 : 7 + Math.random() * 19,
          vy: 0.08 + Math.random() * 0.32,
          appearDelay: 120 + Math.random() * 950,
          alpha: 0,
          targetAlpha: isFoamFleck ? 0.78 : 0.85,
          isFoam: isFoamFleck,
        };
      });
    };

    const emitBeerShowerJets = (nowMs, dtFactor) => {
      const elapsed = nowMs - climaxStartTime;
      // 最初の3.8秒は豪快なビールかけ噴射、その後も余韻の泡が噴き出す
      const intensity =
        elapsed < 2600
          ? 1.0
          : elapsed < 4600
          ? 1.0 - (elapsed - 2600) / 2200
          : 0.16;

      if (Math.random() > intensity * 1.15) return;

      const isPortrait = width < height;
      const nozzles = [
        {
          x: width * (isPortrait ? 0.12 : 0.15),
          y: height * (isPortrait ? 0.84 : 0.88),
          dirAngle: -Math.PI / 2 + (isPortrait ? 0.32 : 0.52),
        },
        {
          x: width * (isPortrait ? 0.88 : 0.85),
          y: height * (isPortrait ? 0.84 : 0.88),
          dirAngle: -Math.PI / 2 - (isPortrait ? 0.32 : 0.52),
        },
      ];

      const reachSpeedBase = Math.max(height * 0.024, width * 0.014);

      nozzles.forEach((noz) => {
        const count = elapsed < 2400 ? 4 : 2;
        for (let i = 0; i < count; i++) {
          if (sprayParticles.length > 340) break;
          const spread = (Math.random() - 0.5) * 0.24;
          const ang = noz.dirAngle + spread;
          const spd =
            reachSpeedBase * (0.68 + Math.random() * 0.62) * (0.75 + intensity * 0.3);
          const kindRoll = Math.random();
          const kind =
            kindRoll < 0.46 ? 'foam' : kindRoll < 0.86 ? 'drop' : 'bubble';

          sprayParticles.push({
            kind,
            x: noz.x + (Math.random() - 0.5) * 10,
            y: noz.y + (Math.random() - 0.5) * 10,
            vx: Math.cos(ang) * spd * dtFactor,
            vy: Math.sin(ang) * spd * dtFactor,
            size:
              kind === 'foam'
                ? 22 + Math.random() * 34
                : kind === 'drop'
                ? 10 + Math.random() * 18
                : 8 + Math.random() * 14,
            grow: kind === 'foam' ? 0.45 + Math.random() * 0.5 : 0,
            alpha: kind === 'foam' ? 0.88 : 0.95,
            decay:
              kind === 'foam'
                ? 0.01 + Math.random() * 0.008
                : 0.009 + Math.random() * 0.008,
            gravity: kind === 'foam' ? 0.16 : 0.34,
            drag: kind === 'foam' ? 0.978 : 0.991,
          });
        }
      });
    };

    const renderFrame = (nowMs) => {
      animId = requestAnimationFrame(renderFrame);
      if (!width || !height) return;

      const dt = Math.min((nowMs - prevTime) / 16.667, 2.2);
      prevTime = nowMs;
      const tSec = nowMs * 0.001;
      const curStage = stageRef.current;
      const isMagic = magicRef.current;

      if (
        (curStage === 'climax' && !climaxTriggered) ||
        burstSeed !== lastSeed
      ) {
        lastSeed = burstSeed;
        if (curStage === 'climax') {
          triggerBeerShowerExplosion(nowMs);
        }
      }
      if (curStage !== 'climax') {
        climaxTriggered = false;
      }

      // ステージに応じたグラス内の黄金ビール液面の高さアニメーション
      const targetFill =
        curStage === 'intro'
          ? 0.24
          : curStage === 'drumroll'
          ? 0.72
          : 0.44;
      fillLevel += (targetFill - fillLevel) * 0.038 * dt;

      // 1. スタジオバックライト背景（高級ビールCM特有の琥珀色スポット照明）
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      if (isMagic && curStage === 'climax') {
        bgGrad.addColorStop(0, '#581c87');
        bgGrad.addColorStop(0.38, '#3b0764');
        bgGrad.addColorStop(0.75, '#1c0a00');
        bgGrad.addColorStop(1, '#050201');
      } else {
        bgGrad.addColorStop(0, '#92400e');
        bgGrad.addColorStop(0.32, '#5c2408');
        bgGrad.addColorStop(0.68, '#1f0b02');
        bgGrad.addColorStop(1, '#060200');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. ボリューメトリック・ゴッドレイ（斜めから差し込む黄金のスポットライト光条）
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let r = 0; r < 3; r++) {
        const rayX =
          width * (0.25 + r * 0.25) + Math.sin(tSec * 0.45 + r * 1.7) * 60;
        const rayGrad = ctx.createLinearGradient(rayX - 110, 0, rayX + 140, height);
        rayGrad.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
        rayGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.06)');
        rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rayX - 80, 0);
        ctx.lineTo(rayX + 80, 0);
        ctx.lineTo(rayX + 260, height);
        ctx.lineTo(rayX - 220, height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. 大口径シネマレンズの背景玉ボケ
      if (sprites?.bokeh) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        bokehOrbs.forEach((b) => {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < -b.r * 2) b.y = height + b.r;
          if (b.x < -b.r * 2) b.x = width + b.r;
          if (b.x > width + b.r * 2) b.x = -b.r;
          const pulse = 0.75 + 0.25 * Math.sin(tSec * 1.6 + b.phase);
          ctx.globalAlpha = b.alpha * pulse;
          ctx.drawImage(
            sprites.bokeh,
            b.x - b.r,
            b.y - b.r,
            b.r * 2,
            b.r * 2
          );
        });
        ctx.restore();
      }

      // 4. ドラムロール時：上から豪快に注ぎ込まれる黄金の生ビール水流ストリーム
      const liquidSurfaceY = height * (1 - fillLevel);
      if (curStage === 'drumroll') {
        ctx.save();
        const streamX = width * 0.5 + Math.sin(tSec * 7) * 6;
        const streamW = Math.min(width * 0.09, 54);
        const pourGrad = ctx.createLinearGradient(
          streamX - streamW,
          0,
          streamX + streamW,
          0
        );
        pourGrad.addColorStop(0, 'rgba(180, 83, 9, 0.2)');
        pourGrad.addColorStop(0.25, 'rgba(245, 158, 11, 0.92)');
        pourGrad.addColorStop(0.5, 'rgba(254, 249, 195, 0.98)');
        pourGrad.addColorStop(0.75, 'rgba(245, 158, 11, 0.92)');
        pourGrad.addColorStop(1, 'rgba(180, 83, 9, 0.2)');
        ctx.fillStyle = pourGrad;
        ctx.beginPath();
        ctx.moveTo(streamX - streamW * 0.85, 0);
        ctx.lineTo(streamX + streamW * 0.85, 0);
        ctx.lineTo(streamX + streamW * 0.52, liquidSurfaceY + 25);
        ctx.lineTo(streamX - streamW * 0.52, liquidSurfaceY + 25);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 5. 画面を満たす琥珀色〜黄金色のリアル生ビール液体（サブサーフェス・スキャタリング透過光）
      const waveAmp = curStage === 'drumroll' ? 14 : curStage === 'climax' ? 11 : 5;
      const getWaveY = (xPos) =>
        liquidSurfaceY +
        Math.sin(xPos * 0.012 + tSec * 3.4) * waveAmp +
        Math.cos(xPos * 0.025 - tSec * 2.3) * (waveAmp * 0.45);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, getWaveY(0));
      for (let x = 0; x <= width; x += 24) {
        ctx.lineTo(x, getWaveY(x));
      }
      ctx.lineTo(width, getWaveY(width));
      ctx.lineTo(width, height);
      ctx.closePath();

      // 中央が黄金に透き通り、両端が深い琥珀色になるリアルなグラスビール光学表現
      const beerHorizGrad = ctx.createLinearGradient(0, liquidSurfaceY, width, height);
      beerHorizGrad.addColorStop(0, 'rgba(120, 42, 6, 0.92)');
      beerHorizGrad.addColorStop(0.22, 'rgba(217, 119, 6, 0.88)');
      beerHorizGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.86)');
      beerHorizGrad.addColorStop(0.78, 'rgba(217, 119, 6, 0.88)');
      beerHorizGrad.addColorStop(1, 'rgba(120, 42, 6, 0.92)');
      ctx.fillStyle = beerHorizGrad;
      ctx.fill();

      ctx.clip();

      // 液体内部の中央スポット透過光（黄金の輝き）
      const coreRadiance = ctx.createRadialGradient(
        width * 0.5,
        liquidSurfaceY + (height - liquidSurfaceY) * 0.38,
        15,
        width * 0.5,
        liquidSurfaceY + (height - liquidSurfaceY) * 0.5,
        Math.max(width, height) * 0.58
      );
      coreRadiance.addColorStop(0, 'rgba(254, 249, 195, 0.62)');
      coreRadiance.addColorStop(0.45, 'rgba(251, 191, 36, 0.25)');
      coreRadiance.addColorStop(1, 'rgba(69, 26, 3, 0.55)');
      ctx.fillStyle = coreRadiance;
      ctx.fillRect(0, liquidSurfaceY - 30, width, height - liquidSurfaceY + 40);

      // 液体内を立ち昇る無数のリアルな炭酸気泡
      if (sprites?.bubble) {
        const liquidDepth = Math.max(height - liquidSurfaceY, 80);
        const speedBoost =
          curStage === 'drumroll' ? 2.4 : curStage === 'climax' ? 1.8 : 1.0;

        liquidBubbles.forEach((bb) => {
          bb.yOffset -= (bb.speed * speedBoost * dt * 1.8) / liquidDepth;
          if (bb.yOffset < 0) {
            bb.yOffset = 1;
            bb.xRatio = Math.random();
          }
          const bx =
            bb.xRatio * width +
            Math.sin(tSec * bb.wobbleFreq + bb.phase) * bb.wobbleAmp;
          const by = liquidSurfaceY + bb.yOffset * liquidDepth;
          const size = bb.r * (1.25 - bb.yOffset * 0.35);
          ctx.globalAlpha = Math.min(1, (1 - bb.yOffset * 0.3) * 0.88);
          ctx.drawImage(
            sprites.bubble,
            bx - size,
            by - size,
            size * 2,
            size * 2
          );
        });
      }
      ctx.restore();

      // 6. 液面の上に乗る「とろっとろに濃密でクリーミーな生ビールの白い泡（エンジェルリング層）」
      const foamThickness =
        curStage === 'drumroll' ? 76 : curStage === 'climax' ? 56 : 34;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, getWaveY(0) + 14);
      for (let x = 0; x <= width; x += 24) {
        ctx.lineTo(x, getWaveY(x) + 14);
      }
      ctx.lineTo(width, getWaveY(width) - foamThickness);
      for (let x = width; x >= 0; x -= 24) {
        const topWave =
          getWaveY(x) -
          foamThickness +
          Math.sin(x * 0.02 + tSec * 2.2) * 6;
        ctx.lineTo(x, topWave);
      }
      ctx.closePath();

      const headGrad = ctx.createLinearGradient(
        0,
        liquidSurfaceY - foamThickness - 12,
        0,
        liquidSurfaceY + 18
      );
      headGrad.addColorStop(0, '#ffffff');
      headGrad.addColorStop(0.55, '#fffbeb');
      headGrad.addColorStop(0.88, '#fef3c7');
      headGrad.addColorStop(1, 'rgba(251, 191, 36, 0.2)');
      ctx.fillStyle = headGrad;
      ctx.fill();

      if (sprites?.foam) {
        foamCrestPuffs.forEach((fp) => {
          const fx = fp.xRatio * width;
          const fy =
            getWaveY(fx) -
            foamThickness * 0.65 +
            fp.yJitter +
            Math.sin(tSec * 2.5 + fp.phase) * 4;
          const fr = (foamThickness * 0.78 + 16) * fp.rFactor;
          ctx.globalAlpha = 0.92;
          ctx.drawImage(sprites.foam, fx - fr, fy - fr, fr * 2, fr * 2);
        });
      }
      ctx.restore();

      // 7. クライマックス「ビールかけ」ジェット噴射の物理更新＆描画
      if (curStage === 'climax') {
        emitBeerShowerJets(nowMs, dt);
      }

      if (sprayParticles.length > 0 && sprites) {
        ctx.save();
        for (let i = sprayParticles.length - 1; i >= 0; i--) {
          const p = sprayParticles[i];
          p.vx *= p.drag;
          p.vy = p.vy * p.drag + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.size += p.grow * dt;
          p.alpha -= p.decay * dt;

          if (p.alpha <= 0.01 || p.y > height + 120) {
            sprayParticles.splice(i, 1);
            continue;
          }

          ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
          const sp =
            p.kind === 'foam'
              ? sprites.foam
              : p.kind === 'drop'
              ? sprites.drop
              : sprites.bubble;

          if (p.kind === 'drop') {
            // 飛沫の速度方向にわずかにストレッチさせて高速シャッター実写感を再現
            const moveAng = Math.atan2(p.vy, p.vx);
            const speedMag = Math.min(Math.hypot(p.vx, p.vy) * 0.045, 0.75);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(moveAng);
            ctx.scale(1 + speedMag, 1 - speedMag * 0.25);
            ctx.drawImage(sp, -p.size, -p.size, p.size * 2, p.size * 2);
            ctx.restore();
          } else {
            ctx.drawImage(
              sp,
              p.x - p.size,
              p.y - p.size,
              p.size * 2,
              p.size * 2
            );
          }
        }
        ctx.restore();
      }

      // 8. 左右から構えられたリアルなプレミアムビール瓶（シャンパンではなくビール瓶！）
      if (curStage === 'drumroll' || curStage === 'climax') {
        const isPortrait = width < height;
        const bottleScale = Math.min(Math.max(width, height) / 920, 1.18);
        const shakeAmt =
          curStage === 'drumroll'
            ? 5.5
            : nowMs - climaxStartTime < 700
            ? 3.2
            : 0.6;
        const shakeL = {
          x: Math.sin(nowMs * 0.09) * shakeAmt,
          y: Math.cos(nowMs * 0.11) * shakeAmt,
        };
        const shakeR = {
          x: Math.cos(nowMs * 0.095) * shakeAmt,
          y: Math.sin(nowMs * 0.105) * shakeAmt,
        };
        const foamPress =
          curStage === 'drumroll'
            ? 0.45 + 0.35 * Math.sin(tSec * 10)
            : 1.0;

        drawRealisticBeerBottle(
          ctx,
          width * (isPortrait ? 0.12 : 0.15),
          height * (isPortrait ? 0.85 : 0.89),
          isPortrait ? 0.32 : 0.52,
          bottleScale,
          shakeL,
          curStage !== 'climax',
          foamPress
        );

        drawRealisticBeerBottle(
          ctx,
          width * (isPortrait ? 0.88 : 0.85),
          height * (isPortrait ? 0.85 : 0.89),
          isPortrait ? -0.32 : -0.52,
          bottleScale,
          shakeR,
          curStage !== 'climax',
          foamPress
        );
      }

      // 9. 弾け飛んで回転する金属製の王冠（Crown Caps）
      if (flyingCaps.length > 0) {
        flyingCaps.forEach((cap) => {
          cap.x += cap.vx * dt;
          cap.y += cap.vy * dt;
          cap.vy += 0.44 * dt;
          cap.rot += cap.vRot * dt;
          cap.spin3D += 0.22 * dt;

          if (cap.y < height + 80) {
            ctx.save();
            ctx.translate(cap.x, cap.y);
            ctx.rotate(cap.rot);
            ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(cap.spin3D))));

            const cg = ctx.createRadialGradient(-5, -5, 2, 0, 0, 18);
            cg.addColorStop(0, '#ffffff');
            cg.addColorStop(0.45, '#fde047');
            cg.addColorStop(1, '#92400e');
            ctx.fillStyle = cg;
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * Math.PI * 2;
              const rad = i % 2 === 0 ? 17 : 14.5;
              if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
              else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        });
      }

      // 10. アナモルフィック・シネマレンズフレア（爆発瞬間の黄金水平フレア）
      if (curStage === 'climax') {
        const elapsed = nowMs - climaxStartTime;
        if (elapsed < 1800) {
          const flareAlpha = Math.max(0, 1 - elapsed / 1800) * 0.72;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const flareGrad = ctx.createLinearGradient(0, height * 0.36, width, height * 0.36);
          flareGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
          flareGrad.addColorStop(0.5, `rgba(255, 251, 235, ${flareAlpha})`);
          flareGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = flareGrad;
          ctx.fillRect(0, height * 0.36 - 18, width, 36);
          ctx.restore();
        }
      }

      // 11. カメラレンズ表面に付着してゆっくり垂れるビール水滴＆白い泡（実写カメラ効果）
      if (curStage === 'climax' && lensDroplets.length > 0) {
        const elapsed = nowMs - climaxStartTime;
        ctx.save();
        lensDroplets.forEach((ld) => {
          if (elapsed < ld.appearDelay) return;
          ld.alpha += (ld.targetAlpha - ld.alpha) * 0.12 * dt;
          ld.y += ld.vy * dt;

          ctx.save();
          ctx.globalAlpha = ld.alpha;
          if (ld.isFoam && sprites?.foam) {
            ctx.drawImage(
              sprites.foam,
              ld.x - ld.r,
              ld.y - ld.r,
              ld.r * 2,
              ld.r * 1.65
            );
          } else {
            // レンズ上の水滴：上部の屈折暗部＋黄金の透過＋下部のコースティクス集光＋白ハイライト
            const dropG = ctx.createRadialGradient(
              ld.x,
              ld.y + ld.r * 0.32,
              ld.r * 0.08,
              ld.x,
              ld.y,
              ld.r
            );
            dropG.addColorStop(0, 'rgba(255, 253, 230, 0.92)');
            dropG.addColorStop(0.48, 'rgba(251, 191, 36, 0.45)');
            dropG.addColorStop(0.85, 'rgba(120, 53, 15, 0.36)');
            dropG.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = dropG;
            ctx.beginPath();
            ctx.ellipse(ld.x, ld.y, ld.r, ld.r * 1.18, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath();
            ctx.ellipse(
              ld.x - ld.r * 0.28,
              ld.y - ld.r * 0.34,
              ld.r * 0.22,
              ld.r * 0.15,
              -0.5,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          ctx.restore();
        });
        ctx.restore();
      }
    };

    animId = requestAnimationFrame(renderFrame);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [burstSeed]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
};

const GrandFinaleOverlay = ({
  stage,
  isHostView,
  myResult,
  topWinners,
  dummyBeer,
  onComplete,
  onReplayShower,
}) => {
  const [showClimaxCard, setShowClimaxCard] = useState(false);
  const [peekVideoOnly, setPeekVideoOnly] = useState(false);
  const [burstSeed, setBurstSeed] = useState(0);

  useEffect(() => {
    if (stage === 'climax') {
      setShowClimaxCard(false);
      setPeekVideoOnly(false);
      // 最初の620msは王冠が弾け飛ぶフルスクリーン「ビールかけ」実写風映像を邪魔せず見せ、直後に順位カードを登場させる
      const timer = setTimeout(() => {
        setShowClimaxCard(true);
      }, 620);
      return () => clearTimeout(timer);
    }
    setShowClimaxCard(false);
    setPeekVideoOnly(false);
  }, [stage]);

  if (!stage || stage === 'idle' || stage === 'done') return null;

  const isFirst = !isHostView && myResult?.rank === 1;
  const isMagic = !isHostView && !isFirst && myResult?.pickedDummy;
  const commentObj =
    !isHostView && myResult && !isFirst
      ? getPersonalizedComment(myResult)
      : null;

  const handleReburstBeer = () => {
    setBurstSeed((s) => s + 1);
    if (onReplayShower) onReplayShower();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950 overflow-hidden select-none">
      {/* フルスクリーン60fps リアル生ビール注ぎ＆優勝ビールかけ映像エンジン */}
      <RealisticBeerCinemaCanvas
        stage={stage}
        isMagicMode={isMagic}
        burstSeed={burstSeed}
      />

      {/* 映画・テレビ特番のような上下シネマスコープ・レターボックス陰影 */}
      <div className="fixed top-0 inset-x-0 h-10 sm:h-14 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none z-10" />
      <div className="fixed bottom-0 inset-x-0 h-12 sm:h-16 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none z-10" />

      {stage === 'climax' && (
        <div
          className="fixed inset-0 pointer-events-none bg-amber-100 z-20"
          style={{ animation: 'flashBang 0.85s ease-out forwards' }}
        />
      )}

      {/* クライマックス時：ビールかけ再噴射＆映像鑑賞トグルコントロール */}
      {stage === 'climax' && (
        <div className="fixed top-3.5 right-3.5 z-50 flex items-center gap-2">
          <button
            type="button"
            onClick={handleReburstBeer}
            className="px-3 py-1.5 rounded-full bg-amber-950/80 hover:bg-amber-900 text-yellow-300 border border-yellow-300/60 backdrop-blur-md font-black text-xs shadow-lg flex items-center gap-1.5 transition"
          >
            <Beer className="w-3.5 h-3.5" />
            <span>ビールかけ再噴射！</span>
          </button>
          <button
            type="button"
            onClick={() => setPeekVideoOnly((v) => !v)}
            className="px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/85 text-amber-100 border border-amber-300/40 backdrop-blur-md font-bold text-xs shadow-lg flex items-center gap-1 transition"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{peekVideoOnly ? '順位カードを表示' : '映像だけ見る'}</span>
          </button>
        </div>
      )}

      {stage === 'intro' && (
        <div
          className="relative z-30 text-center space-y-5 max-w-2xl px-5 py-7 rounded-3xl bg-black/35 backdrop-blur-sm border border-amber-300/25 shadow-[0_20px_70px_rgba(0,0,0,0.75)]"
          style={{ animation: 'slamDown 0.5s ease-out forwards' }}
        >
          <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 text-amber-950 font-black text-xs sm:text-sm tracking-[0.22em] uppercase shadow-[0_0_30px_rgba(251,191,36,0.7)]">
            <Sparkles className="w-4 h-4" />
            <span>ALL {TOTAL_CUPS} CUPS REVEALED</span>
          </div>
          <h2 className="text-4xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-yellow-100 to-amber-400 leading-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
            全{TOTAL_CUPS}杯の正解発表が終了
          </h2>
          <p className="text-lg sm:text-2xl font-black text-amber-200 tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
            祝杯のビールを注いでいます…運命の最終順位発表へ！！
          </p>
        </div>
      )}

      {stage === 'drumroll' && (
        <div
          className="relative z-30 text-center space-y-5 max-w-2xl px-6 py-7 rounded-3xl bg-stone-950/45 backdrop-blur-md border-2 border-yellow-300/45 shadow-[0_0_90px_rgba(251,191,36,0.45)]"
          style={{ animation: 'shakeHard 0.14s infinite' }}
        >
          <div className="inline-block px-4 py-1 rounded-full bg-amber-400/20 border border-yellow-300/60 text-yellow-200 font-black text-xs tracking-[0.25em] uppercase">
            GOLDEN DRAFT POURING &amp; BOTTLE READY
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)] leading-tight">
            {isHostView
              ? '栄光の「初代ビール王」に輝くのは……！？'
              : `${myResult?.nickname || 'あなた'} さんの最終順位は……！？`}
          </h2>
          <div className="text-base sm:text-xl font-black text-yellow-300 tracking-[0.25em] animate-pulse drop-shadow">
            ビールかけの王冠オープンまで… 3・2・1…！！
          </div>
        </div>
      )}

      {stage === 'climax' && showClimaxCard && !peekVideoOnly && (
        <div
          className="relative z-40 w-full max-w-xl text-center"
          style={{
            animation: 'slamDown 0.55s cubic-bezier(0.18, 1.35, 0.36, 1) forwards',
          }}
        >
          {isHostView ? (
            <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-b from-amber-950/75 via-stone-950/80 to-amber-950/85 backdrop-blur-md text-amber-50 border-2 border-yellow-300/85 shadow-[0_0_100px_rgba(251,191,36,0.75)] space-y-5">
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-600 flex items-center justify-center shadow-[0_0_40px_rgba(253,224,71,0.8)] border-2 border-white">
                <Crown className="w-11 h-11 text-amber-950 fill-yellow-100" />
              </div>
              <div className="text-xs font-black tracking-[0.25em] uppercase bg-gradient-to-r from-yellow-300 via-amber-200 to-yellow-300 text-amber-950 inline-block px-4 py-1 rounded-full shadow">
                🏆 GRAND BEER CHAMPION 🏆
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-yellow-200 to-amber-400 leading-tight drop-shadow">
                栄光の第1位は…
                <br />
                {topWinners.map((w) => `「${w.nickname}」`).join(' ＆ ')} さん！！
              </h2>
              <div className="text-xl sm:text-2xl font-black bg-gradient-to-r from-yellow-300/90 via-amber-200/95 to-yellow-300/90 text-amber-950 rounded-2xl py-3 px-4 shadow-inner border border-white">
                驚異の {TOTAL_CUPS}問中 {topWinners[0]?.correctCount ?? 0}問正解！！祝勝ビールかけ！！🍻
              </div>
              {dummyBeer && (
                <div className="text-xs sm:text-sm font-black bg-purple-950/85 text-purple-100 rounded-xl p-3 border border-purple-400/70">
                  👻 注がれていなかった幻のダミービール：「{dummyBeer}」
                </div>
              )}
              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 hover:from-yellow-200 hover:to-amber-300 text-amber-950 font-black text-lg shadow-2xl transition"
              >
                全体ランキング一覧へ進む 🎉
              </button>
            </div>
          ) : isFirst ? (
            <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-b from-amber-950/70 via-stone-950/78 to-amber-950/85 backdrop-blur-md text-amber-50 border-2 border-yellow-200 shadow-[0_0_120px_rgba(253,224,71,0.85)] space-y-5">
              <div className="flex justify-center items-center gap-3">
                <Star className="w-8 h-8 text-yellow-300 fill-yellow-200 animate-pulse" />
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-white via-yellow-200 to-amber-500 flex items-center justify-center shadow-[0_0_50px_rgba(253,224,71,0.95)] border-2 border-white">
                  <Trophy className="w-14 h-14 text-amber-950 fill-yellow-200" />
                </div>
                <Star className="w-8 h-8 text-yellow-300 fill-yellow-200 animate-pulse" />
              </div>

              <div className="inline-block px-5 py-1 rounded-full bg-gradient-to-r from-yellow-300 via-amber-200 to-yellow-300 text-amber-950 font-black text-xs sm:text-sm tracking-[0.22em] shadow-lg">
                👑 LEGENDARY BEER MEISTER 👑
              </div>

              <h2 className="text-5xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-yellow-200 to-amber-400 tracking-tight drop-shadow">
                祝・第 1 位！！
              </h2>

              <div className="bg-gradient-to-r from-yellow-300/95 via-amber-100/95 to-yellow-300/95 rounded-2xl p-4 border-2 border-white shadow-inner text-amber-950">
                <div className="text-xs font-black text-amber-800">
                  圧倒的じゃないか…！！最高峰の祝勝ビールかけ！！
                </div>
                <div className="text-3xl sm:text-4xl font-black text-amber-950 mt-1">
                  {TOTAL_CUPS}問中 {myResult.correctCount}問 大正解！！
                </div>
              </div>

              <p className="text-sm sm:text-base font-black bg-black/50 text-yellow-100 border border-yellow-300/40 rounded-2xl p-4 leading-relaxed shadow-lg">
                🎉 黄金のビールシャワーが降り注ぐ「伝説の神の舌」降臨！！ 🎉
                <br />
                今夜の主役は間違いなくあなたです！極上の勝利の美酒を飲み干してください🍻✨
              </p>

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 hover:from-yellow-200 hover:to-amber-300 text-amber-950 font-black text-lg shadow-2xl transition"
              >
                結果シートをじっくり見る 👑
              </button>
            </div>
          ) : isMagic ? (
            <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-b from-purple-950/78 via-indigo-950/82 to-stone-950/88 backdrop-blur-md text-amber-50 border-2 border-purple-300 shadow-[0_0_100px_rgba(192,132,252,0.85)] space-y-5">
              <div className="w-20 h-20 mx-auto rounded-full bg-purple-500/35 border-2 border-purple-200 flex items-center justify-center text-4xl shadow-[0_0_40px_rgba(192,132,252,0.8)]">
                🔮
              </div>

              <div className="inline-block px-4 py-1 rounded-full bg-purple-200 text-purple-950 font-black text-xs sm:text-sm tracking-widest">
                ✨ SPECIAL HIDDEN AWARD ✨
              </div>

              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-black text-white drop-shadow">
                  第 {myResult.rank} 位（{myResult.correctCount}問正解）
                </div>
                <div className="text-xl sm:text-2xl font-black text-purple-200">
                  しかし…黄金の泡の中に奇跡が起きました！！
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-black/55 border border-amber-300/80 text-left space-y-2 shadow-xl">
                <div className="text-xs font-black text-amber-300">
                  👻 特別称号『幻のテイスター』授与！！
                </div>
                <p className="text-lg sm:text-xl font-black text-yellow-300 leading-snug">
                  {commentObj?.mainComment}
                </p>
                <p className="text-xs font-bold text-purple-100 leading-relaxed">
                  {commentObj?.subComment}
                </p>
              </div>

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-300 via-amber-200 to-amber-300 hover:from-purple-200 hover:to-amber-200 text-purple-950 font-black text-lg shadow-xl transition"
              >
                結果シートを確認する ✨
              </button>
            </div>
          ) : (
            <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-b from-stone-950/75 via-amber-950/80 to-stone-950/88 backdrop-blur-md text-amber-50 border-2 border-amber-300/80 shadow-[0_0_85px_rgba(245,158,11,0.65)] space-y-5">
              <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-400/25 border border-amber-300/60 text-yellow-200 font-black text-xs tracking-[0.22em]">
                <Beer className="w-4 h-4" />
                <span>FINAL RESULT &amp; CHEERS</span>
              </div>

              <div
                className="py-3 px-7 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-200 to-yellow-300 border-2 border-white shadow-xl inline-block text-amber-950"
                style={{
                  animation:
                    'stampSlam 0.5s cubic-bezier(0.18, 1.4, 0.36, 1) forwards',
                }}
              >
                <div className="text-4xl sm:text-5xl font-black text-amber-950">
                  第 {myResult?.rank ?? '-'} 位！！
                </div>
                <div className="text-lg font-black text-amber-800 mt-1">
                  {TOTAL_CUPS}問中 {myResult?.correctCount ?? 0}問正解！
                </div>
              </div>

              {commentObj && (
                <div className="rounded-2xl p-4 bg-black/55 text-amber-50 border border-amber-400/65 text-left space-y-1.5 shadow-lg">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-xs">
                    {commentObj.badge}
                  </span>
                  <p className="text-base sm:text-lg font-black text-yellow-300 leading-snug">
                    {commentObj.mainComment}
                  </p>
                  <p className="text-xs text-amber-100/90 font-bold">
                    {commentObj.subComment}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:from-amber-300 hover:to-yellow-200 text-amber-950 font-black text-lg shadow-xl transition"
              >
                結果シートを確認する 🍺
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ==========================================
// メインアプリケーション
// ==========================================
export default function App() {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const probe = document.createElement('div');
    probe.className = 'hidden';
    document.body.appendChild(probe);
    const isTailwindLoaded =
      window.getComputedStyle(probe).display === 'none';
    document.body.removeChild(probe);

    if (
      !isTailwindLoaded &&
      !document.getElementById('tailwind-cdn-fallback')
    ) {
      const script = document.createElement('script');
      script.id = 'tailwind-cdn-fallback';
      script.src = 'https://cdn.tailwindcss.com';
      document.head.appendChild(script);
    }
  }, []);

  const initialFb = useMemo(() => resolveInitialFirebaseConfig(), []);
  const [activeFirebaseConfig, setActiveFirebaseConfig] = useState(
    initialFb.config
  );
  const [customFirebaseCfg, setCustomFirebaseCfg] = useState(
    initialFb.customCfg
  );
  const [fbConfigInputText, setFbConfigInputText] = useState('');
  const [fbConfigError, setFbConfigError] = useState('');

  const firebaseServices = useMemo(() => {
    if (!activeFirebaseConfig) return null;
    try {
      const appName =
        initialFb.source === 'env'
          ? '[DEFAULT]'
          : `beer_app_${activeFirebaseConfig.projectId}`;
      const existing = getApps().find((a) => a.name === appName);
      const fbApp = existing
        ? existing
        : appName === '[DEFAULT]'
        ? getApps().length > 0
          ? getApp()
          : initializeApp(activeFirebaseConfig)
        : initializeApp(activeFirebaseConfig, appName);
      return {
        auth: getAuth(fbApp),
        db: getFirestore(fbApp),
      };
    } catch (err) {
      console.error('Firebase init error:', err);
      return null;
    }
  }, [activeFirebaseConfig, initialFb.source]);

  const db = firebaseServices?.db || null;
  const auth = firebaseServices?.auth || null;

  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(activeFirebaseConfig));
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [viewMode, setViewMode] = useState('home');

  const [activeActorId, setActiveActorId] = useState('');
  const [simulatedProfiles, setSimulatedProfiles] = useState([]);
  const [showSimBar, setShowSimBar] = useState(false);

  const [roomCode, setRoomCode] = useState('');
  const [roomData, setRoomData] = useState(null);
  const [secretAnswersData, setSecretAnswersData] = useState(null);
  const [participants, setParticipants] = useState([]);

  const [toastMsg, setToastMsg] = useState(null);

  const [setupStep, setSetupStep] = useState(1);
  const [candidateBeers, setCandidateBeers] = useState([...DEFAULT_BEERS]);
  const [hostCupSelections, setHostCupSelections] = useState(() =>
    makeDefaultHostSelections(DEFAULT_BEERS)
  );
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);

  const [isSandboxEnv, setIsSandboxEnv] = useState(false);
  const [baseUrlInput, setBaseUrlInput] = useState(() =>
    getAutoDetectedPublicUrl()
  );
  const [copiedType, setCopiedType] = useState('');
  const [showUrlConfig, setShowUrlConfig] = useState(false);
  const [showQrZoomModal, setShowQrZoomModal] = useState(false);

  const tabSessionIdRef = useRef(
    `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const hostedRoomCodeRef = useRef('');

  const [initialRoutingLoading, setInitialRoutingLoading] = useState(
    Boolean(activeFirebaseConfig)
  );
  const [activeRoomMeta, setActiveRoomMeta] = useState(null);
  const manualModeSelectedRef = useRef(false);
  const hasAutoRoutedRef = useRef(false);
  const viewModeRef = useRef(viewMode);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  const [revealingCup, setRevealingCup] = useState(null);
  const [cupCutIn, setCupCutIn] = useState(null);
  const [finaleStage, setFinaleStage] = useState('idle');
  const finaleTimersRef = useRef([]);

  const [confettiPhase, setConfettiPhase] = useState('hidden');
  const confettiTimersRef = useRef([]);

  const [expandedPlayerId, setExpandedPlayerId] = useState(null);
  const [playerResultTab, setPlayerResultTab] = useState('both');

  const [nicknameInput, setNicknameInput] = useState('');
  const [playerChoices, setPlayerChoices] = useState(() => makeEmptyCupMap());
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false);
  const [isEditingSubmitted, setIsEditingSubmitted] = useState(false);
  const [playerSubmitError, setPlayerSubmitError] = useState('');

  // 回答者の重複選択チェック（同じビールを複数カップで選んでいないか）
  const playerDuplicateInfo = useMemo(() => {
    const beerToCups = {};
    CUP_LABELS.forEach((cup) => {
      const beer = playerChoices[cup];
      if (beer) {
        if (!beerToCups[beer]) {
          beerToCups[beer] = [];
        }
        beerToCups[beer].push(cup);
      }
    });

    const duplicateGroups = Object.entries(beerToCups)
      .filter(([, cups]) => cups.length > 1)
      .map(([beer, cups]) => ({ beer, cups }));

    const duplicateCupSet = new Set();
    duplicateGroups.forEach(({ cups }) => {
      cups.forEach((c) => duplicateCupSet.add(c));
    });

    return {
      hasDuplicates: duplicateGroups.length > 0,
      duplicateGroups,
      duplicateCupSet,
    };
  }, [playerChoices]);

  const prevRevealedCountRef = useRef(0);
  const prevRevealedMapRef = useRef({});
  const lastProcessedRevealIdRef = useRef(null);
  const pendingHostRevealIdRef = useRef(null);
  const isInitialSnapshotRef = useRef(true);
  const revealTimerRef = useRef(null);
  const prevStatusRef = useRef('');
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const startConfettiWithFadeOut = (holdMs = 3400, fadeMs = 2200) => {
    confettiTimersRef.current.forEach((t) => clearTimeout(t));
    confettiTimersRef.current = [];
    setConfettiPhase('active');

    const tFade = setTimeout(() => {
      setConfettiPhase('fading');
    }, holdMs);

    const tHide = setTimeout(() => {
      setConfettiPhase('hidden');
    }, holdMs + fadeMs);

    confettiTimersRef.current = [tFade, tHide];
  };

  const fadeOutConfettiSoon = () => {
    setConfettiPhase((current) => {
      if (current === 'hidden') return 'hidden';
      confettiTimersRef.current.forEach((t) => clearTimeout(t));
      const tFade = setTimeout(() => {
        setConfettiPhase('fading');
      }, 400);
      const tHide = setTimeout(() => {
        setConfettiPhase('hidden');
      }, 2600);
      confettiTimersRef.current = [tFade, tHide];
      return current;
    });
  };

  const startCupRevealSequence = (cupLabel, beerName, revealId) => {
    if (!cupLabel || !beerName) return;
    if (revealId && lastProcessedRevealIdRef.current === revealId) return;
    if (revealId) {
      lastProcessedRevealIdRef.current = revealId;
    }

    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
    }

    setCupCutIn({
      phase: 'rolling',
      cupLabel,
      beerName,
    });
    playSoundEffect('drumroll', soundEnabledRef.current);

    revealTimerRef.current = setTimeout(() => {
      setCupCutIn({
        phase: 'revealed',
        cupLabel,
        beerName,
      });
      setRevealingCup(null);
      revealTimerRef.current = null;
    }, 1350);
  };

  useEffect(() => {
    if (!cupCutIn || cupCutIn.phase !== 'rolling') return;
    const safetyTimer = setTimeout(() => {
      setCupCutIn((prev) => {
        if (!prev || prev.phase !== 'rolling') return prev;
        const resolvedBeer =
          prev.beerName || roomData?.revealedAnswers?.[prev.cupLabel] || '';
        return resolvedBeer
          ? { ...prev, phase: 'revealed', beerName: resolvedBeer }
          : null;
      });
      setRevealingCup(null);
    }, 2300);
    return () => clearTimeout(safetyTimer);
  }, [cupCutIn, roomData]);

  const triggerGrandFinaleSequence = (options = {}) => {
    finaleTimersRef.current.forEach((t) => clearTimeout(t));
    finaleTimersRef.current = [];
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }

    setCupCutIn(null);
    setRevealingCup(null);
    setFinaleStage('intro');
    playSoundEffect('suspense', soundEnabledRef.current);

    const t1 = setTimeout(() => {
      setFinaleStage('drumroll');
      playSoundEffect('drumroll_finale', soundEnabledRef.current);
      playSoundEffect('beer_pour_build', soundEnabledRef.current);
    }, 1150);

    const t2 = setTimeout(() => {
      setFinaleStage('climax');
      playSoundEffect('beer_pop_shower', soundEnabledRef.current);
      if (options.isMagicOnly) {
        playSoundEffect('magic', soundEnabledRef.current);
      } else {
        playSoundEffect('fanfare', soundEnabledRef.current);
        if (options.showConfetti !== false) {
          startConfettiWithFadeOut(4200, 2200);
        }
      }
    }, 2850);

    finaleTimersRef.current = [t1, t2];
  };

  useEffect(() => {
    return () => {
      finaleTimersRef.current.forEach((t) => clearTimeout(t));
      confettiTimersRef.current.forEach((t) => clearTimeout(t));
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, []);

  const showToast = (text, type = 'info') => {
    setToastMsg({ text, type });
    setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      setInitialRoutingLoading(false);
      return;
    }

    let settled = false;
    const applyFallbackUser = () => {
      if (settled) return;
      settled = true;
      const fallbackUid = getOrCreateFallbackUid();
      setAuthUser({ uid: fallbackUid, isFallback: true });
      setActiveActorId((prev) => prev || fallbackUid);
      setSimulatedProfiles((prev) =>
        prev.length === 0
          ? [{ id: fallbackUid, label: 'メイン端末（自分）' }]
          : prev
      );
      setAuthLoading(false);
    };

    const initAuth = async () => {
      try {
        if (
          typeof __initial_auth_token !== 'undefined' &&
          __initial_auth_token
        ) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.warn('Auth fallback to guest UID:', err);
        applyFallbackUser();
      }
    };
    initAuth();

    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        settled = true;
        setAuthUser(user);
        setActiveActorId((prev) => prev || user.uid);
        setSimulatedProfiles((prev) =>
          prev.length === 0
            ? [{ id: user.uid, label: 'メイン端末（自分）' }]
            : prev
        );
        setAuthLoading(false);
      }
    });

    const safety = setTimeout(() => {
      if (!settled) applyFallbackUser();
    }, 2500);

    return () => {
      clearTimeout(safety);
      unsub();
    };
  }, [auth]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const rawUrl = window.location.href.split('#')[0].split('?')[0];
    setIsSandboxEnv(detectSandboxUrl(rawUrl));

    const applyDetectedRoom = () => {
      const urlCfg = decodeFirebaseCfgParam(getHashAndQueryParam('cfg'));
      if (urlCfg && !activeFirebaseConfig) {
        try {
          window.localStorage.setItem(
            STORAGE_FB_CFG_KEY,
            JSON.stringify(urlCfg)
          );
        } catch (e) {
          // ignore
        }
        setCustomFirebaseCfg(urlCfg);
        setActiveFirebaseConfig(urlCfg);
      }

      const detected = extractRoomCodeFromLocation();
      if (detected) {
        hasAutoRoutedRef.current = true;
        setRoomCode(detected);
        setViewMode('player');
        setInitialRoutingLoading(false);
      }
    };

    applyDetectedRoom();
    window.addEventListener('hashchange', applyDetectedRoom);
    return () => window.removeEventListener('hashchange', applyDetectedRoom);
  }, [activeFirebaseConfig]);

  useEffect(() => {
    if (!authUser || !db) return;

    const fallbackTimer = setTimeout(() => {
      setInitialRoutingLoading(false);
    }, 1800);

    const configRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'beer_meta',
      'app_config'
    );
    const unsubConfig = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const savedUrl = snap.data()?.publicUrl;
          const check = classifyPublicUrl(savedUrl);
          if (check.status === 'valid') {
            setBaseUrlInput((prev) => {
              const currentCheck = classifyPublicUrl(prev);
              return currentCheck.status === 'valid' ? prev : check.cleanUrl;
            });
          }
        }
      },
      (err) => {
        console.error('Config snapshot error:', err);
      }
    );

    const activeRoomRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'beer_meta',
      'active_room'
    );
    const unsubActiveRoom = onSnapshot(
      activeRoomRef,
      async (snap) => {
        try {
          if (!snap.exists()) {
            setActiveRoomMeta(null);
            setInitialRoutingLoading(false);
            return;
          }

          const meta = snap.data();
          setActiveRoomMeta(meta);
          const targetCode = meta?.roomCode;

          if (!targetCode || extractRoomCodeFromLocation()) {
            setInitialRoutingLoading(false);
            return;
          }

          if (manualModeSelectedRef.current) {
            setInitialRoutingLoading(false);
            return;
          }

          if (!hasAutoRoutedRef.current || viewModeRef.current === 'home') {
            const roomSnap = await getDoc(
              doc(
                db,
                'artifacts',
                appId,
                'public',
                'data',
                'beer_rooms',
                targetCode
              )
            );

            if (roomSnap.exists()) {
              const rData = roomSnap.data();
              const isThisTabHost =
                hostedRoomCodeRef.current === targetCode ||
                (rData.hostTabId &&
                  rData.hostTabId === tabSessionIdRef.current);

              if (isThisTabHost && rData.status !== 'finished') {
                hasAutoRoutedRef.current = true;
                setRoomCode(targetCode);
                setViewMode('host_room');
              } else {
                const candidateActorId =
                  rData.hostId === authUser.uid
                    ? `guest_${tabSessionIdRef.current}`
                    : authUser.uid;

                const myParticipantSnap = await getDoc(
                  doc(
                    db,
                    'artifacts',
                    appId,
                    'public',
                    'data',
                    `beer_participants_${targetCode}`,
                    candidateActorId
                  )
                );

                if (myParticipantSnap.exists()) {
                  hasAutoRoutedRef.current = true;
                  setActiveActorId(candidateActorId);
                  setRoomCode(targetCode);
                  setViewMode('player');
                } else if (
                  rData.status === 'waiting' ||
                  rData.status === 'revealing'
                ) {
                  hasAutoRoutedRef.current = true;
                  setActiveActorId(candidateActorId);
                  setRoomCode(targetCode);
                  setViewMode('player');
                }
              }
            }
          }
        } catch (err) {
          console.error('Auto join check error:', err);
        } finally {
          setInitialRoutingLoading(false);
        }
      },
      (err) => {
        console.error('Active room snapshot error:', err);
        setInitialRoutingLoading(false);
      }
    );

    return () => {
      clearTimeout(fallbackTimer);
      unsubConfig();
      unsubActiveRoom();
    };
  }, [authUser, db]);

  const handleSaveCustomFirebaseConfig = (e) => {
    if (e) e.preventDefault();
    const parsed = parsePastedFirebaseConfig(fbConfigInputText);
    if (!parsed) {
      setFbConfigError(
        'apiKey と projectId が見つかりませんでした。Firebaseコンソールの「const firebaseConfig = { ... };」をそのまま貼り付けてください。'
      );
      return;
    }
    setFbConfigError('');
    try {
      window.localStorage.setItem(STORAGE_FB_CFG_KEY, JSON.stringify(parsed));
    } catch (err) {
      // ignore
    }
    setAuthLoading(true);
    setCustomFirebaseCfg(parsed);
    setActiveFirebaseConfig(parsed);
    showToast('Firebaseデータベースに接続しました！', 'success');
  };

  const handleBaseUrlChange = async (newValue) => {
    const extracted = extractHttpUrl(newValue);
    setBaseUrlInput(extracted || newValue);
    const check = classifyPublicUrl(extracted || newValue);
    if (authUser && db && check.status === 'valid') {
      setShowUrlConfig(false);
      try {
        await setDoc(
          doc(
            db,
            'artifacts',
            appId,
            'public',
            'data',
            'beer_meta',
            'app_config'
          ),
          {
            publicUrl: check.cleanUrl,
            updatedAt: Date.now(),
          },
          { merge: true }
        );
      } catch (e) {
        console.error('Save public URL error:', e);
      }
    }
  };

  useEffect(() => {
    if (!authUser || !db || !roomCode) return;

    isInitialSnapshotRef.current = true;
    prevRevealedMapRef.current = {};
    prevRevealedCountRef.current = 0;
    lastProcessedRevealIdRef.current = null;
    pendingHostRevealIdRef.current = null;
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }

    const roomDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'beer_rooms',
      roomCode
    );

    const unsubRoom = onSnapshot(
      roomDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setRoomData(data);

          const newMap = data.revealedAnswers || {};
          const oldMap = prevRevealedMapRef.current || {};
          const latestRev = data.latestReveal || null;

          if (isInitialSnapshotRef.current) {
            isInitialSnapshotRef.current = false;
            prevRevealedMapRef.current = { ...newMap };
            prevRevealedCountRef.current = Object.keys(newMap).length;
            lastProcessedRevealIdRef.current = latestRev?.id || null;
            prevStatusRef.current = data.status || '';
            return;
          }

          if (
            data.status === 'revealing' &&
            latestRev?.id &&
            latestRev.id !== lastProcessedRevealIdRef.current
          ) {
            if (latestRev.id !== pendingHostRevealIdRef.current) {
              startCupRevealSequence(
                latestRev.cup,
                latestRev.beer,
                latestRev.id
              );
            }
          } else if (data.status === 'revealing') {
            const newlyAddedCup = CUP_LABELS.find(
              (c) => newMap[c] && !oldMap[c]
            );
            if (
              newlyAddedCup &&
              Object.keys(oldMap).length < Object.keys(newMap).length
            ) {
              const fallbackId = `fallback_${newlyAddedCup}_${Object.keys(newMap).length}`;
              if (pendingHostRevealIdRef.current === null) {
                startCupRevealSequence(
                  newlyAddedCup,
                  newMap[newlyAddedCup],
                  fallbackId
                );
              }
            }
          }

          prevRevealedMapRef.current = { ...newMap };
          prevRevealedCountRef.current = Object.keys(newMap).length;

          if (
            data.status === 'finished' &&
            prevStatusRef.current &&
            prevStatusRef.current !== 'finished'
          ) {
            triggerGrandFinaleSequence();
          }
          prevStatusRef.current = data.status || '';
        } else {
          setRoomData(null);
        }
      },
      (err) => {
        console.error('Room snapshot error:', err);
      }
    );

    const participantsColRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      `beer_participants_${roomCode}`
    );

    const unsubParticipants = onSnapshot(
      participantsColRef,
      (snap) => {
        const list = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        setParticipants(list);
      },
      (err) => {
        console.error('Participants snapshot error:', err);
      }
    );

    return () => {
      unsubRoom();
      unsubParticipants();
    };
  }, [authUser, db, roomCode]);

  useEffect(() => {
    if (!authUser || !db || !roomCode || viewMode !== 'host_room') return;

    const secretDocRef = doc(
      db,
      'artifacts',
      appId,
      'users',
      authUser.uid,
      'beer_host_secrets',
      roomCode
    );

    const unsubSecret = onSnapshot(
      secretDocRef,
      (snap) => {
        if (snap.exists()) {
          setSecretAnswersData(snap.data());
        }
      },
      (err) => {
        console.error('Secret snapshot error:', err);
      }
    );

    return () => unsubSecret();
  }, [authUser, db, roomCode, viewMode]);

  const setupValidation = useMemo(() => {
    const trimmedBeers = candidateBeers.map((b) => b.trim());
    const hasEmptyName = trimmedBeers.some((b) => !b);
    const uniqueBeerNames = new Set(trimmedBeers);
    const hasDuplicateBeerName = uniqueBeerNames.size !== trimmedBeers.length;

    const selectedValues = CUP_LABELS.map((c) => hostCupSelections[c]);
    const hasEmptyCup = selectedValues.some(
      (v) => !v || !trimmedBeers.includes(v)
    );
    const uniqueSelectedCups = new Set(selectedValues);
    const hasDuplicateCup = uniqueSelectedCups.size !== TOTAL_CUPS;

    const dummyBeers =
      !hasDuplicateCup && !hasEmptyCup
        ? trimmedBeers.filter((b) => !uniqueSelectedCups.has(b))
        : [];
    const dummyBeer = dummyBeers.length > 0 ? dummyBeers.join('・') : null;

    return {
      trimmedBeers,
      hasEmptyName,
      hasDuplicateBeerName,
      isStep1Valid:
        trimmedBeers.length >= TOTAL_CUPS + 1 &&
        !hasEmptyName &&
        !hasDuplicateBeerName,
      hasEmptyCup,
      hasDuplicateCup,
      isStep2Valid:
        !hasEmptyName &&
        !hasDuplicateBeerName &&
        !hasEmptyCup &&
        !hasDuplicateCup &&
        dummyBeers.length >= 1,
      dummyBeer,
      dummyBeers,
    };
  }, [candidateBeers, hostCupSelections]);

  const handleBeerNameChange = (index, newName) => {
    const oldName = candidateBeers[index];
    const updated = [...candidateBeers];
    updated[index] = newName;
    setCandidateBeers(updated);

    setHostCupSelections((prev) => {
      const next = { ...prev };
      CUP_LABELS.forEach((cup) => {
        if (next[cup] === oldName) {
          next[cup] = newName;
        }
      });
      return next;
    });
  };

  // 候補数を5種類（標準）または6種類に切り替えるヘルパー
  const handleChangeCandidateCount = (targetCount) => {
    if (targetCount === candidateBeers.length) return;
    if (targetCount === 5) {
      const next5 = candidateBeers.slice(0, 5);
      setCandidateBeers(next5);
      setHostCupSelections(makeDefaultHostSelections(next5));
    } else if (targetCount === 6) {
      const unusedPreset =
        PLANNED_BEER_PRESETS.find((p) => !candidateBeers.includes(p)) ||
        'アサヒゼロ';
      const next6 = [...candidateBeers.slice(0, 5), unusedPreset];
      setCandidateBeers(next6);
    }
  };

  // 未使用の予定銘柄（アサヒゼロ等）を空いている枠や末尾とワンタップ入れ替え
  const unusedPlannedBeers = useMemo(() => {
    const currentSet = new Set(candidateBeers.map((b) => b.trim()));
    return PLANNED_BEER_PRESETS.filter((p) => !currentSet.has(p));
  }, [candidateBeers]);

  const handleCreateRoom = async () => {
    if (!authUser || !db || !setupValidation.isStep2Valid) return;
    setIsCreatingRoom(true);

    try {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const cleanAnswers = {};
      CUP_LABELS.forEach((c) => {
        cleanAnswers[c] = hostCupSelections[c].trim();
      });

      const secretRef = doc(
        db,
        'artifacts',
        appId,
        'users',
        authUser.uid,
        'beer_host_secrets',
        code
      );
      await setDoc(secretRef, {
        roomCode: code,
        trueAnswers: cleanAnswers,
        dummyBeer: setupValidation.dummyBeer,
        dummyBeers: setupValidation.dummyBeers,
        createdAt: Date.now(),
      });

      const publicRoomRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'beer_rooms',
        code
      );
      await setDoc(publicRoomRef, {
        roomCode: code,
        hostId: authUser.uid,
        hostTabId: tabSessionIdRef.current,
        beers: setupValidation.trimmedBeers,
        status: 'waiting',
        rollingCup: null,
        revealedOrder: [],
        revealedAnswers: {},
        allTrueAnswers: null,
        dummyBeer: null,
        createdAt: Date.now(),
      });

      const activeMetaRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'beer_meta',
        'active_room'
      );
      await setDoc(activeMetaRef, {
        roomCode: code,
        hostId: authUser.uid,
        hostTabId: tabSessionIdRef.current,
        status: 'waiting',
        updatedAt: Date.now(),
      });

      hostedRoomCodeRef.current = code;
      hasAutoRoutedRef.current = true;
      setRoomCode(code);
      setSecretAnswersData({
        roomCode: code,
        trueAnswers: cleanAnswers,
        dummyBeer: setupValidation.dummyBeer,
        dummyBeers: setupValidation.dummyBeers,
      });
      prevRevealedCountRef.current = 0;
      prevRevealedMapRef.current = {};
      lastProcessedRevealIdRef.current = null;
      pendingHostRevealIdRef.current = null;
      prevStatusRef.current = 'waiting';
      setFinaleStage('idle');
      setConfettiPhase('hidden');
      setCupCutIn(null);
      setExpandedPlayerId(null);
      setShowUrlConfig(false);
      setViewMode('host_room');
      showToast(
        '大会を開設しました！QRコードを参加者に見せてください📱',
        'success'
      );
    } catch (error) {
      console.error('Create room error:', error);
      showToast(
        'ルームの作成に失敗しました。Firestoreのルール（テストモード）をご確認ください。',
        'error'
      );
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const handleAddDemoParticipants = async () => {
    if (!authUser || !db || !roomCode || !roomData || !secretAnswersData)
      return;

    const trueAns = secretAnswersData.trueAnswers;
    const firstDummy =
      secretAnswersData.dummyBeers?.[0] ||
      (secretAnswersData.dummyBeer
        ? secretAnswersData.dummyBeer.split('・')[0]
        : null) ||
      roomData.beers?.[roomData.beers.length - 1];

    const demoTemplates = [
      {
        name: 'ビール王タロウ（全問正解デモ）',
        makeAnswers: () => ({
          A: trueAns.A,
          B: trueAns.B,
          C: trueAns.C,
          D: trueAns.D,
        }),
      },
      {
        name: '魔法の舌ハナコ（幻ビール選択デモ）',
        makeAnswers: () => ({
          A: trueAns.A,
          B: firstDummy,
          C: trueAns.C,
          D: trueAns.B,
        }),
      },
      {
        name: 'ほろ酔いケンジ（惜しいデモ）',
        makeAnswers: () => ({
          A: trueAns.A,
          B: trueAns.B,
          C: trueAns.D,
          D: trueAns.C,
        }),
      },
    ];

    try {
      const stamp = Date.now();
      for (let i = 0; i < demoTemplates.length; i++) {
        const demoId = `demo_${stamp}_${i}`;
        const pRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          `beer_participants_${roomCode}`,
          demoId
        );
        await setDoc(pRef, {
          userId: demoId,
          nickname: demoTemplates[i].name,
          answers: demoTemplates[i].makeAnswers(),
          submitted: true,
          isDemo: true,
          joinedAt: stamp + i * 10,
        });
        setSimulatedProfiles((prev) => [
          ...prev,
          { id: demoId, label: demoTemplates[i].name },
        ]);
      }
      showToast(
        'デモ回答者3名を追加しました！「テスト切替」から各画面も見られます',
        'success'
      );
    } catch (err) {
      console.error('Add demo error:', err);
      showToast('デモ回答者の追加に失敗しました', 'error');
    }
  };

  const handleStartRevealPhase = async () => {
    if (!authUser || !db || !roomCode) return;
    try {
      const roomRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'beer_rooms',
        roomCode
      );
      await updateDoc(roomRef, { status: 'revealing' });
      await setDoc(
        doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'beer_meta',
          'active_room'
        ),
        {
          roomCode,
          hostId: authUser.uid,
          status: 'revealing',
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleRevealSingleCup = async (cupLabel) => {
    if (
      !authUser ||
      !db ||
      !roomCode ||
      !secretAnswersData ||
      revealingCup
    )
      return;

    const correctBeer = secretAnswersData.trueAnswers[cupLabel];
    if (!correctBeer) return;

    const roomRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'beer_rooms',
      roomCode
    );

    setRevealingCup(cupLabel);

    const currentRevealedOrder = roomData?.revealedOrder || [];
    const currentRevealedAnswers = {
      ...(prevRevealedMapRef.current || {}),
      ...(roomData?.revealedAnswers || {}),
    };

    const nextOrder = currentRevealedOrder.includes(cupLabel)
      ? currentRevealedOrder
      : [...currentRevealedOrder, cupLabel];

    const nextAnswers = {
      ...currentRevealedAnswers,
      [cupLabel]: correctBeer,
    };

    const revealId = `${cupLabel}_${Date.now()}`;
    pendingHostRevealIdRef.current = revealId;

    try {
      const writePromise = updateDoc(roomRef, {
        status: 'revealing',
        rollingCup: null,
        revealedOrder: nextOrder,
        revealedAnswers: nextAnswers,
        latestReveal: {
          id: revealId,
          cup: cupLabel,
          beer: correctBeer,
          timestamp: Date.now(),
        },
      });

      await Promise.race([
        writePromise,
        new Promise((resolve) => setTimeout(resolve, 380)),
      ]);

      pendingHostRevealIdRef.current = null;
      startCupRevealSequence(cupLabel, correctBeer, revealId);

      await writePromise;
    } catch (err) {
      pendingHostRevealIdRef.current = null;
      console.error('Reveal cup error:', err);
      showToast('発表の通信に失敗しました', 'error');
      setCupCutIn(null);
      setRevealingCup(null);
    }
  };

  const handlePublishFinalRanking = async () => {
    if (!authUser || !db || !roomCode || !secretAnswersData) return;
    try {
      const roomRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'beer_rooms',
        roomCode
      );
      await updateDoc(roomRef, {
        status: 'finished',
        rollingCup: null,
        revealedOrder: [...CUP_LABELS],
        revealedAnswers: secretAnswersData.trueAnswers,
        allTrueAnswers: secretAnswersData.trueAnswers,
        dummyBeer: secretAnswersData.dummyBeer,
        dummyBeers: secretAnswersData.dummyBeers || [],
      });
      await setDoc(
        doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'beer_meta',
          'active_room'
        ),
        {
          roomCode,
          hostId: authUser.uid,
          status: 'finished',
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Publish ranking error:', err);
      showToast('最終発表の更新に失敗しました', 'error');
    }
  };

  const currentParticipant = useMemo(() => {
    return participants.find((p) => p.id === activeActorId) || null;
  }, [participants, activeActorId]);

  const handleRegisterNickname = async (e) => {
    if (e) e.preventDefault();
    if (!authUser || !db || !roomCode) return;
    const trimmed = nicknameInput.trim();
    if (!trimmed) {
      showToast('ニックネームを入力してください', 'error');
      return;
    }

    try {
      const pRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        `beer_participants_${roomCode}`,
        activeActorId
      );
      await setDoc(pRef, {
        userId: activeActorId,
        nickname: trimmed,
        answers: {},
        submitted: false,
        joinedAt: Date.now(),
      });
      setNicknameInput('');
      setPlayerChoices(makeEmptyCupMap());
      setPlayerSubmitError('');
      setIsEditingSubmitted(false);
      showToast(
        `${trimmed}さん、ようこそ！${TOTAL_CUPS}杯のビールを予想しましょう🍺`,
        'success'
      );
    } catch (err) {
      console.error('Nickname register error:', err);
      showToast('参加登録に失敗しました', 'error');
    }
  };

  const handleSubmitPlayerAnswers = async () => {
    if (!authUser || !db || !roomCode || !currentParticipant) return;
    if (roomData?.status !== 'waiting') {
      showToast('すでに回答が締め切られています！', 'error');
      setIsEditingSubmitted(false);
      return;
    }

    const unanswered = CUP_LABELS.filter((c) => !playerChoices[c]);
    if (unanswered.length > 0) {
      const msg = `カップ ${unanswered.join('・')} のビールがまだ選ばれていません！`;
      setPlayerSubmitError(msg);
      playSoundEffect('error', soundEnabledRef.current);
      showToast(msg, 'error');
      return;
    }

    if (playerDuplicateInfo.hasDuplicates) {
      const dupText = playerDuplicateInfo.duplicateGroups
        .map((g) => `「${g.beer}」（カップ${g.cups.join('・')}）`)
        .join('、');
      const msg = `回答がかぶっています！${dupText} が重複しています。カップA〜Dにはそれぞれ異なる4種類のビールを選んでください。`;
      setPlayerSubmitError(msg);
      playSoundEffect('error', soundEnabledRef.current);
      showToast(
        '同じビールが複数のカップで選ばれています！重複を直してください',
        'error'
      );
      return;
    }

    setPlayerSubmitError('');
    setIsSubmittingAnswer(true);
    try {
      const pRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        `beer_participants_${roomCode}`,
        activeActorId
      );
      await updateDoc(pRef, {
        answers: playerChoices,
        submitted: true,
        submittedAt: Date.now(),
      });
      setIsEditingSubmitted(false);
      showToast(
        '回答を提出しました！（締め切り前なら修正もできます）',
        'success'
      );
    } catch (err) {
      console.error('Submit answer error:', err);
      showToast('回答の送信に失敗しました', 'error');
    } finally {
      setIsSubmittingAnswer(false);
    }
  };

  const handleSimulateAnotherPlayer = () => {
    if (!roomCode) {
      showToast('先に司会者でルームを作成してください', 'info');
      return;
    }
    const nextNum = simulatedProfiles.length;
    const simId = `sim_player_${Date.now()}_${nextNum}`;
    const newProfile = {
      id: simId,
      label: `テスト回答者${nextNum}`,
    };
    setSimulatedProfiles((prev) => [...prev, newProfile]);
    setActiveActorId(simId);
    setNicknameInput('');
    setPlayerChoices(makeEmptyCupMap());
    setPlayerSubmitError('');
    setIsEditingSubmitted(false);
    setViewMode('player');
    setShowSimBar(true);
    showToast(`「${newProfile.label}」のスマホ画面に切り替えました`, 'info');
  };

  const copyToClipboard = (text, type = 'url') => {
    try {
      const temp = document.createElement('textarea');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      setCopiedType(type);
      setTimeout(() => setCopiedType(''), 2200);
      showToast(
        type === 'host_share'
          ? '司会者に送る専用リンクをコピーしました！'
          : type === 'message'
          ? '招待メッセージをコピーしました！'
          : '招待URLをコピーしました！',
        'success'
      );
    } catch (e) {
      showToast('コピーできませんでした', 'error');
    }
  };

  const finalRankingInfo = useMemo(() => {
    const answersSource =
      roomData?.allTrueAnswers ||
      secretAnswersData?.trueAnswers ||
      roomData?.revealedAnswers;
    if (!answersSource || !roomData?.beers) {
      return { rankedParticipants: [], dummyBeer: null, dummyBeers: [] };
    }
    return calculateRankingsAndResults(
      participants,
      answersSource,
      roomData.beers
    );
  }, [participants, roomData, secretAnswersData]);

  const dummyBeerSet = useMemo(
    () => new Set(finalRankingInfo.dummyBeers || []),
    [finalRankingInfo.dummyBeers]
  );

  const myFinalResult = useMemo(() => {
    return (
      finalRankingInfo.rankedParticipants.find((p) => p.id === activeActorId) ||
      null
    );
  }, [finalRankingInfo, activeActorId]);

  const enrichedCupCutIn = useMemo(() => {
    if (!cupCutIn) return null;
    const isPlayerView = viewMode === 'player';
    const myGuess = currentParticipant?.answers?.[cupCutIn.cupLabel] || '';
    const isCorrect =
      Boolean(cupCutIn.beerName) && myGuess === cupCutIn.beerName;
    const correctCountPlayers = participants.filter(
      (p) => p.submitted && p.answers?.[cupCutIn.cupLabel] === cupCutIn.beerName
    );
    return {
      ...cupCutIn,
      isPlayerView,
      myGuess,
      isCorrect,
      correctCountPlayers,
    };
  }, [cupCutIn, viewMode, currentParticipant, participants]);

  useEffect(() => {
    if (!enrichedCupCutIn || enrichedCupCutIn.phase !== 'revealed') return;
    if (enrichedCupCutIn.isPlayerView) {
      playSoundEffect(
        enrichedCupCutIn.isCorrect ? 'correct' : 'wrong',
        soundEnabledRef.current
      );
    } else {
      playSoundEffect('correct', soundEnabledRef.current);
    }
    const timer = setTimeout(() => {
      setCupCutIn((prev) => (prev?.phase === 'revealed' ? null : prev));
    }, 3600);
    return () => clearTimeout(timer);
  }, [
    enrichedCupCutIn?.phase,
    enrichedCupCutIn?.cupLabel,
    enrichedCupCutIn?.isPlayerView,
    enrichedCupCutIn?.isCorrect,
  ]);

  const lastCelebratedActorRef = useRef('');
  useEffect(() => {
    if (
      roomData?.status === 'finished' &&
      viewMode === 'player' &&
      myFinalResult &&
      lastCelebratedActorRef.current &&
      lastCelebratedActorRef.current !== activeActorId
    ) {
      triggerGrandFinaleSequence({
        isMagicOnly: myFinalResult.rank !== 1 && myFinalResult.pickedDummy,
        showConfetti: myFinalResult.rank === 1,
      });
    }
    if (roomData?.status === 'finished') {
      lastCelebratedActorRef.current = activeActorId;
    }
  }, [activeActorId, viewMode, roomData?.status, myFinalResult]);

  const activeRollingCup =
    cupCutIn?.phase === 'rolling' ? cupCutIn.cupLabel : null;
  const visibleRevealedCount = useMemo(() => {
    return Object.keys(roomData?.revealedAnswers || {}).filter(
      (k) => CUP_LABELS.includes(k) && k !== activeRollingCup
    ).length;
  }, [roomData?.revealedAnswers, activeRollingCup]);

  const urlValidation = useMemo(
    () => classifyPublicUrl(baseUrlInput),
    [baseUrlInput]
  );

  const cleanPublicBaseUrl = urlValidation.cleanUrl;
  const hasValidPublicUrl = urlValidation.status === 'valid';

  const isShareRedirectUrl = useMemo(() => {
    if (!hasValidPublicUrl) return false;
    const lower = cleanPublicBaseUrl.toLowerCase();
    return (
      lower.includes('gemini.google.com/share') ||
      lower.includes('g.co/gemini/share') ||
      lower.includes('aistudio.google.com')
    );
  }, [hasValidPublicUrl, cleanPublicBaseUrl]);

  const encodedCustomCfg = useMemo(
    () => encodeFirebaseCfgParam(customFirebaseCfg),
    [customFirebaseCfg]
  );

  const hostAppShareUrl = useMemo(() => {
    if (!hasValidPublicUrl) return '';
    if (encodedCustomCfg && !isShareRedirectUrl) {
      return `${cleanPublicBaseUrl}#cfg=${encodedCustomCfg}`;
    }
    return cleanPublicBaseUrl;
  }, [
    hasValidPublicUrl,
    encodedCustomCfg,
    isShareRedirectUrl,
    cleanPublicBaseUrl,
  ]);

  const inviteUrl = useMemo(() => {
    if (!hasValidPublicUrl) return '';
    if (isShareRedirectUrl) {
      return cleanPublicBaseUrl;
    }
    if (encodedCustomCfg) {
      return `${cleanPublicBaseUrl}#room=${roomCode}&cfg=${encodedCustomCfg}`;
    }
    return `${cleanPublicBaseUrl}#room=${roomCode}`;
  }, [
    hasValidPublicUrl,
    isShareRedirectUrl,
    cleanPublicBaseUrl,
    roomCode,
    encodedCustomCfg,
  ]);

  const inviteShareMessage = useMemo(() => {
    if (inviteUrl) {
      return [
        '🍺ききビール大会に参加しよう！',
        '以下のリンクを開くだけでそのまま参加できます👇',
        inviteUrl,
      ].join(NL);
    }
    return '🍺ききビール大会に参加しよう！';
  }, [inviteUrl]);

  const qrImageUrl = useMemo(() => {
    if (!inviteUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&color=451a03&bgcolor=ffffff&data=${encodeURIComponent(
      inviteUrl
    )}`;
  }, [inviteUrl]);

  const fbPlaceholder = useMemo(
    () =>
      [
        'const firebaseConfig = {',
        '  apiKey: "AIza...",',
        '  authDomain: "xxx.firebaseapp.com",',
        '  projectId: "xxx",',
        '  appId: "1:..."',
        '};',
      ].join(NL),
    []
  );

  if (!activeFirebaseConfig) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 via-amber-900 to-stone-950 text-amber-50 p-4 sm:p-8 flex items-center justify-center">
        <div className="max-w-xl w-full bg-amber-50 text-amber-950 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-amber-400 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-lg shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-black uppercase tracking-wider bg-emerald-200 text-emerald-950 px-2.5 py-0.5 rounded-full">
                GitHub Pages 公開成功！🎉
              </span>
              <h1 className="text-xl sm:text-2xl font-black mt-1">
                あと1ステップ：無料通信（Firebase）を接続
              </h1>
            </div>
          </div>

          <p className="text-xs sm:text-sm font-bold text-amber-900 leading-relaxed">
            司会者のPCと参加者のスマホをリアルタイムに繋ぐため、Googleの無料データベース（Firebase・クレカ登録不要）の設定コードを1回だけ貼り付けてください。
            <strong>
              一度貼り付けると、司会者共有リンクや参加用QRコードにも自動引き継ぎされます！
            </strong>
          </p>

          <div className="rounded-2xl bg-white border-2 border-amber-200 p-4 text-xs font-bold text-amber-950 space-y-1.5 leading-relaxed">
            <div>
              1.{' '}
              <a
                href="https://console.firebase.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-700 underline font-black"
              >
                Firebase コンソール
              </a>{' '}
              を開き「プロジェクトを作成」（GoogleアナリティクスはOFFでOK）
            </div>
            <div>
              2. 左メニュー「構築」→<strong>「Firestore Database」</strong>
              →「データベースの作成」→<strong>「テストモードで開始」</strong>
              で作成
            </div>
            <div>
              3. プロジェクトトップの<strong>「&lt;/&gt;（ウェブ）」</strong>
              アイコンを押し、ニックネームを入れて登録すると表示される{' '}
              <code className="bg-amber-100 px-1.5 py-0.5 rounded">
                const firebaseConfig = &#123; ... &#125;;
              </code>{' '}
              をコピーして下に貼り付け！
            </div>
          </div>

          <form onSubmit={handleSaveCustomFirebaseConfig} className="space-y-3">
            <textarea
              rows={6}
              value={fbConfigInputText}
              onChange={(e) => setFbConfigInputText(e.target.value)}
              placeholder={fbPlaceholder}
              className="w-full p-3.5 rounded-2xl bg-white border-2 border-amber-400 focus:border-amber-600 text-xs font-mono text-amber-950 focus:outline-none shadow-inner"
            />

            {fbConfigError && (
              <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{fbConfigError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950 font-black text-base shadow-xl transition flex items-center justify-center gap-2"
            >
              <span>接続してききビール大会アプリを開始する！</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (authLoading || initialRoutingLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 via-amber-900 to-stone-950 flex flex-col items-center justify-center text-amber-100 p-6">
        <Beer className="w-16 h-16 text-amber-400 animate-bounce mb-4" />
        <p className="text-lg font-bold tracking-wider">
          ききビール大会へ接続しています...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-950 via-amber-900 to-stone-950 text-amber-50 font-sans relative selection:bg-amber-400 selection:text-amber-950 pb-20">
      <style>{`
        @keyframes riseBubble {
          0% { transform: translateY(0) scale(0.8); opacity: 0; }
          20% { opacity: 0.7; }
          80% { opacity: 0.5; }
          100% { transform: translateY(-105vh) scale(1.25); opacity: 0; }
        }
        @keyframes fallConfetti {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(105vh) rotate(720deg); opacity: 0.85; }
        }
        @keyframes popReveal {
          0% { transform: scale(0.75) rotateX(40deg); opacity: 0; }
          70% { transform: scale(1.06) rotateX(0deg); opacity: 1; }
          100% { transform: scale(1) rotateX(0deg); opacity: 1; }
        }
        @keyframes shakeHard {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          20% { transform: translate(-8px, 5px) rotate(-2.5deg); }
          40% { transform: translate(8px, -6px) rotate(2.5deg); }
          60% { transform: translate(-7px, -4px) rotate(-1.5deg); }
          80% { transform: translate(7px, 6px) rotate(1.5deg); }
        }
        @keyframes spinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes flashBang {
          0% { opacity: 0.95; }
          100% { opacity: 0; }
        }
        @keyframes slamDown {
          0% { transform: scale(2.1) translateY(-30px); opacity: 0; }
          65% { transform: scale(0.94) translateY(4px); opacity: 1; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        @keyframes stampSlam {
          0% { transform: scale(2.8) rotate(-14deg); opacity: 0; }
          65% { transform: scale(0.92) rotate(2deg); opacity: 1; }
          100% { transform: scale(1) rotate(-2deg); opacity: 1; }
        }
        @keyframes fireworkBurst {
          0% { transform: translate(-50%, -50%) scale(0.1); opacity: 1; }
          75% { opacity: 0.85; }
          100% { transform: translate(-50%, -50%) scale(1.85); opacity: 0; }
        }
        .animate-pop-reveal {
          animation: popReveal 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      <BeerBubblesBackground />

      <CupRevealCutInModal
        cutIn={enrichedCupCutIn}
        onClose={() => setCupCutIn(null)}
      />

      <GrandFinaleOverlay
        stage={finaleStage}
        isHostView={viewMode === 'host_room'}
        myResult={myFinalResult}
        topWinners={finalRankingInfo.rankedParticipants.filter(
          (p) => p.rank === 1
        )}
        dummyBeer={finalRankingInfo.dummyBeer}
        onReplayShower={() =>
          playSoundEffect('beer_pop_shower', soundEnabledRef.current)
        }
        onComplete={() => {
          setFinaleStage('done');
          fadeOutConfettiSoon();
        }}
      />

      {confettiPhase !== 'hidden' &&
        (finaleStage === 'done' || finaleStage === 'idle') &&
        ((viewMode === 'player' && myFinalResult?.rank === 1) ||
          viewMode === 'host_room') && (
          <VictoryConfetti fading={confettiPhase === 'fading'} />
        )}

      <header className="relative z-20 bg-gradient-to-b from-amber-50 via-amber-100 to-amber-200/95 text-amber-950 shadow-lg border-b-4 border-amber-400">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <button
            onClick={() => {
              if (viewMode !== 'home') {
                manualModeSelectedRef.current = true;
                setViewMode('home');
              }
            }}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition">
              <Beer className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold tracking-widest text-amber-700 uppercase">
                BLIND BEER TASTING PARTY
              </div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-amber-950 flex items-center gap-1">
                ききビール大会
                <Sparkles className="w-4 h-4 text-amber-600 inline" />
              </h1>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSimBar((s) => !s)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1 ${
                showSimBar
                  ? 'bg-amber-900 text-amber-100 border-amber-800'
                  : 'bg-white/80 text-amber-900 border-amber-300 hover:bg-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>テスト切替</span>
            </button>

            <button
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-xl bg-white/80 hover:bg-white text-amber-900 border border-amber-300 transition"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 text-stone-400" />
              )}
            </button>
          </div>
        </div>

        {showSimBar && (
          <div className="bg-amber-950/95 text-amber-100 px-4 py-2.5 border-t border-amber-700 text-xs">
            <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-amber-300 mr-1">
                  🧪 1台テスト切替:
                </span>
                {roomCode && roomData?.hostId === authUser?.uid && (
                  <button
                    onClick={() => setViewMode('host_room')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${
                      viewMode === 'host_room'
                        ? 'bg-amber-400 text-amber-950 shadow'
                        : 'bg-amber-900/80 text-amber-200 hover:bg-amber-800'
                    }`}
                  >
                    👑 司会者画面
                  </button>
                )}

                {simulatedProfiles.map((prof) => {
                  const isSelected =
                    viewMode === 'player' && activeActorId === prof.id;
                  return (
                    <button
                      key={prof.id}
                      onClick={() => {
                        if (!roomCode) {
                          showToast('先にルームを作成してください', 'info');
                          return;
                        }
                        setActiveActorId(prof.id);
                        setIsEditingSubmitted(false);
                        setViewMode('player');
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${
                        isSelected
                          ? 'bg-emerald-400 text-emerald-950 shadow'
                          : 'bg-stone-800 text-amber-200 hover:bg-stone-700'
                      }`}
                    >
                      🍺 {prof.label}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={handleSimulateAnotherPlayer}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-amber-950 font-extrabold flex items-center gap-1 transition shadow"
              >
                <UserPlus className="w-3.5 h-3.5" />
                別の回答者スマホをシミュレート追加
              </button>
            </div>
          </div>
        )}
      </header>

      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 max-w-md w-[92%] backdrop-blur-md transition-all bg-amber-50/95 text-amber-950 border-amber-400 font-bold text-sm">
          {toastMsg.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      <main className="relative z-10 max-w-4xl mx-auto px-4 pt-6 sm:pt-8">
        {viewMode === 'home' && (
          <div className="space-y-7">
            {activeRoomMeta?.roomCode &&
              activeRoomMeta.status !== 'finished' && (
                <div className="bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 text-emerald-950 rounded-3xl p-5 sm:p-6 shadow-[0_12px_40px_rgba(16,185,129,0.35)] border-4 border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-xs font-black tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>LIVE TOURNAMENT / 現在開催中！</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-emerald-950">
                      現在開催中のききビール大会があります！
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-emerald-900/85">
                      コード入力不要で、ボタンを押すだけですぐに参加できます🍺
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomCode(activeRoomMeta.roomCode);
                      if (activeRoomMeta.hostId === authUser?.uid) {
                        setViewMode('host_room');
                      } else {
                        setViewMode('player');
                      }
                    }}
                    className="px-6 py-4 rounded-2xl bg-emerald-950 hover:bg-stone-900 text-emerald-300 font-black text-base shadow-lg transition flex items-center justify-center gap-2 shrink-0"
                  >
                    <span>
                      {activeRoomMeta.hostId === authUser?.uid
                        ? '司会者画面へ戻る'
                        : '今すぐ大会に参加する'}
                    </span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}

            <div className="bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-amber-900/40 border-2 border-amber-400/40 rounded-3xl p-6 sm:p-9 text-center shadow-2xl backdrop-blur-sm relative overflow-hidden">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold mb-3">
                <PartyPopper className="w-4 h-4 text-amber-300" />
                <span>5種から注がれた4杯を当てろ！幻の1本に要注意！</span>
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-400 leading-tight mb-3">
                みんなで盛り上がる！
                <br />
                ききビール大会
              </h2>
              <p className="text-amber-100/85 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
                司会者が4杯（カップA〜D）の正解を設定すると
                <strong>招待QRコード</strong>
                が表示されます。参加者はスマホのカメラでQRコードを読み取るだけで、すぐに入室・回答できます！
              </p>
            </div>

            <div className="bg-gradient-to-b from-amber-50 to-amber-100/95 text-amber-950 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-amber-300 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-lg shrink-0">
                    <Crown className="w-7 h-7" />
                  </div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700 bg-amber-200 px-3 py-1 rounded-full">
                    HOST / 司会・幹事の方はこちら
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black pt-1">
                  司会者として大会を開く
                </h3>
                <p className="text-sm text-amber-900/80 leading-relaxed">
                  5種類のビール候補と、カップ A〜D
                  に注いだ4種類の正解を設定すると、すぐに参加用QRコードが表示されます。
                </p>
              </div>

              <div className="w-full md:w-auto shrink-0 space-y-2.5">
                <button
                  onClick={() => {
                    manualModeSelectedRef.current = true;
                    setSetupStep(1);
                    setViewMode('host_setup');
                  }}
                  className="w-full md:w-auto py-4 px-8 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950 font-black text-lg shadow-xl transition flex items-center justify-center gap-2"
                >
                  <QrCode className="w-6 h-6" />
                  <span>正解を設定してQRを発行する</span>
                  <ArrowRight className="w-5 h-5" />
                </button>

                {hostAppShareUrl && !isSandboxEnv && (
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(hostAppShareUrl, 'host_share')
                    }
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-200/90 hover:bg-amber-300 text-amber-950 font-black text-xs transition flex items-center justify-center gap-1.5"
                  >
                    {copiedType === 'host_share' ? (
                      <Check className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                    <span>別の司会者にこのアプリのリンクを送る（URLコピー）</span>
                  </button>
                )}

                {roomCode && roomData?.hostId === authUser?.uid && (
                  <button
                    onClick={() => setViewMode('host_room')}
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-200/80 hover:bg-amber-300/80 text-amber-950 font-bold text-xs transition"
                  >
                    開催中の司会者画面に戻る
                  </button>
                )}
              </div>
            </div>

            <div className="bg-amber-950/60 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <HelpCircle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                  <span className="font-extrabold text-amber-300">
                    1台のスマホ・PCでテストしたい場合：
                  </span>
                  司会者でルームを作成した後、画面上の「テスト切替」または募集画面の「デモ回答者を追加」ボタンを使うと、1人でも全問正解演出や「魔法の舌コメント」を体験できます！
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {customFirebaseCfg && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        window.localStorage.removeItem(STORAGE_FB_CFG_KEY);
                      } catch (e) {
                        // ignore
                      }
                      setCustomFirebaseCfg(null);
                      setActiveFirebaseConfig(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-200/80 text-xs font-bold transition"
                  >
                    DB設定変更
                  </button>
                )}
                <button
                  onClick={() => setShowSimBar(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold transition"
                >
                  テスト切替バーを表示
                </button>
              </div>
            </div>
          </div>
        )}

        {viewMode === 'host_setup' && (
          <div className="bg-amber-50 text-amber-950 rounded-3xl p-5 sm:p-8 shadow-2xl border-4 border-amber-300 space-y-6">
            <div className="flex items-center justify-between border-b border-amber-200 pb-4">
              <button
                onClick={() =>
                  setupStep === 1 ? setViewMode('home') : setSetupStep(1)
                }
                className="flex items-center gap-1 text-xs sm:text-sm font-bold text-amber-800 hover:text-amber-950"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>
                  {setupStep === 1 ? 'トップへ戻る' : 'ステップ1へ戻る'}
                </span>
              </button>

              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span
                  className={`px-3 py-1 rounded-full ${
                    setupStep === 1
                      ? 'bg-amber-500 text-amber-950'
                      : 'bg-amber-200 text-amber-800'
                  }`}
                >
                  1. {candidateBeers.length}種のビール設定
                </span>
                <span className="text-amber-400">→</span>
                <span
                  className={`px-3 py-1 rounded-full ${
                    setupStep === 2
                      ? 'bg-amber-500 text-amber-950'
                      : 'bg-amber-200 text-amber-800'
                  }`}
                >
                  2. 4杯の正解入力
                </span>
              </div>
            </div>

            {setupStep === 1 && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <span className="text-xs font-extrabold text-amber-700 bg-amber-200 px-2.5 py-1 rounded-full">
                      STEP 1 / 2
                    </span>
                    <h2 className="text-2xl font-black mt-2">
                      候補となる{candidateBeers.length}種類のビールを設定
                    </h2>
                    <p className="text-sm text-amber-800 mt-1">
                      予定銘柄がセットされています。当日のラインナップに合わせて自由に編集・入れ替えできます。
                    </p>
                  </div>

                  <div className="inline-flex rounded-xl bg-amber-200/80 p-1 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleChangeCandidateCount(5)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                        candidateBeers.length === 5
                          ? 'bg-amber-600 text-white shadow'
                          : 'text-amber-900 hover:bg-amber-300/60'
                      }`}
                    >
                      5種類（標準）
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeCandidateCount(6)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                        candidateBeers.length === 6
                          ? 'bg-amber-600 text-white shadow'
                          : 'text-amber-900 hover:bg-amber-300/60'
                      }`}
                    >
                      6種類すべて入れる
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {candidateBeers.map((beer, idx) => (
                    <div
                      key={idx}
                      className="bg-white rounded-2xl p-3.5 border-2 border-amber-200 focus-within:border-amber-500 shadow-sm transition"
                    >
                      <label className="block text-xs font-extrabold text-amber-700 mb-1">
                        エントリー No.{idx + 1}
                      </label>
                      <div className="flex items-center gap-2">
                        <Beer className="w-5 h-5 text-amber-500 shrink-0" />
                        <input
                          type="text"
                          value={beer}
                          onChange={(e) =>
                            handleBeerNameChange(idx, e.target.value)
                          }
                          placeholder={`ビール ${idx + 1} の名前`}
                          className="w-full font-bold text-sm sm:text-base text-amber-950 focus:outline-none bg-transparent"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {unusedPlannedBeers.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-100/90 border border-amber-300 space-y-2">
                    <div className="text-xs font-extrabold text-amber-900">
                      💡 予定リストの控え銘柄（押すとNo.{candidateBeers.length}と入れ替え、または「6種類すべて入れる」で追加可能）：
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {unusedPlannedBeers.map((presetName) => (
                        <button
                          key={presetName}
                          type="button"
                          onClick={() =>
                            handleBeerNameChange(
                              candidateBeers.length - 1,
                              presetName
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-200 border border-amber-400 text-amber-950 text-xs font-black shadow-sm transition"
                        >
                          ⇄ 「{presetName}」をNo.{candidateBeers.length}に入れる
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCandidateBeers([...DEFAULT_BEERS]);
                      setHostCupSelections(
                        makeDefaultHostSelections(DEFAULT_BEERS)
                      );
                    }}
                    className="text-xs font-bold text-amber-700 hover:text-amber-900 underline"
                  >
                    予定5種類の初期値に戻す
                  </button>
                </div>

                {!setupValidation.isStep1Valid && (
                  <div className="p-3.5 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      すべてのビール名を入力し、同じ名前が重複しないようにしてください。
                    </span>
                  </div>
                )}

                <button
                  disabled={!setupValidation.isStep1Valid}
                  onClick={() => {
                    const validSet = new Set(setupValidation.trimmedBeers);
                    const currentVals = CUP_LABELS.map(
                      (c) => hostCupSelections[c]
                    );
                    if (currentVals.some((v) => !validSet.has(v))) {
                      setHostCupSelections(
                        makeDefaultHostSelections(setupValidation.trimmedBeers)
                      );
                    }
                    setSetupStep(2);
                  }}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-yellow-500 disabled:opacity-40 text-white font-black text-base shadow-lg transition flex items-center justify-center gap-2"
                >
                  <span>次へ：カップA〜Dの正解を設定する</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            )}

            {setupStep === 2 && (
              <div className="space-y-6">
                <div>
                  <span className="text-xs font-extrabold text-amber-700 bg-amber-200 px-2.5 py-1 rounded-full">
                    STEP 2 / 2 （回答者には秘密！）
                  </span>
                  <h2 className="text-2xl font-black mt-2">
                    カップ A〜D に注いだ4種類（正解）を選択
                  </h2>
                  <p className="text-sm text-amber-800 mt-1">
                    それぞれ異なる4種類のビールを選んでください。選ばれなかった残りのビールが「注がれていない幻のダミービール」になります！
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...setupValidation.trimmedBeers].sort(
                        () => Math.random() - 0.5
                      );
                      setHostCupSelections(makeDefaultHostSelections(shuffled));
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-200/80 hover:bg-amber-300 text-amber-950 text-xs font-extrabold flex items-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    ランダムに4杯を割り当てる
                  </button>
                </div>

                <div className="space-y-3">
                  {CUP_LABELS.map((cup) => {
                    const selectedVal = hostCupSelections[cup];
                    const duplicateWithOther = CUP_LABELS.some(
                      (other) =>
                        other !== cup && hostCupSelections[other] === selectedVal
                    );

                    return (
                      <div
                        key={cup}
                        className={`p-3.5 sm:p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                          duplicateWithOther
                            ? 'bg-rose-50 border-rose-400'
                            : 'bg-white border-amber-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white font-black text-xl flex items-center justify-center shadow">
                            {cup}
                          </div>
                          <div>
                            <div className="font-black text-base text-amber-950">
                              カップ {cup} に注いだビール
                            </div>
                            {duplicateWithOther && (
                              <div className="text-xs font-bold text-rose-600">
                                ※他のカップと同じビールが選ばれています
                              </div>
                            )}
                          </div>
                        </div>

                        <select
                          value={selectedVal}
                          onChange={(e) =>
                            setHostCupSelections((prev) => ({
                              ...prev,
                              [cup]: e.target.value,
                            }))
                          }
                          className="sm:w-72 px-4 py-3 rounded-xl bg-amber-50 border-2 border-amber-300 font-bold text-sm text-amber-950 focus:outline-none focus:border-amber-600"
                        >
                          {setupValidation.trimmedBeers.map((beerName) => (
                            <option key={beerName} value={beerName}>
                              {beerName}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>

                {setupValidation.isStep2Valid ? (
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-purple-950 to-indigo-950 text-amber-50 border-2 border-purple-400/50 shadow-lg flex items-start sm:items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/30 border border-purple-300/40 flex items-center justify-center shrink-0">
                      <Sparkles className="w-6 h-6 text-purple-200" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                        注がれていないダミー（幻のビール）
                      </div>
                      <div className="text-lg sm:text-xl font-black text-amber-300 mt-0.5">
                        {setupValidation.dummyBeer}
                      </div>
                      <div className="text-xs text-purple-200/90 mt-0.5">
                        ※このビールを回答に選んだ人には、結果発表で「飲んでもいないビールの味を感じるなんて魔法の舌ですね！」と表示されます！
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-rose-100 border-2 border-rose-300 text-rose-900 text-sm font-bold flex items-center gap-2.5">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>
                      カップ A〜D
                      には重複なしで4種類の異なるビールを選択してください。
                    </span>
                  </div>
                )}

                <button
                  disabled={!setupValidation.isStep2Valid || isCreatingRoom}
                  onClick={handleCreateRoom}
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 disabled:opacity-40 text-amber-950 font-black text-lg shadow-xl transition flex items-center justify-center gap-2"
                >
                  <QrCode className="w-6 h-6" />
                  <span>
                    {isCreatingRoom
                      ? 'QRコードを作成中...'
                      : '正解を確定して招待QRコードを表示する！'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {viewMode === 'host_room' && roomData && (
          <div className="space-y-6">
            {showQrZoomModal && hasValidPublicUrl && (
              <div
                onClick={() => setShowQrZoomModal(false)}
                className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-amber-50 text-amber-950 rounded-3xl p-6 sm:p-8 max-w-md w-full text-center border-4 border-amber-400 shadow-[0_0_80px_rgba(251,191,36,0.65)] space-y-4 relative"
                >
                  <button
                    type="button"
                    onClick={() => setShowQrZoomModal(false)}
                    className="absolute top-4 right-4 p-2 rounded-full bg-amber-200 hover:bg-amber-300 text-amber-950 transition"
                    aria-label="閉じる"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs">
                    <QrCode className="w-4 h-4" />
                    <span>カメラで読み取るだけで即参加！</span>
                  </div>

                  <h3 className="text-2xl font-black text-amber-950">
                    ききビール大会 参加QRコード
                  </h3>

                  <div className="bg-white p-4 rounded-3xl border-4 border-amber-300 shadow-inner inline-block">
                    <img
                      src={qrImageUrl}
                      alt="参加用QRコード（拡大）"
                      className="w-72 h-72 sm:w-80 sm:h-80 object-contain mx-auto"
                    />
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-950 font-black text-sm">
                    🍺 現在 {participants.length} 名が参加中（回答提出:{' '}
                    {participants.filter((p) => p.submitted).length} 名）
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowQrZoomModal(false)}
                    className="w-full py-3 rounded-2xl bg-amber-950 text-amber-200 font-black text-sm hover:bg-stone-900 transition"
                  >
                    司会者画面に戻る
                  </button>
                </div>
              </div>
            )}

            <div className="bg-amber-950/80 border-2 border-amber-400/50 rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-400 text-amber-950 flex items-center justify-center font-black shadow">
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs font-bold text-amber-300">
                    司会者コントロール画面
                  </div>
                  <div className="text-lg font-black text-white">
                    ききビール大会 進行パネル
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-amber-400/20 border border-amber-300/40 text-amber-200">
                  {roomData.status === 'waiting' && '📣 QR参加＆回答受付中'}
                  {roomData.status === 'revealing' && '🥁 正解発表中'}
                  {roomData.status === 'finished' && '🏆 最終結果発表済み'}
                </span>
                <button
                  onClick={handleSimulateAnotherPlayer}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-extrabold text-xs transition shadow"
                >
                  + 別回答者として試す
                </button>
              </div>
            </div>

            {roomData.status === 'waiting' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-amber-50 text-amber-950 rounded-3xl p-5 sm:p-6 shadow-2xl border-4 border-amber-300 flex flex-col justify-between space-y-4">
                  <div className="text-center space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-300 text-amber-950 font-black text-xs">
                      <QrCode className="w-3.5 h-3.5" />
                      <span>SCAN TO JOIN / コード入力不要！</span>
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-amber-950 pt-1">
                      スマホでこのQRコードを読み取って参加！
                    </h3>
                    <p className="text-xs font-bold text-amber-800">
                      読み取るとそのままニックネーム入力＆回答画面に入れます
                    </p>
                  </div>

                  {hasValidPublicUrl && !showUrlConfig ? (
                    <div className="w-full flex flex-col items-center text-center bg-white rounded-3xl p-5 border-2 border-amber-300 shadow-inner space-y-3">
                      <button
                        type="button"
                        onClick={() => setShowQrZoomModal(true)}
                        className="group relative rounded-2xl overflow-hidden focus:outline-none"
                      >
                        <img
                          src={qrImageUrl}
                          alt="参加用QRコード"
                          className="w-60 h-60 sm:w-64 sm:h-64 object-contain mx-auto transition group-hover:scale-[1.02]"
                        />
                      </button>

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowQrZoomModal(true)}
                          className="px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-black text-xs inline-flex items-center gap-1.5 border border-amber-300 transition"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>QRを全画面拡大</span>
                        </button>

                        <a
                          href={inviteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-950 font-black text-xs inline-flex items-center gap-1.5 border border-emerald-300 transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>このリンクを別タブで開く</span>
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full rounded-3xl bg-white border-2 border-amber-400 p-5 space-y-3 shadow-inner">
                      <div className="flex items-start gap-2.5 text-left">
                        <Share2 className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="text-sm font-black text-amber-950">
                            📱 公開URLを貼り付けるとQRコードが表示されます
                          </div>
                          <p className="text-xs font-bold text-amber-800 leading-relaxed">
                            GitHub Pages 等で公開したURLを貼り付けてください（GitHub
                            Pages 上で開いている場合は自動で表示されます）。
                          </p>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={baseUrlInput}
                        onChange={(e) => handleBaseUrlChange(e.target.value)}
                        placeholder="https://...github.io/blind-beer-tasting/ を貼り付け"
                        className="w-full px-3.5 py-3 rounded-xl bg-amber-50 border-2 border-amber-400 focus:border-amber-600 text-xs sm:text-sm font-bold text-amber-950 placeholder:text-stone-400 focus:outline-none"
                      />

                      {urlValidation.message && (
                        <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5 flex items-start gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{urlValidation.message}</span>
                        </p>
                      )}

                      {hasValidPublicUrl && showUrlConfig && (
                        <button
                          type="button"
                          onClick={() => setShowUrlConfig(false)}
                          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-xs transition"
                        >
                          このURLでQRコードを表示する
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    {hasValidPublicUrl && !showUrlConfig && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(inviteUrl, 'url')}
                          className="py-3 px-4 rounded-2xl bg-amber-200 hover:bg-amber-300 text-amber-950 text-xs font-black flex items-center justify-center gap-1.5 transition"
                        >
                          {copiedType === 'url' ? (
                            <Check className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>参加URLをコピー</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(inviteShareMessage, 'message')
                          }
                          className="py-3 px-4 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-1.5 transition shadow"
                        >
                          {copiedType === 'message' ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                          <span>LINE・チャット招待文をコピー</span>
                        </button>
                      </div>
                    )}

                    {hasValidPublicUrl && !showUrlConfig && (
                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          onClick={() => setShowUrlConfig(true)}
                          className="text-[11px] font-bold text-amber-700 hover:text-amber-950 underline inline-flex items-center gap-1"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>QRコードのリンク先URLを変更する</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-stone-900/90 border-2 border-amber-500/40 rounded-3xl p-6 shadow-2xl flex flex-col justify-between space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-xl font-black text-amber-100 flex items-center gap-2">
                          <Users className="w-5 h-5 text-amber-400" />
                          <span>参加メンバー状況</span>
                        </h3>
                        <p className="text-xs text-amber-200/70 mt-0.5">
                          回答提出済み:{' '}
                          <strong className="text-amber-300 text-sm">
                            {participants.filter((p) => p.submitted).length}
                          </strong>{' '}
                          / {participants.length} 名
                        </p>
                      </div>

                      <button
                        onClick={handleAddDemoParticipants}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1 transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>デモ回答者を追加</span>
                      </button>
                    </div>

                    {participants.length === 0 ? (
                      <div className="py-12 px-4 rounded-2xl border-2 border-dashed border-amber-500/30 text-center space-y-2">
                        <GlassWater className="w-10 h-10 text-amber-400/60 mx-auto animate-pulse" />
                        <p className="text-sm font-bold text-amber-200/80">
                          回答者の参加を待っています...
                        </p>
                        <p className="text-xs text-amber-200/50">
                          QRコードを読み取るか、「デモ回答者を追加」で動作を試せます
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                        {participants.map((p) => (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-2xl bg-stone-950/80 border border-amber-500/25 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                                  p.submitted
                                    ? 'bg-emerald-500 text-emerald-950'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {p.nickname?.slice(0, 1) || '🍺'}
                              </div>
                              <div className="truncate">
                                <div className="font-bold text-sm text-amber-50 truncate">
                                  {p.nickname}
                                </div>
                                {p.isDemo && (
                                  <span className="text-[10px] text-amber-400/80 font-semibold">
                                    デモ参加者
                                  </span>
                                )}
                              </div>
                            </div>

                            {p.submitted ? (
                              <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center gap-1 shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                回答提出済み
                              </span>
                            ) : (
                              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-bold animate-pulse shrink-0">
                                回答中...
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {secretAnswersData && (
                    <details className="bg-stone-950/70 rounded-2xl p-3 border border-amber-500/20 text-xs">
                      <summary className="cursor-pointer font-bold text-amber-300/90 flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5" />
                        <span>
                          司会者用：設定した正解と幻ビールをこっそり確認
                        </span>
                      </summary>
                      <div className="mt-2.5 pt-2.5 border-t border-stone-800 space-y-1 text-amber-100/80">
                        {CUP_LABELS.map((c) => (
                          <div key={c} className="flex justify-between">
                            <span className="font-bold text-amber-400">
                              カップ {c}:
                            </span>
                            <span>{secretAnswersData.trueAnswers?.[c]}</span>
                          </div>
                        ))}
                        <div className="flex justify-between pt-1 text-purple-300 font-bold">
                          <span>幻のダミー:</span>
                          <span>{secretAnswersData.dummyBeer}</span>
                        </div>
                      </div>
                    </details>
                  )}

                  <button
                    onClick={handleStartRevealPhase}
                    disabled={
                      participants.filter((p) => p.submitted).length === 0
                    }
                    className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-40 text-amber-950 font-black text-base shadow-xl transition flex items-center justify-center gap-2"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>回答を締め切って正解発表へ進む！</span>
                  </button>
                </div>
              </div>
            )}

            {roomData.status === 'revealing' && (
              <div className="space-y-6">
                <div className="bg-amber-50 text-amber-950 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-amber-300 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200 pb-4">
                    <div>
                      <span className="text-xs font-extrabold bg-amber-200 text-amber-900 px-3 py-1 rounded-full">
                        STEP 4：ドキドキ正解発表
                      </span>
                      <h2 className="text-2xl sm:text-3xl font-black mt-2">
                        カップ A から順番に正解を発表！
                      </h2>
                      <p className="text-sm text-amber-800 mt-0.5">
                        ボタンを押すと回答者全員のスマホ画面がリアルタイムでめくれます！
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-amber-700">
                        発表済み
                      </span>
                      <div className="text-2xl font-black text-amber-950">
                        {visibleRevealedCount} / {TOTAL_CUPS} 杯
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {CUP_LABELS.map((cup, idx) => {
                      const revealedBeer = roomData.revealedAnswers?.[cup];
                      const isCurrentlyRolling =
                        activeRollingCup === cup ||
                        (revealingCup === cup && !revealedBeer);
                      const isRevealed =
                        Boolean(revealedBeer) && !isCurrentlyRolling;

                      const prevCupRevealed =
                        idx === 0 ||
                        (Boolean(
                          roomData.revealedAnswers?.[CUP_LABELS[idx - 1]]
                        ) &&
                          activeRollingCup !== CUP_LABELS[idx - 1]);

                      const correctPlayers = participants.filter(
                        (p) => p.submitted && p.answers?.[cup] === revealedBeer
                      );

                      return (
                        <div
                          key={cup}
                          className={`rounded-3xl p-4 sm:p-5 border-2 transition-all ${
                            isRevealed
                              ? 'bg-gradient-to-r from-amber-100 via-yellow-50 to-white border-amber-400 shadow-md animate-pop-reveal'
                              : isCurrentlyRolling
                              ? 'bg-amber-900 text-amber-50 border-amber-400 animate-pulse shadow-xl'
                              : 'bg-white border-amber-200'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-4">
                              <div
                                className={`w-14 h-14 rounded-2xl font-black text-2xl flex items-center justify-center shadow-md shrink-0 ${
                                  isRevealed
                                    ? 'bg-gradient-to-br from-amber-500 to-yellow-500 text-white'
                                    : 'bg-amber-950 text-amber-300'
                                }`}
                              >
                                {cup}
                              </div>

                              <div>
                                <div
                                  className={`text-xs font-extrabold ${
                                    isCurrentlyRolling
                                      ? 'text-amber-300'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  カップ {cup} のビール
                                </div>

                                {isCurrentlyRolling ? (
                                  <div className="text-xl sm:text-2xl font-black text-amber-200 flex items-center gap-2 mt-1">
                                    <span>🥁 ドラムロール中...！！</span>
                                  </div>
                                ) : isRevealed ? (
                                  <div className="text-xl sm:text-2xl font-black text-amber-950 mt-0.5">
                                    🍺 {revealedBeer}
                                  </div>
                                ) : (
                                  <div className="text-base font-bold text-stone-400 mt-0.5">
                                    ？？？ 未発表 ？？？
                                  </div>
                                )}
                              </div>
                            </div>

                            {!isRevealed && !isCurrentlyRolling && (
                              <button
                                disabled={
                                  Boolean(revealingCup) ||
                                  Boolean(activeRollingCup)
                                }
                                onClick={() => handleRevealSingleCup(cup)}
                                className={`px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 shrink-0 ${
                                  prevCupRevealed
                                    ? 'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950 scale-100'
                                    : 'bg-amber-200/70 hover:bg-amber-300 text-amber-900 text-xs'
                                }`}
                              >
                                <Sparkles className="w-5 h-5" />
                                <span>カップ {cup} の正解を発表！</span>
                              </button>
                            )}

                            {isRevealed && (
                              <div className="sm:text-right">
                                <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold text-xs">
                                  正解者: {correctPlayers.length} /{' '}
                                  {
                                    participants.filter((p) => p.submitted)
                                      .length
                                  }{' '}
                                  名
                                </span>
                              </div>
                            )}
                          </div>

                          {isRevealed && (
                            <div className="mt-3 pt-3 border-t border-amber-200/80 flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-amber-800 mr-1">
                                ⭕ 正解した人:
                              </span>
                              {correctPlayers.length === 0 ? (
                                <span className="text-xs font-bold text-stone-500">
                                  なんと正解者ゼロ！難問でした！
                                </span>
                              ) : (
                                correctPlayers.map((cp) => (
                                  <span
                                    key={cp.id}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-extrabold text-xs shadow-sm"
                                  >
                                    {cp.nickname}
                                  </span>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {visibleRevealedCount === TOTAL_CUPS && !activeRollingCup && (
                    <div className="pt-4 border-t-2 border-amber-300 space-y-3">
                      <div className="p-4 rounded-2xl bg-purple-950 text-amber-100 flex items-center justify-between flex-wrap gap-2">
                        <div className="text-sm font-bold">
                          ✨ 注がれていなかった幻のビール：
                          <strong className="text-amber-300 text-base ml-1">
                            {secretAnswersData?.dummyBeer}
                          </strong>
                        </div>
                        <span className="text-xs text-purple-200">
                          全{TOTAL_CUPS}杯の正解が出揃いました！
                        </span>
                      </div>

                      <button
                        onClick={handlePublishFinalRanking}
                        className="w-full py-5 px-6 rounded-3xl bg-gradient-to-r from-yellow-400 via-amber-500 to-orange-500 hover:from-yellow-300 hover:to-amber-400 text-amber-950 font-black text-xl shadow-2xl transition transform hover:scale-[1.01] flex items-center justify-center gap-3"
                      >
                        <Trophy className="w-7 h-7" />
                        <span>最終ランキング＆特別コメントを一斉発表！</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {roomData.status === 'finished' && (
              <div className="bg-amber-50 text-amber-950 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-amber-400 space-y-6">
                <div className="text-center space-y-2">
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-300 text-amber-950 font-black text-xs">
                      <Trophy className="w-4 h-4" />
                      <span>FINAL RANKING & DETAILS</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerGrandFinaleSequence()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-950 hover:bg-stone-800 text-yellow-300 font-black text-xs shadow transition"
                    >
                      <PartyPopper className="w-3.5 h-3.5" />
                      <span>ド派手な結果発表エフェクトをもう一度再生！</span>
                    </button>
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-black text-amber-950">
                    ききビール大会 最終結果！
                  </h2>
                </div>

                <div className="rounded-2xl bg-amber-100/90 border-2 border-amber-300 p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-black text-amber-900 uppercase tracking-wider">
                      🍺 今回の正解ラインナップ（カップ A〜D）
                    </span>
                    {finalRankingInfo.dummyBeer && (
                      <span className="text-xs font-black text-purple-900 bg-purple-200/90 border border-purple-400 px-3 py-1 rounded-full">
                        👻 注がれていなかった幻のビール：
                        {finalRankingInfo.dummyBeer}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    {CUP_LABELS.map((cup) => {
                      const truth =
                        roomData.allTrueAnswers?.[cup] ||
                        secretAnswersData?.trueAnswers?.[cup] ||
                        roomData.revealedAnswers?.[cup];
                      return (
                        <div
                          key={cup}
                          className="bg-white rounded-xl p-2.5 border border-amber-300 flex sm:flex-col items-center sm:items-start gap-2 sm:gap-1 shadow-sm"
                        >
                          <span className="w-7 h-7 rounded-lg bg-amber-500 text-white font-black text-sm flex items-center justify-center shrink-0">
                            {cup}
                          </span>
                          <span className="text-xs font-black text-amber-950 leading-snug">
                            {truth}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3.5">
                  {finalRankingInfo.rankedParticipants.map((p) => {
                    const isFirst = p.rank === 1;
                    const commentObj = !isFirst
                      ? getPersonalizedComment(p)
                      : null;
                    const isExpanded = expandedPlayerId === p.id;
                    const truthMap =
                      roomData.allTrueAnswers ||
                      secretAnswersData?.trueAnswers ||
                      roomData.revealedAnswers ||
                      {};

                    return (
                      <div
                        key={p.id}
                        className={`rounded-3xl border-2 transition overflow-hidden ${
                          isFirst
                            ? 'bg-gradient-to-r from-yellow-200 via-amber-100 to-yellow-50 border-amber-500 shadow-lg'
                            : 'bg-white border-amber-200 shadow-sm'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPlayerId((prev) =>
                              prev === p.id ? null : p.id
                            )
                          }
                          className="w-full text-left p-4 sm:p-5 hover:bg-amber-400/10 transition"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5">
                              <div
                                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shrink-0 shadow ${
                                  isFirst
                                    ? 'bg-gradient-to-br from-yellow-400 to-amber-600 text-white'
                                    : p.rank === 2
                                    ? 'bg-stone-300 text-stone-800'
                                    : p.rank === 3
                                    ? 'bg-amber-700 text-amber-100'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {isFirst ? (
                                  <Crown className="w-7 h-7" />
                                ) : (
                                  `${p.rank}位`
                                )}
                              </div>

                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-lg sm:text-xl text-amber-950">
                                    {p.nickname}
                                  </span>
                                  {isFirst && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-xs font-black">
                                      👑 第1位 マイスター！
                                    </span>
                                  )}
                                  {p.pickedDummy && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-purple-600 text-white text-xs font-extrabold">
                                      ✨ 魔法の舌（幻ビール選択）
                                    </span>
                                  )}
                                </div>
                                {!isFirst && commentObj ? (
                                  <p className="text-xs font-bold text-amber-800 mt-1">
                                    💬 {commentObj.mainComment}
                                  </p>
                                ) : (
                                  <p className="text-xs font-bold text-amber-800 mt-1">
                                    ✨ 黄金に輝く伝説の「神の舌」認定！
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                  {CUP_LABELS.map((cup) => {
                                    const ans = p.answers?.[cup];
                                    const truth = truthMap[cup];
                                    const ok = ans && truth && ans === truth;
                                    const isDummy = ans && dummyBeerSet.has(ans);
                                    return (
                                      <span
                                        key={cup}
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-black border ${
                                          ok
                                            ? 'bg-emerald-500 text-white border-emerald-600'
                                            : isDummy
                                            ? 'bg-purple-600 text-white border-purple-700'
                                            : 'bg-rose-100 text-rose-800 border-rose-300'
                                        }`}
                                      >
                                        {cup}:{ok ? '⭕' : isDummy ? '👻' : '❌'}
                                      </span>
                                    );
                                  })}
                                  <span className="text-[11px] font-extrabold text-amber-700 underline ml-1">
                                    {isExpanded
                                      ? '▲ 個別シートを閉じる'
                                      : '▼ 個別結果＆回答内訳を見る'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="sm:text-right shrink-0">
                              <span className="text-xs font-bold text-amber-700 block">
                                正解数
                              </span>
                              <span className="text-2xl font-black text-amber-950">
                                {TOTAL_CUPS}問中 {p.correctCount}問正解
                              </span>
                            </div>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-4 pb-5 pt-3 bg-amber-50/90 border-t-2 border-amber-200 space-y-3">
                            <div
                              className={`rounded-2xl p-3.5 border text-xs font-bold ${
                                isFirst
                                  ? 'bg-gradient-to-r from-amber-950 to-stone-900 text-yellow-300 border-yellow-400'
                                  : commentObj?.isMagicTongue
                                  ? 'bg-purple-950 text-purple-100 border-purple-400'
                                  : 'bg-white text-amber-900 border-amber-300'
                              }`}
                            >
                              <div className="font-black text-sm mb-0.5">
                                📱 {p.nickname} さんに表示された結果コメント：
                              </div>
                              {isFirst ? (
                                <p>
                                  🎉 第1位！黄金に輝く伝説の「神の舌」認定！違いがわかる最高のビールマイスターです🍻
                                </p>
                              ) : (
                                <>
                                  <p className="font-black text-amber-500">
                                    【{commentObj?.badge}】
                                    {commentObj?.mainComment}
                                  </p>
                                  <p className="opacity-90 mt-0.5">
                                    {commentObj?.subComment}
                                  </p>
                                </>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              {CUP_LABELS.map((cup) => {
                                const ans = p.answers?.[cup];
                                const truth = truthMap[cup];
                                const ok = ans && truth && ans === truth;
                                const isDummy = ans && dummyBeerSet.has(ans);
                                return (
                                  <div
                                    key={cup}
                                    className={`rounded-xl p-2.5 border text-xs ${
                                      ok
                                        ? 'bg-emerald-50 border-emerald-400'
                                        : isDummy
                                        ? 'bg-purple-50 border-purple-400'
                                        : 'bg-rose-50/70 border-rose-300'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between font-black mb-1">
                                      <span>カップ {cup}</span>
                                      <span>
                                        {ok ? '⭕正解' : isDummy ? '👻幻!' : '❌'}
                                      </span>
                                    </div>
                                    <div className="font-extrabold text-amber-950">
                                      予想: {ans || '未回答'}
                                    </div>
                                    {!ok && (
                                      <div className="text-[11px] font-bold text-amber-700 mt-0.5">
                                        正解: {truth}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-amber-200 flex flex-wrap justify-between items-center gap-3">
                  <button
                    onClick={() => {
                      setSetupStep(1);
                      setViewMode('host_setup');
                    }}
                    className="px-5 py-3 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-black text-sm transition shadow"
                  >
                    新しいききビール大会を開く
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {viewMode === 'player' && (
          <div className="max-w-lg mx-auto space-y-6">
            {!roomData ? (
              <div className="bg-amber-50 text-amber-950 rounded-3xl p-7 text-center shadow-2xl border-4 border-amber-300 space-y-4">
                <AlertCircle className="w-12 h-12 text-amber-600 mx-auto" />
                <h2 className="text-xl font-black">
                  ルーム「{roomCode}」を探しています...
                </h2>
                <button
                  onClick={() => setViewMode('home')}
                  className="px-6 py-3 rounded-2xl bg-amber-500 text-amber-950 font-black text-sm"
                >
                  トップ画面へ戻る
                </button>
              </div>
            ) : !currentParticipant ? (
              <div className="bg-amber-50 text-amber-950 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-amber-300 space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center mx-auto shadow-lg">
                    <Beer className="w-9 h-9" />
                  </div>
                  <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold text-xs">
                    ✅ 大会ルームに接続しました！
                  </span>
                  <h2 className="text-2xl font-black">
                    ききビール大会へようこそ！
                  </h2>
                  <p className="text-sm text-amber-800">
                    あなたのニックネームを入力するだけで、すぐに回答を始められます🍺
                  </p>
                </div>

                <form onSubmit={handleRegisterNickname} className="space-y-4">
                  <div>
                    <label className="block text-xs font-extrabold text-amber-800 mb-1.5">
                      あなたのニックネーム
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={nicknameInput}
                      onChange={(e) => setNicknameInput(e.target.value)}
                      placeholder="例：ビール大好きタロウ"
                      className="w-full px-4 py-3.5 rounded-2xl bg-white border-2 border-amber-300 focus:border-amber-600 font-bold text-base text-amber-950 focus:outline-none shadow-inner"
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950 font-black text-lg shadow-xl transition flex items-center justify-center gap-2"
                  >
                    <span>参加してビールを予想する！</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </form>

                <div className="pt-3 border-t border-amber-200 text-center space-y-2">
                  {roomData.hostId === authUser?.uid && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          hostedRoomCodeRef.current = roomCode;
                          setViewMode('host_room');
                        }}
                        className="text-xs font-black text-amber-800 bg-amber-200/80 hover:bg-amber-300 px-3.5 py-1.5 rounded-xl transition"
                      >
                        👑 このルームの司会者管理画面に切り替える（PCリロード時）
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      manualModeSelectedRef.current = true;
                      setSetupStep(1);
                      setViewMode('host_setup');
                    }}
                    className="text-xs font-bold text-amber-700 hover:text-amber-950 underline block mx-auto"
                  >
                    新しく自分が司会者として大会を開く場合はこちら
                  </button>
                </div>
              </div>
            ) : (!currentParticipant.submitted || isEditingSubmitted) &&
              roomData.status === 'waiting' ? (
              <div className="bg-amber-50 text-amber-950 rounded-3xl p-5 sm:p-7 shadow-2xl border-4 border-amber-300 space-y-6">
                <div className="flex items-center justify-between border-b border-amber-200 pb-3">
                  <div>
                    <span className="text-xs font-extrabold text-amber-700">
                      チャレンジャー: {currentParticipant.nickname} さん
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black">
                      {currentParticipant.submitted
                        ? '予想を修正中...'
                        : `${TOTAL_CUPS}杯のビールを予想しよう！`}
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-200 text-amber-900 font-black text-xs">
                    ROOM {roomCode}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-100 border border-amber-300 text-xs text-amber-950 font-bold leading-relaxed">
                  💡 候補は{' '}
                  <strong>{roomData.beers?.length || 5}種類のビール</strong>{' '}
                  ですが、カップ A〜D に注がれているのは{' '}
                  <strong className="text-rose-700 underline">
                    すべて異なる{TOTAL_CUPS}種類だけ
                  </strong>{' '}
                  です！（同じビールを2つのカップで選ぶことはできません）
                </div>

                <div className="space-y-4">
                  {CUP_LABELS.map((cup) => {
                    const currentChoice = playerChoices[cup];
                    const isCupDuplicated =
                      playerDuplicateInfo.duplicateCupSet.has(cup);
                    const duplicatedOtherCups = currentChoice
                      ? CUP_LABELS.filter(
                          (other) =>
                            other !== cup &&
                            playerChoices[other] === currentChoice
                        )
                      : [];

                    return (
                      <div
                        key={cup}
                        className={`rounded-2xl p-4 border-2 shadow-sm space-y-3 transition ${
                          isCupDuplicated
                            ? 'bg-rose-50/90 border-rose-400 ring-2 ring-rose-300/60'
                            : 'bg-white border-amber-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-9 h-9 rounded-xl text-white font-black text-lg flex items-center justify-center shadow ${
                                isCupDuplicated
                                  ? 'bg-gradient-to-br from-rose-500 to-red-600'
                                  : 'bg-gradient-to-br from-amber-400 to-amber-600'
                              }`}
                            >
                              {cup}
                            </span>
                            <span className="font-black text-base">
                              カップ {cup} はどれ？
                            </span>
                          </div>
                          {isCupDuplicated ? (
                            <span className="text-xs font-black text-white bg-rose-600 px-2.5 py-1 rounded-full shadow-sm">
                              ⚠️ カップ{duplicatedOtherCups.join('・')}と重複！
                            </span>
                          ) : currentChoice ? (
                            <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                              選択済み
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-stone-400">
                              未選択
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2">
                          {(roomData.beers || []).map((beerName) => {
                            const isSelected = currentChoice === beerName;
                            const otherCupsUsingThis = CUP_LABELS.filter(
                              (other) =>
                                other !== cup &&
                                playerChoices[other] === beerName
                            );
                            const isConflictSelected =
                              isSelected && otherCupsUsingThis.length > 0;

                            return (
                              <button
                                key={beerName}
                                type="button"
                                onClick={() => {
                                  setPlayerSubmitError('');
                                  setPlayerChoices((prev) => ({
                                    ...prev,
                                    [cup]: beerName,
                                  }));
                                }}
                                className={`w-full text-left px-3.5 py-2.5 rounded-xl border-2 font-bold text-sm transition flex items-center justify-between gap-2 ${
                                  isConflictSelected
                                    ? 'bg-rose-600 border-rose-700 text-white shadow-md'
                                    : isSelected
                                    ? 'bg-amber-500 border-amber-600 text-amber-950 shadow-md'
                                    : otherCupsUsingThis.length > 0
                                    ? 'bg-stone-100/80 border-stone-200 text-stone-500 hover:bg-amber-100/60'
                                    : 'bg-amber-50/50 border-amber-200/80 text-amber-950 hover:bg-amber-100'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                      isConflictSelected
                                        ? 'border-white bg-white text-rose-600'
                                        : isSelected
                                        ? 'border-amber-950 bg-amber-950 text-amber-300'
                                        : 'border-amber-400 bg-white'
                                    }`}
                                  >
                                    {isSelected && '✓'}
                                  </span>
                                  <span>{beerName}</span>
                                </span>

                                {otherCupsUsingThis.length > 0 && (
                                  <span
                                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                      isConflictSelected
                                        ? 'bg-white text-rose-700'
                                        : 'text-amber-800 bg-amber-200/80'
                                    }`}
                                  >
                                    {isConflictSelected
                                      ? `⚠️ ${otherCupsUsingThis.join('・')}と重複`
                                      : `${otherCupsUsingThis.join('・')}で選択中`}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(playerDuplicateInfo.hasDuplicates || playerSubmitError) && (
                  <div className="p-4 rounded-2xl bg-rose-100 border-2 border-rose-500 text-rose-950 text-xs sm:text-sm font-black flex items-start gap-2.5 shadow-md">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {playerDuplicateInfo.hasDuplicates ? (
                        <>
                          <div>
                            ⚠️ 同じビールが複数のカップで選ばれているため提出できません！
                          </div>
                          <div className="text-xs font-bold text-rose-800">
                            重複中：
                            {playerDuplicateInfo.duplicateGroups
                              .map(
                                (g) =>
                                  `「${g.beer}」（カップ${g.cups.join('・')}）`
                              )
                              .join('、')}
                          </div>
                        </>
                      ) : (
                        <div>{playerSubmitError}</div>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    disabled={isSubmittingAnswer}
                    onClick={handleSubmitPlayerAnswers}
                    className={`w-full py-4 px-6 rounded-2xl disabled:opacity-40 font-black text-lg shadow-xl transition ${
                      playerDuplicateInfo.hasDuplicates
                        ? 'bg-rose-200 hover:bg-rose-300 text-rose-900 border-2 border-rose-400'
                        : 'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950'
                    }`}
                  >
                    {isSubmittingAnswer
                      ? '送信中...'
                      : playerDuplicateInfo.hasDuplicates
                      ? '⚠️ 重複している回答を直してください'
                      : currentParticipant.submitted
                      ? '修正した回答で再提出する！'
                      : 'この予想で回答を提出する！'}
                  </button>

                  {currentParticipant.submitted && (
                    <button
                      type="button"
                      onClick={() => setIsEditingSubmitted(false)}
                      className="w-full py-2.5 rounded-xl bg-amber-200/70 hover:bg-amber-200 text-amber-900 font-bold text-xs transition"
                    >
                      修正をやめて回答シートに戻る
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {roomData.status === 'finished' && myFinalResult && (
                  <div className="animate-pop-reveal space-y-4">
                    <div className="bg-amber-950/85 border-2 border-amber-400/50 rounded-2xl p-2.5 flex flex-col gap-2.5 shadow-xl">
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'both', label: '✨ 両方見る' },
                          { id: 'mine', label: '🍺 自分の結果' },
                          {
                            id: 'ranking',
                            label: `🏆 全体順位(${finalRankingInfo.rankedParticipants.length})`,
                          },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPlayerResultTab(tab.id)}
                            className={`py-2 px-2 rounded-xl font-black text-xs transition ${
                              playerResultTab === tab.id
                                ? 'bg-gradient-to-r from-yellow-300 to-amber-400 text-amber-950 shadow'
                                : 'bg-stone-900/80 text-amber-200 hover:bg-stone-800'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          triggerGrandFinaleSequence({
                            isMagicOnly:
                              myFinalResult.rank !== 1 &&
                              myFinalResult.pickedDummy,
                            showConfetti: myFinalResult.rank === 1,
                          })
                        }
                        className="w-full py-2 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-yellow-300 font-black text-xs border border-yellow-300/40 flex items-center justify-center gap-1.5 transition"
                      >
                        <PartyPopper className="w-4 h-4" />
                        <span>
                          🎉 大げさな結果発表エフェクトをもう一度見る！
                        </span>
                      </button>
                    </div>

                    {playerResultTab !== 'ranking' &&
                      (myFinalResult.rank === 1 ? (
                        <div className="relative rounded-3xl p-6 sm:p-8 bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 text-amber-950 shadow-[0_0_60px_rgba(251,191,36,0.75)] border-4 border-yellow-100 overflow-hidden text-center space-y-5">
                          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-yellow-100 to-amber-300 mx-auto flex items-center justify-center shadow-2xl border-4 border-white animate-bounce">
                            <Trophy className="w-14 h-14 text-amber-700" />
                          </div>

                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-amber-950 text-yellow-300 font-black text-xs tracking-widest uppercase shadow">
                              <Crown className="w-4 h-4 text-yellow-300" />
                              <span>CHAMPION OF BEER TASTING</span>
                            </div>
                            <h2 className="text-4xl sm:text-5xl font-black tracking-tight text-amber-950 drop-shadow-sm pt-1">
                              🎉 第 1 位 🎉
                            </h2>
                            <p className="text-lg font-black text-amber-950/90">
                              おめでとうございます、{myFinalResult.nickname}{' '}
                              さん！
                            </p>
                          </div>

                          <div className="bg-white/90 backdrop-blur rounded-2xl p-4 shadow-inner border-2 border-yellow-200">
                            <div className="text-xs font-extrabold text-amber-700">
                              あなたの最終スコア
                            </div>
                            <div className="text-3xl sm:text-4xl font-black text-amber-950 mt-0.5">
                              {TOTAL_CUPS}問中 {myFinalResult.correctCount}問正解！
                            </div>
                          </div>

                          <div className="bg-amber-950/90 text-amber-100 rounded-2xl p-4 text-sm font-bold leading-relaxed shadow-lg border border-yellow-300/40">
                            ✨ 黄金に輝く伝説の「神の舌」認定！ ✨
                            <br />
                            違いがわかる最高のビールマイスターです！勝利の美酒で乾杯しましょう🍻
                          </div>
                        </div>
                      ) : (
                        (() => {
                          const comment = getPersonalizedComment(myFinalResult);
                          return (
                            <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-b from-amber-50 to-amber-100 text-amber-950 shadow-2xl border-4 border-amber-300 text-center space-y-5">
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-300 text-amber-950 font-extrabold text-xs">
                                  <Award className="w-4 h-4" />
                                  <span>あなたの最終結果</span>
                                </span>
                                <div className="text-4xl font-black text-amber-950 pt-1">
                                  第 {myFinalResult.rank} 位
                                </div>
                                <div className="text-xl font-black text-amber-800">
                                  {TOTAL_CUPS}問中 {myFinalResult.correctCount}問正解！
                                </div>
                              </div>

                              {comment && (
                                <div
                                  className={`rounded-2xl p-5 text-left shadow-lg border-2 space-y-2 ${
                                    comment.isMagicTongue
                                      ? 'bg-gradient-to-br from-purple-950 via-indigo-950 to-amber-950 text-amber-50 border-purple-400'
                                      : 'bg-white text-amber-950 border-amber-300'
                                  }`}
                                >
                                  <div
                                    className={`inline-block px-3 py-1 rounded-full text-xs font-black ${
                                      comment.isMagicTongue
                                        ? 'bg-purple-400 text-purple-950'
                                        : 'bg-amber-200 text-amber-900'
                                    }`}
                                  >
                                    {comment.badge}
                                  </div>
                                  <p
                                    className={`text-base sm:text-lg font-black leading-snug ${
                                      comment.isMagicTongue
                                        ? 'text-amber-300'
                                        : 'text-amber-950'
                                    }`}
                                  >
                                    {comment.mainComment}
                                  </p>
                                  <p
                                    className={`text-xs font-bold leading-relaxed ${
                                      comment.isMagicTongue
                                        ? 'text-purple-200'
                                        : 'text-amber-800'
                                    }`}
                                  >
                                    {comment.subComment}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      ))}
                  </div>
                )}

                {(roomData.status !== 'finished' ||
                  playerResultTab !== 'ranking') && (
                  <div className="bg-amber-50 text-amber-950 rounded-3xl p-5 sm:p-6 shadow-2xl border-4 border-amber-300 space-y-4">
                    <div className="flex items-center justify-between border-b border-amber-200 pb-3">
                      <div>
                        <div className="text-xs font-extrabold text-amber-700">
                          {currentParticipant.nickname} さんの回答シート
                        </div>
                        <h3 className="text-lg sm:text-xl font-black">
                          {roomData.status === 'waiting' &&
                            '司会者の正解発表を待っています...'}
                          {roomData.status === 'revealing' &&
                            '🥁 リアルタイム正解発表中！'}
                          {roomData.status === 'finished' &&
                            'あなたの回答と正解一覧'}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        {roomData.status === 'waiting' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPlayerChoices({
                                A: currentParticipant.answers?.A || '',
                                B: currentParticipant.answers?.B || '',
                                C: currentParticipant.answers?.C || '',
                                D: currentParticipant.answers?.D || '',
                              });
                              setPlayerSubmitError('');
                              setIsEditingSubmitted(true);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-xs flex items-center gap-1 shadow transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>回答を修正</span>
                          </button>
                        )}
                        <div className="px-3 py-1.5 rounded-xl bg-amber-200 text-amber-950 font-black text-xs">
                          公開済み: {visibleRevealedCount} / {TOTAL_CUPS}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {CUP_LABELS.map((cup) => {
                        const myAns = currentParticipant.answers?.[cup];
                        const revealedTruth = roomData.revealedAnswers?.[cup];
                        const isRevealed =
                          Boolean(revealedTruth) && activeRollingCup !== cup;
                        const isCorrect = isRevealed && myAns === revealedTruth;
                        const isDummyPick =
                          roomData.status === 'finished' &&
                          Boolean(myAns) &&
                          dummyBeerSet.has(myAns);

                        return (
                          <div
                            key={cup}
                            className={`rounded-2xl p-4 border-2 transition-all ${
                              !isRevealed
                                ? 'bg-white border-amber-200'
                                : isCorrect
                                ? 'bg-emerald-50 border-emerald-400 shadow-md animate-pop-reveal'
                                : 'bg-rose-50/80 border-rose-300 animate-pop-reveal'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <div
                                  className={`w-10 h-10 rounded-xl font-black text-lg flex items-center justify-center shrink-0 shadow ${
                                    !isRevealed
                                      ? 'bg-amber-500 text-white'
                                      : isCorrect
                                      ? 'bg-emerald-500 text-white'
                                      : 'bg-rose-500 text-white'
                                  }`}
                                >
                                  {cup}
                                </div>

                                <div className="space-y-1">
                                  <div className="text-xs font-bold text-amber-800">
                                    あなたの予想:
                                  </div>
                                  <div className="font-black text-sm sm:text-base text-amber-950 flex items-center gap-1.5 flex-wrap">
                                    <span>{myAns || '（未回答）'}</span>
                                    {isDummyPick && (
                                      <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-extrabold">
                                        👻 幻のダミービール！
                                      </span>
                                    )}
                                  </div>

                                  {isRevealed ? (
                                    <div className="pt-1 text-xs sm:text-sm font-extrabold text-amber-900">
                                      👉 正解:{' '}
                                      <span className="underline decoration-amber-500 decoration-2">
                                        {revealedTruth}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="pt-1 text-xs font-bold text-stone-400">
                                      👉 正解: ドキドキ発表待ち...
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="shrink-0">
                                {!isRevealed ? (
                                  <span className="inline-block px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-xs">
                                    待機中
                                  </span>
                                ) : isCorrect ? (
                                  <div className="flex flex-col items-center text-emerald-600">
                                    <CheckCircle2 className="w-8 h-8 fill-emerald-100" />
                                    <span className="text-[11px] font-black">
                                      正解！⭕
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center text-rose-600">
                                    <XCircle className="w-8 h-8 fill-rose-100" />
                                    <span className="text-[11px] font-black">
                                      不正解❌
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {roomData.status === 'finished' &&
                      finalRankingInfo.dummyBeer && (
                        <div className="p-3.5 rounded-2xl bg-purple-100 border border-purple-300 text-purple-950 text-xs font-bold text-center">
                          👻 今回どのカップにも注がれていなかったビールは
                          <strong className="mx-1 text-purple-900 underline">
                            「{finalRankingInfo.dummyBeer}」
                          </strong>
                          でした！
                        </div>
                      )}
                  </div>
                )}

                {roomData.status === 'finished' &&
                  playerResultTab !== 'mine' && (
                    <div className="bg-amber-50 text-amber-950 rounded-3xl p-5 sm:p-6 shadow-2xl border-4 border-amber-400 space-y-4">
                      <div className="flex items-center justify-between border-b border-amber-200 pb-3">
                        <div>
                          <span className="text-xs font-extrabold text-amber-700 flex items-center gap-1">
                            <Trophy className="w-3.5 h-3.5 text-amber-600" />
                            <span>OVERALL RANKING</span>
                          </span>
                          <h3 className="text-lg sm:text-xl font-black">
                            全体の順位＆みんなの回答
                          </h3>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-amber-200 text-amber-900 font-black text-xs">
                          全 {finalRankingInfo.rankedParticipants.length} 名
                        </span>
                      </div>

                      <div className="space-y-3">
                        {finalRankingInfo.rankedParticipants.map((p) => {
                          const isMe = p.id === activeActorId;
                          const isFirst = p.rank === 1;
                          const commentObj = !isFirst
                            ? getPersonalizedComment(p)
                            : null;
                          const isExpanded = expandedPlayerId === p.id;
                          const truthMap =
                            roomData.allTrueAnswers ||
                            roomData.revealedAnswers ||
                            {};

                          return (
                            <div
                              key={p.id}
                              className={`rounded-2xl border-2 transition overflow-hidden ${
                                isMe
                                  ? 'bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 border-amber-500 ring-2 ring-amber-400/60 shadow-md'
                                  : isFirst
                                  ? 'bg-yellow-50 border-amber-400 shadow-sm'
                                  : 'bg-white border-amber-200'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPlayerId((prev) =>
                                    prev === p.id ? null : p.id
                                  )
                                }
                                className="w-full text-left p-3.5 hover:bg-amber-400/10 transition"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 shadow ${
                                        isFirst
                                          ? 'bg-gradient-to-br from-yellow-400 to-amber-600 text-white'
                                          : p.rank === 2
                                          ? 'bg-stone-300 text-stone-800'
                                          : p.rank === 3
                                          ? 'bg-amber-700 text-amber-100'
                                          : 'bg-amber-100 text-amber-900'
                                      }`}
                                    >
                                      {isFirst ? (
                                        <Crown className="w-5 h-5" />
                                      ) : (
                                        `${p.rank}位`
                                      )}
                                    </div>

                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-black text-sm sm:text-base text-amber-950 truncate">
                                          {p.nickname}
                                        </span>
                                        {isMe && (
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                                            あなた
                                          </span>
                                        )}
                                        {p.pickedDummy && (
                                          <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-extrabold">
                                            ✨魔法の舌
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1 mt-1">
                                        {CUP_LABELS.map((cup) => {
                                          const ans = p.answers?.[cup];
                                          const truth = truthMap[cup];
                                          const ok =
                                            ans && truth && ans === truth;
                                          const isDummy =
                                            ans && dummyBeerSet.has(ans);
                                          return (
                                            <span
                                              key={cup}
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                                ok
                                                  ? 'bg-emerald-500 text-white'
                                                  : isDummy
                                                  ? 'bg-purple-600 text-white'
                                                  : 'bg-rose-100 text-rose-800'
                                              }`}
                                            >
                                              {cup}:
                                              {ok ? '⭕' : isDummy ? '👻' : '❌'}
                                            </span>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <div className="text-base sm:text-lg font-black text-amber-950">
                                      {p.correctCount}/{TOTAL_CUPS}問
                                    </div>
                                    <div className="text-[10px] font-extrabold text-amber-700 underline">
                                      {isExpanded ? '▲閉じる' : '▼回答内訳'}
                                    </div>
                                  </div>
                                </div>
                              </button>

                              {isExpanded && (
                                <div className="px-3.5 pb-3.5 pt-2.5 bg-amber-50/90 border-t border-amber-200 space-y-2 text-xs">
                                  {!isFirst && commentObj && (
                                    <div className="p-2.5 rounded-xl bg-white border border-amber-200 font-bold text-amber-900">
                                      💬 {commentObj.mainComment}
                                    </div>
                                  )}
                                  <div className="space-y-1.5">
                                    {CUP_LABELS.map((cup) => {
                                      const ans = p.answers?.[cup];
                                      const truth = truthMap[cup];
                                      const ok = ans && truth && ans === truth;
                                      const isDummy =
                                        ans && dummyBeerSet.has(ans);
                                      return (
                                        <div
                                          key={cup}
                                          className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-amber-200/80"
                                        >
                                          <span className="font-black text-amber-900">
                                            カップ {cup}:{' '}
                                            <span className="text-amber-950">
                                              {ans || '未回答'}
                                            </span>
                                          </span>
                                          <span className="font-black shrink-0 ml-2">
                                            {ok ? (
                                              <span className="text-emerald-600">
                                                ⭕ 正解
                                              </span>
                                            ) : isDummy ? (
                                              <span className="text-purple-700">
                                                👻 幻ビール
                                              </span>
                                            ) : (
                                              <span className="text-rose-600">
                                                ❌
                                              </span>
                                            )}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
