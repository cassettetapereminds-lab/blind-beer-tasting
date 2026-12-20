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
// 基本定数 & バックスラッシュ不使用の安全な文字列・URLヘルパー
// ==========================================
const CUP_LABELS = ['A', 'B', 'C', 'D', 'E'];

const DEFAULT_BEERS = [
  'アサヒ スーパードライ',
  'キリン 一番搾り',
  'サントリー ザ・プレミアム・モルツ',
  'サッポロ 黒ラベル',
  'ヱビスビール',
  'よなよなエール',
];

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
    return `guest_${Date.now().toString(36)}`; } };  // URL文字列だけを安全に抽出（正規表現・バックスラッシュ不使用） const extractHttpUrl = (raw) => { if (!raw \vert{}\vert{} typeof raw !== 'string') return ''; const trimmed = raw.trim(); const httpsIdx = trimmed.indexOf('https://'); const httpIdx = trimmed.indexOf('http://'); const startIdx = httpsIdx !== -1 ? httpsIdx : httpIdx; if (startIdx === -1) { return trimmed.split('#')[0].trim(); } let sub = trimmed.slice(startIdx); const delimiters = [' ', IDEOGRAPHIC_SPACE, '"', "'", '<', '>', NL, CR]; delimiters.forEach((sep) => { const idx = sub.indexOf(sep); if (idx !== -1) { sub = sub.slice(0, idx); } }); return sub.split('#')[0].trim(); };  const detectSandboxUrl = (url) => { if (!url \vert{}\vert{} typeof url !== 'string') return false; const lower = url.toLowerCase(); return ( lower.includes('usercontent.goog') \vert{}\vert{} lower.includes('scf.usercontent') \vert{}\vert{} lower.includes('googleusercontent.com') \vert{}\vert{} lower.includes('sandbox') \vert{}\vert{} lower.includes('about:srcdoc') \vert{}\vert{} lower.startsWith('blob:') \vert{}\vert{} lower.startsWith('data:') ); };  const detectPrivateEditorUrl = (url) => { if (!url \vert{}\vert{} typeof url !== 'string') return false; const lower = url.toLowerCase(); return ( lower.includes('gemini.google.com/app') \vert{}\vert{} (lower.includes('gemini.google.com/u/') && lower.includes('/app')) ); };  const isBarePlatformOrigin = (url) => { try { const parsed = new URL(url); const host = parsed.hostname.toLowerCase(); if ( (host === 'gemini.google.com' \vert{}\vert{} host === 'aistudio.google.com') && (parsed.pathname === '/' \vert{}\vert{} !parsed.pathname) ) { return true; } return false; } catch (e) { return true; } };  const classifyPublicUrl = (rawInput) => { const cleanUrl = extractHttpUrl(rawInput); if (!cleanUrl) { return { status: 'empty', cleanUrl: '', message: '' }; } if (detectSandboxUrl(cleanUrl)) { return { status: 'sandbox', cleanUrl, message: 'プレビュー専用の一時URLのため、外部スマホで読み取ると404エラーになります。公開URLを貼り付けてください。', }; } if (detectPrivateEditorUrl(cleanUrl)) { return { status: 'private', cleanUrl, message: '編集画面URL（/app/）はあなた専用のため外部スマホでは開けません。GitHub Pages等の公開URLをご利用ください。', }; } let parsed = null; try { parsed = new URL(cleanUrl); } catch (e) { return { status: 'invalid', cleanUrl, message: 'https:// から始まる完全なURLを貼り付けてください。', }; } if ( (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') \vert{}\vert{} isBarePlatformOrigin(cleanUrl) ) { return { status: 'invalid', cleanUrl, message: '有効な公開URL（https://...）を貼り付けてください。', }; } return { status: 'valid', cleanUrl, message: '' }; };  const getAutoDetectedPublicUrl = () => { if (typeof window === 'undefined') return ''; const currentCheck = classifyPublicUrl( window.location.href.split('#')[0].split('?')[0] ); if (currentCheck.status === 'valid') { return currentCheck.cleanUrl; } if (typeof document !== 'undefined' && document.referrer) { const refCheck = classifyPublicUrl(document.referrer); if (refCheck.status === 'valid') { return refCheck.cleanUrl; } } return ''; };  // Firebase設定テキスト（const firebaseConfig = { ... }）からの安全な値抽出 const extractConfigField = (text, fieldName) => { if (!text \vert{}\vert{} typeof text !== 'string') return ''; const idx = text.indexOf(fieldName); if (idx === -1) return ''; const afterKey = text.slice(idx + fieldName.length); const colonIdx = afterKey.indexOf(':'); if (colonIdx === -1) return ''; const afterColon = afterKey.slice(colonIdx + 1).trim(); const quoteChar = afterColon[0]; if (quoteChar !== '"' && quoteChar !== "'") return ''; const endQuoteIdx = afterColon.indexOf(quoteChar, 1); if (endQuoteIdx === -1) return ''; return afterColon.slice(1, endQuoteIdx).trim(); };  const parsePastedFirebaseConfig = (rawText) => { const apiKey = extractConfigField(rawText, 'apiKey'); const projectId = extractConfigField(rawText, 'projectId'); const authDomain = extractConfigField(rawText, 'authDomain') \vert{}\vert{} (projectId ? `${projectId}.firebaseapp.com` : '');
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
    if (cfg.authDomain && cfg.authDomain !== `${cfg.projectId}.firebaseapp.com`) { compact.d = cfg.authDomain; } return btoa(JSON.stringify(compact)) .split('+') .join('-') .split('/') .join('_') .split('=') .join(''); } catch (e) { return ''; } };  const decodeFirebaseCfgParam = (encoded) => { if (!encoded \vert{}\vert{} typeof encoded !== 'string') return null; try { let b64 = encoded.trim().split('-').join('+').split('_').join('/'); while (b64.length \% 4 !== 0) { b64 += '='; } const parsed = JSON.parse(atob(b64)); if (!parsed \vert{}\vert{} !parsed.k \vert{}\vert{} !parsed.p) return null; const cfg = { apiKey: parsed.k, projectId: parsed.p, authDomain: parsed.d \vert{}\vert{} `${parsed.p}.firebaseapp.com`,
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

// 起動時のFirebase設定解決（環境注入 -> URLパラメータ -> localStorage の順）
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
// Web Audio API ゴージャス・サウンドエンジン & 同期イベント管理
// ==========================================
let sharedAudioCtx = null;
let sharedNoiseBuffer = null;
let sharedMasterBus = null;

const getSharedAudioContext = () => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioContextClass();
    sharedNoiseBuffer = null;
    sharedMasterBus = null;
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

// スマホ（iOS Safari / Android Chrome）の自動再生ブロックを初回タップ時に解除する
const unlockAudioContext = () => {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch (e) {
    // ignore
  }
};

// 発表イベントの再生済みフラグ管理（スリープ復帰・一時切断でも二重再生や不発を防ぐ）
const hasPlayedRoomEvent = (rCode, eventKey) => {
  if (!rCode || !eventKey || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(`beer_ev_${rCode}_${eventKey}`) === '1';
  } catch (e) {
    return false;
  }
};

const markPlayedRoomEvent = (rCode, eventKey) => {
  if (!rCode || !eventKey || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`beer_ev_${rCode}_${eventKey}`, '1');
  } catch (e) {
    // ignore
  }
};

// 音割れを防ぎつつ迫力とホール残響を出すマスターバス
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

  // ホールのような広がりを作るエコーセンド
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

// スネアやシンバル用のホワイトノイズバッファ生成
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

// 豪華な金管ブラス音（デチューン2重オシレーター＋ブラスフィルターエンベロープ）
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
    if (idx === 1) {
      osc.onended = () => {
        try {
          filter.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
    }
  });

  filter.connect(gain);
  gain.connect(bus.dry);
  gain.connect(bus.reverb);
};

// キラキラ輝くベル・グロッケンシュピール音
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
  oscMain.onended = () => {
    try {
      overtoneGain.disconnect();
      gain.disconnect();
    } catch (e) {}
  };
};

// リアルなスネアドラム音（スナッピーノイズ＋胴鳴り）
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
  noiseSrc.onended = () => {
    try {
      bandpass.disconnect();
      noiseGain.disconnect();
    } catch (e) {}
  };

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
  bodyOsc.onended = () => {
    try {
      bodyGain.disconnect();
    } catch (e) {}
  };
};

// 重厚なオーケストラ・ティンパニ／バスドラム音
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
  osc.onended = () => {
    try {
      gain.disconnect();
    } catch (e) {}
  };
};

// 華やかなシンバルクラッシュ音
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
  noiseSrc.onended = () => {
    try {
      highpass.disconnect();
      shimmerFilter.disconnect();
      gain.disconnect();
    } catch (e) {}
  };
};

const playSoundEffect = (type, enabled = true) => {
  if (!enabled) return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const bus = getMasterAudioBus(ctx);
    const now = ctx.currentTime;

    if (type === 'drumroll') {
      const rollDuration = 1.26;
      const hits = 34;
      for (let i = 0; i < hits; i++) {
        const progress = i / hits;
        const t = now + progress * rollDuration;
        const vel = 0.05 + Math.pow(progress, 1.7) * 0.26;
        triggerSnareHit(ctx, bus, t, vel);
        if (i % 6 === 0) {
          triggerTimpaniHit(ctx, bus, 87.31 + progress * 22, t, 0.22, 0.14 + progress * 0.16);
        }
      }
      const hitT = now + 1.28;
      triggerCymbalCrash(ctx, bus, hitT, 1.1, 0.2);
      triggerTimpaniHit(ctx, bus, 130.81, hitT, 0.55, 0.36);
      [261.63, 329.63, 392.0, 523.25, 659.25].forEach((freq) => {
        triggerBrassVoice(ctx, bus, freq, hitT, 0.45, 0.11);
      });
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
          osc.onended = () => {
            try {
              filter.disconnect();
              gain.disconnect();
            } catch (e) {}
          };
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

      const rollStart = 1.08;
      const rollLen = 1.52;
      const rollSteps = 44;
      for (let i = 0; i < rollSteps; i++) {
        const p = i / rollSteps;
        const t = now + rollStart + p * rollLen;
        triggerSnareHit(ctx, bus, t, 0.06 + Math.pow(p, 1.5) * 0.28);
        if (i % 4 === 0) {
          triggerTimpaniHit(ctx, bus, 98.0 + p * 32, t, 0.22, 0.16 + p * 0.22);
        }
      }

      [196.0, 293.66, 392.0].forEach((baseF) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(baseF, now + rollStart);
        osc.frequency.exponentialRampToValueAtTime(baseF * 1.5, now + rollStart + rollLen);
        gain.gain.setValueAtTime(0.0001, now + rollStart);
        gain.gain.exponentialRampToValueAtTime(0.09, now + rollStart + rollLen - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + rollStart + rollLen + 0.05);
        osc.connect(gain);
        gain.connect(bus.reverb);
        osc.start(now + rollStart);
        osc.stop(now + rollStart + rollLen + 0.06);
        osc.onended = () => {
          try {
            gain.disconnect();
          } catch (e) {}
        };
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
        osc.onended = () => {
          try {
            gain.disconnect();
          } catch (e) {}
        };
      });
    }
  } catch (err) {
    // 自動再生制限時は無視
  }
};

// ==========================================
// 背景泡＆ド派手エフェクトコンポーネント群（React.memo & GPU最適化済み）
// ==========================================
const BeerBubblesBackground = React.memo(({ paused = false }) => {
  const bubbles = useMemo(
    () =>
      Array.from({ length: 20 }).map((_, i) => ({
        id: i,
        left: `${(i * 19 + 7) \% 96}\%`, size: 6 + (i \% 5) * 5, duration: 6 + (i \% 6) * 2.2, delay: (i \% 7) * 0.9, })), [] );  if (paused) return null;  return ( <div className="fixed inset-0 pointer-events-none overflow-hidden z-0"> {bubbles.map((b) => ( <div key={b.id} className="absolute bottom-[-30px] rounded-full bg-amber-200/30 border border-amber-100/40" style={{ left: b.left, width: `${b.size}px`,
            height: `${b.size}px`, animation: `riseBubble ${b.duration}s infinite ease-in`,
            animationDelay: `${b.delay}s`, }} /> ))} </div> ); });  const VictoryConfetti = React.memo(({ fading = false }) => { const pieces = useMemo(() => { const isMobile = typeof window !== 'undefined' && window.innerWidth < 640; const count = isMobile ? 56 : 100; const colors = [ '#FFD700', '#F59E0B', '#FEF08A', '#FFFFFF', '#FB7185', '#38BDF8', '#A855F7', '#34D399', ]; const emojis = ['🍺', '🍻', '👑', '✨', '🎉']; return Array.from({ length: count }).map((_, i) => ({ id: i, isEmoji: i \% 8 === 0, emoji: emojis[i \% emojis.length], left: `${(i * 13.7) % 100}%`,
      color: colors[i % colors.length],
      size: 9 + (i % 6) * 3,
      duration: 2.2 + (i % 5) * 0.65,
      delay: (i % 12) * 0.2,
      rotate: (i * 45) % 360,
    }));
  }, []);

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
            boxShadow: `0 0 30px ${fw.color}, inset 0 0 25px${fw.color}`,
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
              width: `${p.size}px`, height: `${p.size * 1.7}px`,
              backgroundColor: p.color,
              transform: `rotate(${p.rotate}deg)`, animation: `fallConfetti ${p.duration}s infinite linear`,
              animationDelay: `${p.delay}s`,
            }}
          />
        )
      )}
    </div>
  );
});

const GoldenSunburst = ({
  colorClass = 'from-yellow-300/35 via-amber-400/10 to-transparent',
}) => (
  <div className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0">
    <div
      className="w-[145vmax] h-[145vmax] rounded-full opacity-75"
      style={{
        willChange: 'transform',
        background:
          'repeating-conic-gradient(from 0deg, rgba(253, 224, 71, 0.26) 0deg 12deg, transparent 12deg 24deg)',
        animation: 'spinSlow 18s linear infinite',
      }}
    />
    <div
      className={`absolute w-[85vmin] h-[85vmin] rounded-full bg-radial ${colorClass} blur-2xl animate-pulse`}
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 sm:backdrop-blur-md overflow-hidden"
    >
      {phase === 'revealed' && (
        <div
          className="fixed inset-0 pointer-events-none bg-amber-200"
          style={{ animation: 'flashBang 0.65s ease-out forwards' }}
        />
      )}

      <div
        className="fixed w-[145vmax] h-[145vmax] pointer-events-none opacity-45"
        style={{
          willChange: 'transform',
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
              className={`rounded-3xl p-5 border-4 shadow-2xl ${ isCorrect ? 'bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600 border-emerald-200 text-white' : 'bg-gradient-to-br from-rose-700 via-red-700 to-stone-900 border-rose-300 text-rose-50' }`} style={{ animation: isCorrect ? 'stampSlam 0.5s cubic-bezier(0.18, 1.4, 0.36, 1) forwards' : 'shakeHard 0.25s 2', }} > <div className="text-5xl sm:text-6xl font-black mb-1 drop-shadow-md"> {isCorrect ? '⭕ 大正解！！' : '❌ 残念っ！！'} </div> <div className="text-sm sm:text-base font-extrabold opacity-95"> {isCorrect ? 'キターーー！！鳥肌モノの「神の舌」です！！✨' : `あなたの予想「${myGuess || '未回答'}」…くぅ〜惜しい！！`}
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
// 順位計算と一言コメント生成ロジック
// ==========================================
const calculateRankingsAndResults = (
  participants,
  correctBeersByCup,
  allSixBeers
) => {
  const pouredSet = new Set(Object.values(correctBeersByCup || {}));
  const dummyBeer =
    (allSixBeers || []).find((beer) => !pouredSet.has(beer)) || null;

  const scoredList = participants
    .filter((p) => p.submitted)
    .map((p) => {
      let correctCount = 0;
      const pickedDummyCups = [];

      CUP_LABELS.forEach((cup) => {
        const ans = p.answers?.[cup];
        const truth = correctBeersByCup?.[cup];
        if (ans && truth && ans === truth) {
          correctCount += 1;
        }
        if (dummyBeer && ans === dummyBeer) {
          pickedDummyCups.push(cup);
        }
      });

      return {
        ...p,
        correctCount,
        pickedDummy: pickedDummyCups.length > 0,
        pickedDummyCups,
        dummyBeerName: dummyBeer,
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
    dummyBeer,
  };
};

const getPersonalizedComment = (playerResult) => {
  if (!playerResult) return null;

  if (playerResult.pickedDummy && playerResult.dummyBeerName) {
    return {
      isMagicTongue: true,
      badge: '✨ 幻のテイスター賞 ✨',
      mainComment: `飲んでもいないビールの味を感じるなんて魔法の舌ですね！（選んだ幻のビール：${playerResult.dummyBeerName}）`, subComment: `カップ${playerResult.pickedDummyCups.join(
        '・'
      )}には実は注がれていなかった1本でした！想像力とビール愛が豊かすぎます🍺`,
    };
  }

  const score = playerResult.correctCount;
  if (score >= 4) {
    return {
      isMagicTongue: false,
      badge: '🥈 惜しい！準マイスター級',
      mainComment: 'あと一歩！ビールの泡のように儚い1問差でした！',
      subComment:
        '幻のダミービールも見事に回避！ほぼプロ級の利きビール力です！',
    };
  }
  if (score === 3) {
    return {
      isMagicTongue: false,
      badge: '🍺 名ソムリエの風格',
      mainComment:
        '半分以上ピタリ！ほろ酔い加減がちょうどいい名回答っぷりです！',
      subComment:
        '注がれていないダミービールにも惑わされない堅実な舌をお持ちです！',
    };
  }
  if (score === 2) {
    return {
      isMagicTongue: false,
      badge: '🥂 エンジョイ乾杯賞',
      mainComment:
        '2問正解！酔いが回るほどビールが美味しくなるタイプですね！',
      subComment:
        'ダミービールはしっかり見抜きました！もう1杯飲んでリベンジしましょう！',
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

const GrandFinaleOverlay = ({
  stage,
  isHostView,
  myResult,
  topWinners,
  dummyBeer,
  onComplete,
}) => {
  if (!stage || stage === 'idle' || stage === 'done') return null;

  const isFirst = !isHostView && myResult?.rank === 1;
  const isMagic = !isHostView && !isFirst && myResult?.pickedDummy;
  const commentObj =
    !isHostView && myResult && !isFirst
      ? getPersonalizedComment(myResult)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 sm:backdrop-blur-lg overflow-hidden">
      {stage === 'climax' && (
        <>
          <div
            className="fixed inset-0 pointer-events-none bg-yellow-200 z-50"
            style={{ animation: 'flashBang 0.85s ease-out forwards' }}
          />
          <GoldenSunburst
            colorClass={
              isMagic
                ? 'from-purple-500/45 via-fuchsia-500/20 to-transparent'
                : 'from-yellow-300/45 via-amber-500/20 to-transparent'
            }
          />
        </>
      )}

      {stage === 'intro' && (
        <div
          className="relative z-10 text-center space-y-6 max-w-xl px-4"
          style={{ animation: 'slamDown 0.45s ease-out forwards' }}
        >
          <div className="inline-block px-5 py-2 rounded-full bg-rose-600 text-white font-black text-sm tracking-widest uppercase shadow-[0_0_30px_rgba(225,29,72,0.8)] animate-pulse">
            ⚡ ALL 5 CUPS REVEALED ⚡
          </div>
          <h2 className="text-4xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-yellow-200 to-amber-500 leading-tight drop-shadow">
            全5杯の正解発表が終了！！
          </h2>
          <p className="text-xl sm:text-2xl font-black text-amber-300">
            これより…運命の最終順位を発表します！！
          </p>
        </div>
      )}

      {stage === 'drumroll' && (
        <div
          className="relative z-10 text-center space-y-6 max-w-xl px-4"
          style={{ animation: 'shakeHard 0.13s infinite' }}
        >
          <div className="text-7xl sm:text-8xl">🥁🍻🥁</div>
          <h2 className="text-3xl sm:text-5xl font-black text-yellow-300 drop-shadow-[0_0_25px_rgba(253,224,71,0.9)] leading-tight">
            {isHostView
              ? '栄光の「初代ビール王」に輝くのは……！？'
              : `${myResult?.nickname \vert{}\vert{} 'あなた'} さんの最終順位は……！？`} </h2> <div className="text-lg sm:text-2xl font-black text-white tracking-[0.3em] animate-pulse"> ドドドドドドドドド……！！ </div> </div> )}  {stage === 'climax' && ( <div className="relative z-40 w-full max-w-xl text-center" style={{ animation: 'slamDown 0.55s cubic-bezier(0.18, 1.35, 0.36, 1) forwards', }} > {isHostView ? ( <div className="rounded-3xl p-7 sm:p-9 bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 text-amber-950 border-4 border-white shadow-[0_0_100px_rgba(251,191,36,0.95)] space-y-5"> <div className="w-24 h-24 mx-auto rounded-full bg-white flex items-center justify-center shadow-2xl border-4 border-yellow-300 animate-bounce"> <Crown className="w-14 h-14 text-amber-600 fill-amber-400" /> </div> <div className="text-sm font-black tracking-widest uppercase bg-amber-950 text-yellow-300 inline-block px-4 py-1 rounded-full"> 🏆 GRAND CHAMPION 🏆 </div> <h2 className="text-3xl sm:text-5xl font-black text-amber-950 leading-tight"> 栄光の第1位は… <br /> {topWinners.map((w) => `「${w.nickname}」`).join(' ＆ ')} さん！！
              </h2>
              <div className="text-2xl font-black bg-white/90 rounded-2xl py-3 px-4 shadow-inner">
                驚異の 5問中 {topWinners[0]?.correctCount ?? 0}問正解！！🍻
              </div>
              {dummyBeer && (
                <div className="text-xs sm:text-sm font-black bg-purple-950 text-purple-100 rounded-xl p-3 border border-purple-400">
                  👻 注がれていなかった幻のダミービール：「{dummyBeer}」
                </div>
              )}
              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-amber-950 hover:bg-stone-900 text-yellow-300 font-black text-lg shadow-xl transition"
              >
                全体ランキング一覧へ進む 🎉
              </button>
            </div>
          ) : isFirst ? (
            <div className="rounded-3xl p-7 sm:p-9 bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 text-amber-950 border-4 border-white shadow-[0_0_120px_rgba(253,224,71,1)] space-y-5">
              <div className="flex justify-center items-center gap-3">
                <Star className="w-10 h-10 text-white fill-white animate-spin" />
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-white to-yellow-200 flex items-center justify-center shadow-2xl border-4 border-amber-500 animate-bounce">
                  <Trophy className="w-16 h-16 text-amber-600 fill-amber-400" />
                </div>
                <Star className="w-10 h-10 text-white fill-white animate-spin" />
              </div>

              <div className="inline-block px-5 py-1.5 rounded-full bg-amber-950 text-yellow-300 font-black text-xs sm:text-sm tracking-widest shadow-lg">
                👑 LEGENDARY BEER GOD 👑
              </div>

              <h2 className="text-5xl sm:text-6xl font-black text-amber-950 tracking-tight drop-shadow">
                祝・第 1 位！！
              </h2>

              <div className="bg-white/95 rounded-2xl p-4 border-2 border-yellow-300 shadow-inner">
                <div className="text-xs font-black text-amber-700">
                  圧倒的じゃないか…！！
                </div>
                <div className="text-3xl sm:text-4xl font-black text-amber-950 mt-1">
                  5問中 {myResult.correctCount}問 大正解！！
                </div>
              </div>

              <p className="text-sm sm:text-base font-black bg-amber-950 text-yellow-200 rounded-2xl p-4 leading-relaxed shadow-lg">
                🎉 会場がどよめく「伝説の神の舌」降臨！！ 🎉
                <br />
                今夜の主役は間違いなくあなたです！胸を張って勝利の美酒を飲み干してください🍻✨
              </p>

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-amber-950 hover:bg-stone-900 text-yellow-300 font-black text-lg shadow-2xl transition"
              >
                結果シートをじっくり見る 👑
              </button>
            </div>
          ) : isMagic ? (
            <div className="rounded-3xl p-7 sm:p-9 bg-gradient-to-b from-purple-900 via-indigo-950 to-stone-950 text-amber-50 border-4 border-purple-300 shadow-[0_0_100px_rgba(192,132,252,0.95)] space-y-5">
              <div className="w-24 h-24 mx-auto rounded-full bg-purple-500/30 border-4 border-purple-300 flex items-center justify-center text-5xl shadow-[0_0_40px_rgba(192,132,252,0.8)] animate-bounce">
                🔮
              </div>

              <div className="inline-block px-4 py-1 rounded-full bg-purple-300 text-purple-950 font-black text-xs sm:text-sm tracking-widest">
                ✨ SPECIAL HIDDEN AWARD ✨
              </div>

              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-black text-white">
                  第 {myResult.rank} 位（{myResult.correctCount}問正解）
                </div>
                <div className="text-xl sm:text-2xl font-black text-purple-300">
                  しかし…奇跡が起きました！！
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-purple-950/90 border-2 border-amber-300 text-left space-y-2 shadow-xl">
                <div className="text-xs font-black text-amber-300">
                  👻 特別称号『幻のテイスター』授与！！
                </div>
                <p className="text-lg sm:text-xl font-black text-yellow-300 leading-snug">
                  {commentObj?.mainComment}
                </p>
                <p className="text-xs font-bold text-purple-200 leading-relaxed">
                  {commentObj?.subComment}
                </p>
              </div>

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-400 to-amber-300 hover:from-purple-300 hover:to-amber-200 text-purple-950 font-black text-lg shadow-xl transition"
              >
                結果シートを確認する ✨
              </button>
            </div>
          ) : (
            <div className="rounded-3xl p-7 sm:p-8 bg-gradient-to-b from-amber-50 via-amber-100 to-amber-200 text-amber-950 border-4 border-amber-400 shadow-[0_0_80px_rgba(245,158,11,0.7)] space-y-5">
              <div className="text-6xl">🍻</div>
              <div className="inline-block px-4 py-1 rounded-full bg-amber-950 text-amber-300 font-black text-xs tracking-widest">
                FINAL RESULT
              </div>

              <div
                className="py-3 px-6 rounded-2xl bg-white border-4 border-amber-500 shadow-lg inline-block"
                style={{
                  animation:
                    'stampSlam 0.5s cubic-bezier(0.18, 1.4, 0.36, 1) forwards',
                }}
              >
                <div className="text-4xl sm:text-5xl font-black text-amber-950">
                  第 {myResult?.rank ?? '-'} 位！！
                </div>
                <div className="text-lg font-black text-amber-700 mt-1">
                  5問中 {myResult?.correctCount ?? 0}問正解！
                </div>
              </div>

              {commentObj && (
                <div className="rounded-2xl p-4 bg-amber-950 text-amber-50 border-2 border-amber-400 text-left space-y-1.5 shadow-lg">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-xs">
                    {commentObj.badge}
                  </span>
                  <p className="text-base sm:text-lg font-black text-yellow-300 leading-snug">
                    {commentObj.mainComment}
                  </p>
                  <p className="text-xs text-amber-200/90 font-bold">
                    {commentObj.subComment}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onComplete}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-600 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-amber-950 font-black text-lg shadow-xl transition"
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
  // GitHub Pages等でTailwindビルド設定が未構成でも自動的にデザインを適用するフォールバック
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

  // Firebase インスタンス管理（プレビュー環境でも外部GitHub Pages環境でも動作）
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
          : `beer_app_${activeFirebaseConfig.projectId}`; const existing = getApps().find((a) => a.name === appName); const fbApp = existing ? existing : appName === '[DEFAULT]' ? getApps().length > 0 ? getApp() : initializeApp(activeFirebaseConfig) : initializeApp(activeFirebaseConfig, appName); return { auth: getAuth(fbApp), db: getFirestore(fbApp), }; } catch (err) { console.error('Firebase init error:', err); return null; } }, [activeFirebaseConfig, initialFb.source]);  const db = firebaseServices?.db \vert{}\vert{} null; const auth = firebaseServices?.auth \vert{}\vert{} null;  const [authUser, setAuthUser] = useState(null); const [authLoading, setAuthLoading] = useState(Boolean(activeFirebaseConfig)); const [soundEnabled, setSoundEnabled] = useState(true); const [viewMode, setViewMode] = useState('home');  const [activeActorId, setActiveActorId] = useState(''); const [simulatedProfiles, setSimulatedProfiles] = useState([]); const [showSimBar, setShowSimBar] = useState(false);  const [roomCode, setRoomCode] = useState(''); const [roomData, setRoomData] = useState(null); const [secretAnswersData, setSecretAnswersData] = useState(null); const [participants, setParticipants] = useState([]);  const [toastMsg, setToastMsg] = useState(null);  const [setupStep, setSetupStep] = useState(1); const [sixBeers, setSixBeers] = useState([...DEFAULT_BEERS]); const [hostCupSelections, setHostCupSelections] = useState({ A: DEFAULT_BEERS[0], B: DEFAULT_BEERS[1], C: DEFAULT_BEERS[2], D: DEFAULT_BEERS[3], E: DEFAULT_BEERS[4], }); const [isCreatingRoom, setIsCreatingRoom] = useState(false);  const [isSandboxEnv, setIsSandboxEnv] = useState(false); const [baseUrlInput, setBaseUrlInput] = useState(() => getAutoDetectedPublicUrl() ); const [copiedType, setCopiedType] = useState(''); const [showUrlConfig, setShowUrlConfig] = useState(false); const [showQrZoomModal, setShowQrZoomModal] = useState(false);  // 司会者PCでF5リロードしても同じタブとして認識できるよう sessionStorage に保持 const tabSessionIdRef = useRef( (() => { try { const key = 'beer_party_tab_session_id_v1'; const saved = window.sessionStorage.getItem(key); if (saved) return saved; const created = `tab_${Date.now().toString(36)}_${Math.random() .toString(36) .slice(2, 7)}`; window.sessionStorage.setItem(key, created); return created; } catch (e) { return `tab_${Date.now().toString(36)}_${Math.random() .toString(36) .slice(2, 7)}`; } })() ); const hostedRoomCodeRef = useRef('');  // 画面のどこかを最初の一回タップした瞬間にスマホのWeb Audioロックを解除する useEffect(() => { const handleFirstInteraction = () => unlockAudioContext(); window.addEventListener('pointerdown', handleFirstInteraction, { once: true, passive: true, }); window.addEventListener('touchend', handleFirstInteraction, { once: true, passive: true, }); window.addEventListener('keydown', handleFirstInteraction, { once: true }); return () => { window.removeEventListener('pointerdown', handleFirstInteraction); window.removeEventListener('touchend', handleFirstInteraction); window.removeEventListener('keydown', handleFirstInteraction); }; }, []);  const [initialRoutingLoading, setInitialRoutingLoading] = useState( Boolean(activeFirebaseConfig) ); const [activeRoomMeta, setActiveRoomMeta] = useState(null); const manualModeSelectedRef = useRef(false); const hasAutoRoutedRef = useRef(false); const viewModeRef = useRef(viewMode); useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);  const [revealingCup, setRevealingCup] = useState(null); const [cupCutIn, setCupCutIn] = useState(null); const [finaleStage, setFinaleStage] = useState('idle'); const finaleTimersRef = useRef([]);  const [confettiPhase, setConfettiPhase] = useState('hidden'); const confettiTimersRef = useRef([]);  const [expandedPlayerId, setExpandedPlayerId] = useState(null); const [playerResultTab, setPlayerResultTab] = useState('both');  const [nicknameInput, setNicknameInput] = useState(''); const [playerChoices, setPlayerChoices] = useState({ A: '', B: '', C: '', D: '', E: '', }); const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false); const [isEditingSubmitted, setIsEditingSubmitted] = useState(false); const [playerSubmitError, setPlayerSubmitError] = useState('');  // 回答者の重複選択チェック（同じビールを複数カップで選んでいないか） const playerDuplicateInfo = useMemo(() => { const beerToCups = {}; CUP_LABELS.forEach((cup) => { const beer = playerChoices[cup]; if (beer) { if (!beerToCups[beer]) { beerToCups[beer] = []; } beerToCups[beer].push(cup); } });  const duplicateGroups = Object.entries(beerToCups) .filter(([, cups]) => cups.length > 1) .map(([beer, cups]) => ({ beer, cups }));  const duplicateCupSet = new Set(); duplicateGroups.forEach(({ cups }) => { cups.forEach((c) => duplicateCupSet.add(c)); });  return { hasDuplicates: duplicateGroups.length > 0, duplicateGroups, duplicateCupSet, }; }, [playerChoices]);  const prevRevealedCountRef = useRef(0); const prevRevealedMapRef = useRef({}); const lastProcessedRevealIdRef = useRef(null); const isInitialSnapshotRef = useRef(true); const revealTimerRef = useRef(null); const prevStatusRef = useRef(''); const soundEnabledRef = useRef(soundEnabled); useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);  const startConfettiWithFadeOut = (holdMs = 3400, fadeMs = 2200) => { confettiTimersRef.current.forEach((t) => clearTimeout(t)); confettiTimersRef.current = []; setConfettiPhase('active');  const tFade = setTimeout(() => { setConfettiPhase('fading'); }, holdMs);  const tHide = setTimeout(() => { setConfettiPhase('hidden'); }, holdMs + fadeMs);  confettiTimersRef.current = [tFade, tHide]; };  const fadeOutConfettiSoon = () => { setConfettiPhase((current) => { if (current === 'hidden') return 'hidden'; confettiTimersRef.current.forEach((t) => clearTimeout(t)); const tFade = setTimeout(() => { setConfettiPhase('fading'); }, 400); const tHide = setTimeout(() => { setConfettiPhase('hidden'); }, 2600); confettiTimersRef.current = [tFade, tHide]; return current; }); };  // カップ発表カットインのシーケンス（revealIdで厳密に世代管理し連続発表での競合を防止） const startCupRevealSequence = (cupLabel, beerName, revealId) => { if (!cupLabel \vert{}\vert{} !beerName) return; const effectiveId = revealId \vert{}\vert{} `${cupLabel}_${beerName}`; if (lastProcessedRevealIdRef.current === effectiveId) return; lastProcessedRevealIdRef.current = effectiveId;  if (revealTimerRef.current) { clearTimeout(revealTimerRef.current); revealTimerRef.current = null; }  setCupCutIn({ phase: 'rolling', cupLabel, beerName, revealId: effectiveId, }); playSoundEffect('drumroll', soundEnabledRef.current);  revealTimerRef.current = setTimeout(() => { setCupCutIn((prev) => { if (!prev \vert{}\vert{} prev.revealId !== effectiveId) return prev; return { ...prev, phase: 'revealed', cupLabel, beerName, }; }); setRevealingCup((prevCup) => (prevCup === cupLabel ? null : prevCup)); revealTimerRef.current = null; }, 1350); };  useEffect(() => { if (!cupCutIn \vert{}\vert{} cupCutIn.phase !== 'rolling') return; const targetId = cupCutIn.revealId; const safetyTimer = setTimeout(() => { setCupCutIn((prev) => { if (!prev \vert{}\vert{} prev.phase !== 'rolling' \vert{}\vert{} prev.revealId !== targetId) { return prev; } const resolvedBeer = prev.beerName \vert{}\vert{} roomData?.revealedAnswers?.[prev.cupLabel] \vert{}\vert{} ''; return resolvedBeer ? { ...prev, phase: 'revealed', beerName: resolvedBeer } : null; }); setRevealingCup(null); }, 2400); return () => clearTimeout(safetyTimer); }, [cupCutIn, roomData]);  const triggerGrandFinaleSequence = (options = {}) => { finaleTimersRef.current.forEach((t) => clearTimeout(t)); finaleTimersRef.current = []; if (revealTimerRef.current) { clearTimeout(revealTimerRef.current); revealTimerRef.current = null; }  setCupCutIn(null); setRevealingCup(null); setFinaleStage('intro'); playSoundEffect('suspense', soundEnabledRef.current);  const t1 = setTimeout(() => { setFinaleStage('drumroll'); }, 1100);  const t2 = setTimeout(() => { setFinaleStage('climax'); if (options.isMagicOnly) { playSoundEffect('magic', soundEnabledRef.current); } else { playSoundEffect('fanfare', soundEnabledRef.current); if (options.showConfetti !== false) { startConfettiWithFadeOut(3500, 2200); } } }, 2650);  finaleTimersRef.current = [t1, t2]; };  useEffect(() => { return () => { finaleTimersRef.current.forEach((t) => clearTimeout(t)); confettiTimersRef.current.forEach((t) => clearTimeout(t)); if (revealTimerRef.current) clearTimeout(revealTimerRef.current); }; }, []);  const showToast = (text, type = 'info') => { setToastMsg({ text, type }); setTimeout(() => { setToastMsg((prev) => (prev?.text === text ? null : prev)); }, 3500); };  // Firebase 認証初期化（匿名認証が未有効な外部FirebaseでもテストモードFirestoreへフォールバック接続可能） useEffect(() => { if (!auth) { setAuthLoading(false); setInitialRoutingLoading(false); return; }  let settled = false; const applyFallbackUser = () => { if (settled) return; settled = true; const fallbackUid = getOrCreateFallbackUid(); setAuthUser({ uid: fallbackUid, isFallback: true }); setActiveActorId((prev) => prev \vert{}\vert{} fallbackUid); setSimulatedProfiles((prev) => prev.length === 0 ? [{ id: fallbackUid, label: 'メイン端末（自分）' }] : prev ); setAuthLoading(false); };  const initAuth = async () => { try { if ( typeof __initial_auth_token !== 'undefined' && __initial_auth_token ) { await signInWithCustomToken(auth, __initial_auth_token); } else { await signInAnonymously(auth); } } catch (err) { console.warn('Auth fallback to guest UID:', err); applyFallbackUser(); } }; initAuth();  const unsub = onAuthStateChanged(auth, (user) => { if (user) { settled = true; setAuthUser(user); setActiveActorId((prev) => prev \vert{}\vert{} user.uid); setSimulatedProfiles((prev) => prev.length === 0 ? [{ id: user.uid, label: 'メイン端末（自分）' }] : prev ); setAuthLoading(false); } });  const safety = setTimeout(() => { if (!settled) applyFallbackUser(); }, 2500);  return () => { clearTimeout(safety); unsub(); }; }, [auth]);  useEffect(() => { if (typeof window === 'undefined') return;  const rawUrl = window.location.href.split('#')[0].split('?')[0]; setIsSandboxEnv(detectSandboxUrl(rawUrl));  const applyDetectedRoom = () => { const urlCfg = decodeFirebaseCfgParam(getHashAndQueryParam('cfg')); if (urlCfg && !activeFirebaseConfig) { try { window.localStorage.setItem( STORAGE_FB_CFG_KEY, JSON.stringify(urlCfg) ); } catch (e) { // ignore } setCustomFirebaseCfg(urlCfg); setActiveFirebaseConfig(urlCfg); }  const detected = extractRoomCodeFromLocation(); if (detected) { hasAutoRoutedRef.current = true; setRoomCode(detected); setViewMode('player'); setInitialRoutingLoading(false); } };  applyDetectedRoom(); window.addEventListener('hashchange', applyDetectedRoom); return () => window.removeEventListener('hashchange', applyDetectedRoom); }, [activeFirebaseConfig]);  useEffect(() => { if (!authUser \vert{}\vert{} !db) return;  const fallbackTimer = setTimeout(() => { setInitialRoutingLoading(false); }, 1800);  const configRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_meta', 'app_config' ); const unsubConfig = onSnapshot( configRef, (snap) => { if (snap.exists()) { const savedUrl = snap.data()?.publicUrl; const check = classifyPublicUrl(savedUrl); if (check.status === 'valid') { setBaseUrlInput((prev) => { const currentCheck = classifyPublicUrl(prev); return currentCheck.status === 'valid' ? prev : check.cleanUrl; }); } } }, (err) => { console.error('Config snapshot error:', err); } );  const activeRoomRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_meta', 'active_room' ); const unsubActiveRoom = onSnapshot( activeRoomRef, async (snap) => { try { if (!snap.exists()) { setActiveRoomMeta(null); setInitialRoutingLoading(false); return; }  const meta = snap.data(); setActiveRoomMeta(meta); const targetCode = meta?.roomCode;  if (!targetCode \vert{}\vert{} extractRoomCodeFromLocation()) { setInitialRoutingLoading(false); return; }  if (manualModeSelectedRef.current) { setInitialRoutingLoading(false); return; }  if (!hasAutoRoutedRef.current \vert{}\vert{} viewModeRef.current === 'home') { const roomSnap = await getDoc( doc( db, 'artifacts', appId, 'public', 'data', 'beer_rooms', targetCode ) );  if (roomSnap.exists()) { const rData = roomSnap.data(); const isThisTabHost = hostedRoomCodeRef.current === targetCode \vert{}\vert{} (rData.hostTabId && rData.hostTabId === tabSessionIdRef.current);  if (isThisTabHost && rData.status !== 'finished') { hasAutoRoutedRef.current = true; setRoomCode(targetCode); setViewMode('host_room'); } else { const candidateActorId = rData.hostId === authUser.uid ? `guest_${tabSessionIdRef.current}`
                    : authUser.uid;

                const myParticipantSnap = await getDoc(
                  doc(
                    db,
                    'artifacts',
                    appId,
                    'public',
                    'data',
                    `beer_participants_${targetCode}`, candidateActorId ) );  if (myParticipantSnap.exists()) { hasAutoRoutedRef.current = true; setActiveActorId(candidateActorId); setRoomCode(targetCode); setViewMode('player'); } else if ( rData.status === 'waiting' \vert{}\vert{} rData.status === 'revealing' ) { hasAutoRoutedRef.current = true; setActiveActorId(candidateActorId); setRoomCode(targetCode); setViewMode('player'); } } } } } catch (err) { console.error('Auto join check error:', err); } finally { setInitialRoutingLoading(false); } }, (err) => { console.error('Active room snapshot error:', err); setInitialRoutingLoading(false); } );  return () => { clearTimeout(fallbackTimer); unsubConfig(); unsubActiveRoom(); }; }, [authUser, db]);  const handleSaveCustomFirebaseConfig = (e) => { if (e) e.preventDefault(); const parsed = parsePastedFirebaseConfig(fbConfigInputText); if (!parsed) { setFbConfigError( 'apiKey と projectId が見つかりませんでした。Firebaseコンソールの「const firebaseConfig = { ... };」をそのまま貼り付けてください。' ); return; } setFbConfigError(''); try { window.localStorage.setItem(STORAGE_FB_CFG_KEY, JSON.stringify(parsed)); } catch (err) { // ignore } setAuthLoading(true); setCustomFirebaseCfg(parsed); setActiveFirebaseConfig(parsed); showToast('Firebaseデータベースに接続しました！', 'success'); };  const handleBaseUrlChange = async (newValue) => { const extracted = extractHttpUrl(newValue); setBaseUrlInput(extracted \vert{}\vert{} newValue); const check = classifyPublicUrl(extracted \vert{}\vert{} newValue); if (authUser && db && check.status === 'valid') { setShowUrlConfig(false); try { await setDoc( doc( db, 'artifacts', appId, 'public', 'data', 'beer_meta', 'app_config' ), { publicUrl: check.cleanUrl, updatedAt: Date.now(), }, { merge: true } ); } catch (e) { console.error('Save public URL error:', e); } } };  // フィナーレ演出の「参加者データ到着待ち」フラグ const [pendingFinaleKey, setPendingFinaleKey] = useState(null); const [participantsLoaded, setParticipantsLoaded] = useState(false);  // ルーム情報 & 参加者一覧のリアルタイム同期（スリープ復帰・通信遅延でも発表を取りこぼさない堅牢版） useEffect(() => { if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode) return;  isInitialSnapshotRef.current = true; prevRevealedMapRef.current = {}; prevRevealedCountRef.current = 0; setParticipantsLoaded(false); setPendingFinaleKey(null);  if (revealTimerRef.current) { clearTimeout(revealTimerRef.current); revealTimerRef.current = null; }  const roomDocRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_rooms', roomCode );  const unsubRoom = onSnapshot( roomDocRef, (snap) => { if (!snap.exists()) { setRoomData(null); return; }  const data = snap.data(); setRoomData(data);  const isFirstSnap = isInitialSnapshotRef.current; isInitialSnapshotRef.current = false;  const now = Date.now(); const newMap = data.revealedAnswers \vert{}\vert{} {}; const oldMap = prevRevealedMapRef.current \vert{}\vert{} {}; const latestRev = data.latestReveal \vert{}\vert{} null;  // 1. カップA〜Eの個別正解発表検知 if (data.status === 'revealing') { if (latestRev?.id) { const alreadyPlayed = hasPlayedRoomEvent(roomCode, latestRev.id); const ageMs = latestRev.timestamp ? now - latestRev.timestamp : 0;  if (!alreadyPlayed) { markPlayedRoomEvent(roomCode, latestRev.id); // 初回接続時は「直近20秒以内の発表（スリープ復帰・一時切断など）」のみ再生し、 // だいぶ前に終わった発表への途中入室時はカットインをスキップする if (!isFirstSnap \vert{}\vert{} (latestRev.timestamp && ageMs < 20000)) { startCupRevealSequence( latestRev.cup, latestRev.beer, latestRev.id ); } } } else if (!isFirstSnap) { // latestReveal フィールドがない場合のフォールバック検知 const newlyAddedCup = CUP_LABELS.find( (c) => newMap[c] && !oldMap[c] ); if (newlyAddedCup) { const fallbackId = `fallback_${newlyAddedCup}_${Object.keys(newMap).length}`; if (!hasPlayedRoomEvent(roomCode, fallbackId)) { markPlayedRoomEvent(roomCode, fallbackId); startCupRevealSequence( newlyAddedCup, newMap[newlyAddedCup], fallbackId ); } } } }  prevRevealedMapRef.current = { ...newMap }; prevRevealedCountRef.current = Object.keys(newMap).length;  // 2. 最終ランキング発表（finished）検知 if (data.status === 'finished') { const finaleEventKey = `finale_${data.finishedAt || 'v1'}`;
          const alreadyPlayedFinale = hasPlayedRoomEvent(
            roomCode,
            finaleEventKey
          );
          const finaleAgeMs = data.finishedAt ? now - data.finishedAt : 0;

          if (!alreadyPlayedFinale) {
            // 初回接続で、かつ発表から45秒以上経っている過去ルームを開いた場合はスキップ
            if (isFirstSnap && data.finishedAt && finaleAgeMs > 45000) {
              markPlayedRoomEvent(roomCode, finaleEventKey);
            } else {
              // 参加者データの計算が整い次第すぐ発火させるためキューに入れる
              setPendingFinaleKey(finaleEventKey);
            }
          }
        }

        prevStatusRef.current = data.status || '';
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
      `beer_participants_${roomCode}` );  const unsubParticipants = onSnapshot( participantsColRef, (snap) => { const list = []; snap.forEach((d) => { list.push({ id: d.id, ...d.data() }); }); list.sort((a, b) => (a.joinedAt \vert{}\vert{} 0) - (b.joinedAt \vert{}\vert{} 0)); setParticipants(list); setParticipantsLoaded(true); }, (err) => { console.error('Participants snapshot error:', err); setParticipantsLoaded(true); } );  return () => { unsubRoom(); unsubParticipants(); }; }, [authUser, db, roomCode]);  useEffect(() => { if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode \vert{}\vert{} viewMode !== 'host_room') return;  const secretDocRef = doc( db, 'artifacts', appId, 'users', authUser.uid, 'beer_host_secrets', roomCode );  const unsubSecret = onSnapshot( secretDocRef, (snap) => { if (snap.exists()) { setSecretAnswersData(snap.data()); } }, (err) => { console.error('Secret snapshot error:', err); } );  return () => unsubSecret(); }, [authUser, db, roomCode, viewMode]);  const setupValidation = useMemo(() => { const trimmedBeers = sixBeers.map((b) => b.trim()); const hasEmptyName = trimmedBeers.some((b) => !b); const uniqueBeerNames = new Set(trimmedBeers); const hasDuplicateBeerName = uniqueBeerNames.size !== 6;  const selectedValues = CUP_LABELS.map((c) => hostCupSelections[c]); const hasEmptyCup = selectedValues.some( (v) => !v \vert{}\vert{} !trimmedBeers.includes(v) ); const uniqueSelectedCups = new Set(selectedValues); const hasDuplicateCup = uniqueSelectedCups.size !== 5;  const dummyBeer = !hasDuplicateCup && !hasEmptyCup ? trimmedBeers.find((b) => !uniqueSelectedCups.has(b)) : null;  return { trimmedBeers, hasEmptyName, hasDuplicateBeerName, isStep1Valid: !hasEmptyName && !hasDuplicateBeerName, hasEmptyCup, hasDuplicateCup, isStep2Valid: !hasEmptyName && !hasDuplicateBeerName && !hasEmptyCup && !hasDuplicateCup && Boolean(dummyBeer), dummyBeer, }; }, [sixBeers, hostCupSelections]);  const handleBeerNameChange = (index, newName) => { const oldName = sixBeers[index]; const updated = [...sixBeers]; updated[index] = newName; setSixBeers(updated);  setHostCupSelections((prev) => { const next = { ...prev }; CUP_LABELS.forEach((cup) => { if (next[cup] === oldName) { next[cup] = newName; } }); return next; }); };  const handleCreateRoom = async () => { if (!authUser \vert{}\vert{} !db \vert{}\vert{} !setupValidation.isStep2Valid) return; unlockAudioContext(); setIsCreatingRoom(true);  try { const code = String(Math.floor(1000 + Math.random() * 9000)); const cleanAnswers = {}; CUP_LABELS.forEach((c) => { cleanAnswers[c] = hostCupSelections[c].trim(); });  const secretRef = doc( db, 'artifacts', appId, 'users', authUser.uid, 'beer_host_secrets', code ); await setDoc(secretRef, { roomCode: code, trueAnswers: cleanAnswers, dummyBeer: setupValidation.dummyBeer, createdAt: Date.now(), });  const publicRoomRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_rooms', code ); await setDoc(publicRoomRef, { roomCode: code, hostId: authUser.uid, hostTabId: tabSessionIdRef.current, beers: setupValidation.trimmedBeers, status: 'waiting', rollingCup: null, revealedOrder: [], revealedAnswers: {}, allTrueAnswers: null, dummyBeer: null, createdAt: Date.now(), });  const activeMetaRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_meta', 'active_room' ); await setDoc(activeMetaRef, { roomCode: code, hostId: authUser.uid, hostTabId: tabSessionIdRef.current, status: 'waiting', updatedAt: Date.now(), });  hostedRoomCodeRef.current = code; hasAutoRoutedRef.current = true; setRoomCode(code); setSecretAnswersData({ roomCode: code, trueAnswers: cleanAnswers, dummyBeer: setupValidation.dummyBeer, }); prevRevealedCountRef.current = 0; prevRevealedMapRef.current = {}; lastProcessedRevealIdRef.current = null; prevStatusRef.current = 'waiting'; setPendingFinaleKey(null); setFinaleStage('idle'); setConfettiPhase('hidden'); setCupCutIn(null); setExpandedPlayerId(null); setShowUrlConfig(false); setViewMode('host_room'); showToast( '大会を開設しました！QRコードを参加者に見せてください📱', 'success' ); } catch (error) { console.error('Create room error:', error); showToast( 'ルームの作成に失敗しました。Firestoreのルール（テストモード）をご確認ください。', 'error' ); } finally { setIsCreatingRoom(false); } };  const handleAddDemoParticipants = async () => { if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode \vert{}\vert{} !roomData \vert{}\vert{} !secretAnswersData) return;  const trueAns = secretAnswersData.trueAnswers; const dummy = secretAnswersData.dummyBeer; const beers = roomData.beers;  const demoTemplates = [ { name: 'ビール王タロウ（全問正解デモ）', makeAnswers: () => ({ ...trueAns }), }, { name: '魔法の舌ハナコ（幻ビール選択デモ）', makeAnswers: () => ({ A: trueAns.A, B: dummy \vert{}\vert{} beers[5], C: trueAns.C, D: trueAns.E, E: trueAns.D, }), }, { name: 'ほろ酔いケンジ（惜しいデモ）', makeAnswers: () => ({ A: trueAns.A, B: trueAns.B, C: trueAns.C, D: trueAns.E, E: trueAns.D, }), }, ];  try { const stamp = Date.now(); for (let i = 0; i < demoTemplates.length; i++) { const demoId = `demo_${stamp}_${i}`; const pRef = doc( db, 'artifacts', appId, 'public', 'data', `beer_participants_${roomCode}`,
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
    unlockAudioContext();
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

    unlockAudioContext();
    setRevealingCup(cupLabel);

    const roomRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'beer_rooms',
      roomCode
    );

    const currentRevealedOrder = roomData?.revealedOrder || [];
    const nextOrder = currentRevealedOrder.includes(cupLabel)
      ? currentRevealedOrder
      : [...currentRevealedOrder, cupLabel];

    const revealId = `${cupLabel}_${Date.now()}`;

    try {
      // Firestore SDKのローカル即時反映により、updateDoc直後に司会者自身のonSnapshotも発火する
      await updateDoc(roomRef, {
        status: 'revealing',
        rollingCup: null,
        revealedOrder: nextOrder,
        [`revealedAnswers.${cupLabel}`]: correctBeer, latestReveal: { id: revealId, cup: cupLabel, beer: correctBeer, timestamp: Date.now(), }, }); } catch (err) { console.error('Reveal cup error:', err); showToast('発表の通信に失敗しました。電波状況をご確認ください。', 'error'); setCupCutIn(null); setRevealingCup(null); } };  const handlePublishFinalRanking = async () => { if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode \vert{}\vert{} !secretAnswersData) return; unlockAudioContext(); const finishedTimestamp = Date.now();  try { const roomRef = doc( db, 'artifacts', appId, 'public', 'data', 'beer_rooms', roomCode ); await updateDoc(roomRef, { status: 'finished', finishedAt: finishedTimestamp, rollingCup: null, revealedOrder: [...CUP_LABELS], revealedAnswers: secretAnswersData.trueAnswers, allTrueAnswers: secretAnswersData.trueAnswers, dummyBeer: secretAnswersData.dummyBeer, }); await setDoc( doc( db, 'artifacts', appId, 'public', 'data', 'beer_meta', 'active_room' ), { roomCode, hostId: authUser.uid, status: 'finished', updatedAt: finishedTimestamp, }, { merge: true } ); } catch (err) { console.error('Publish ranking error:', err); showToast('最終発表の更新に失敗しました', 'error'); } };  const currentParticipant = useMemo(() => { return participants.find((p) => p.id === activeActorId) \vert{}\vert{} null; }, [participants, activeActorId]);  const handleRegisterNickname = async (e) => { if (e) e.preventDefault(); unlockAudioContext(); if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode) return; const trimmed = nicknameInput.trim(); if (!trimmed) { showToast('ニックネームを入力してください', 'error'); return; }  try { const pRef = doc( db, 'artifacts', appId, 'public', 'data', `beer_participants_${roomCode}`,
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
      setPlayerChoices({ A: '', B: '', C: '', D: '', E: '' });
      setPlayerSubmitError('');
      setIsEditingSubmitted(false);
      showToast(
        `${trimmed}さん、ようこそ！5杯のビールを予想しましょう🍺`, 'success' ); } catch (err) { console.error('Nickname register error:', err); showToast('参加登録に失敗しました', 'error'); } };  const handleSubmitPlayerAnswers = async () => { unlockAudioContext(); if (!authUser \vert{}\vert{} !db \vert{}\vert{} !roomCode \vert{}\vert{} !currentParticipant) return; if (roomData?.status !== 'waiting') { showToast('すでに回答が締め切られています！', 'error'); setIsEditingSubmitted(false); return; }  const unanswered = CUP_LABELS.filter((c) => !playerChoices[c]); if (unanswered.length > 0) { const msg = `カップ ${unanswered.join('・')} のビールがまだ選ばれていません！`;
      setPlayerSubmitError(msg);
      playSoundEffect('error', soundEnabledRef.current);
      showToast(msg, 'error');
      return;
    }

    if (playerDuplicateInfo.hasDuplicates) {
      const dupText = playerDuplicateInfo.duplicateGroups
        .map((g) => `「${g.beer}」（カップ${g.cups.join('・')}）`)
        .join('、');
      const msg = `回答がかぶっています！${dupText} が重複しています。カップA〜Eにはそれぞれ異なる5種類のビールを選んでください。`; setPlayerSubmitError(msg); playSoundEffect('error', soundEnabledRef.current); showToast( '同じビールが複数のカップで選ばれています！重複を直してください', 'error' ); return; }  setPlayerSubmitError(''); setIsSubmittingAnswer(true); try { const pRef = doc( db, 'artifacts', appId, 'public', 'data', `beer_participants_${roomCode}`,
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
      label: `テスト回答者${nextNum}`, }; setSimulatedProfiles((prev) => [...prev, newProfile]); setActiveActorId(simId); setNicknameInput(''); setPlayerChoices({ A: '', B: '', C: '', D: '', E: '' }); setPlayerSubmitError(''); setIsEditingSubmitted(false); setViewMode('player'); setShowSimBar(true); showToast(`「${newProfile.label}」のスマホ画面に切り替えました`, 'info');
  };

  const copyToClipboard = async (text, type = 'url') => {
    const onCopied = () => {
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
    };

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        onCopied();
        return;
      }
    } catch (e) {
      // fallback below
    }

    try {
      const temp = document.createElement('textarea');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      onCopied();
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
      return { rankedParticipants: [], dummyBeer: null };
    }
    return calculateRankingsAndResults(
      participants,
      answersSource,
      roomData.beers
    );
  }, [participants, roomData, secretAnswersData]);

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

  // カットイン結果表示時の効果音と安全な自動クローズ（revealId一致チェック付き）
  useEffect(() => {
    if (!enrichedCupCutIn || enrichedCupCutIn.phase !== 'revealed') return;
    const targetRevealId = enrichedCupCutIn.revealId;

    if (enrichedCupCutIn.isPlayerView) {
      playSoundEffect(
        enrichedCupCutIn.isCorrect ? 'correct' : 'wrong',
        soundEnabledRef.current
      );
    } else {
      playSoundEffect('correct', soundEnabledRef.current);
    }

    const timer = setTimeout(() => {
      setCupCutIn((prev) =>
        prev?.phase === 'revealed' && prev?.revealId === targetRevealId
          ? null
          : prev
      );
    }, 3600);
    return () => clearTimeout(timer);
  }, [
    enrichedCupCutIn?.phase,
    enrichedCupCutIn?.revealId,
    enrichedCupCutIn?.isPlayerView,
    enrichedCupCutIn?.isCorrect,
  ]);

  // 参加者リスト（participants）とルームデータ（finished）の両方が揃ってからフィナーレを発火
  useEffect(() => {
    if (
      !pendingFinaleKey ||
      !participantsLoaded ||
      !roomData ||
      roomData.status !== 'finished'
    ) {
      return;
    }
    if (hasPlayedRoomEvent(roomCode, pendingFinaleKey)) {
      setPendingFinaleKey(null);
      return;
    }

    markPlayedRoomEvent(roomCode, pendingFinaleKey);
    setPendingFinaleKey(null);

    if (viewMode === 'player' && myFinalResult) {
      triggerGrandFinaleSequence({
        isMagicOnly: myFinalResult.rank !== 1 && myFinalResult.pickedDummy,
        showConfetti: myFinalResult.rank === 1,
      });
    } else {
      triggerGrandFinaleSequence({
        isMagicOnly: false,
        showConfetti: viewMode === 'host_room',
      });
    }
  }, [
    pendingFinaleKey,
    participantsLoaded,
    roomData,
    roomCode,
    viewMode,
    myFinalResult,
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
      (k) => k !== activeRollingCup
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
      return `${cleanPublicBaseUrl}#room=${roomCode}&cfg=${encodedCustomCfg}`; } return `${cleanPublicBaseUrl}#room=${roomCode}`; }, [ hasValidPublicUrl, isShareRedirectUrl, cleanPublicBaseUrl, roomCode, encodedCustomCfg, ]);  const inviteShareMessage = useMemo(() => { if (inviteUrl) { return [ '🍺ききビール大会に参加しよう！', '以下のリンクを開くだけでそのまま参加できます👇', inviteUrl, ].join(NL); } return '🍺ききビール大会に参加しよう！'; }, [inviteUrl]);  const qrImageUrl = useMemo(() => { if (!inviteUrl) return ''; return `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&color=451a03&bgcolor=ffffff&data=${encodeURIComponent(
      inviteUrl
    )}`;
  }, [inviteUrl]);

  const isHeavyOverlayOpen =
    Boolean(cupCutIn) ||
    (finaleStage !== 'idle' && finaleStage !== 'done');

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
              placeholder={
                'const firebaseConfig = {\n  apiKey: "AIza...",\n  authDomain: "xxx.firebaseapp.com",\n  projectId: "xxx",\n  appId: "1:..."\n};'
              }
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
