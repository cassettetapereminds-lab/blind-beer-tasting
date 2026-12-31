import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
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

// デフォルトの5種類（ご指定の5銘柄）
const DEFAULT_BEERS = [
  'オリオンビール',
  '晴れ風',
  '本麒麟',
  '黒ラベル',
  'アサヒゼロ',
];

// 予定銘柄6種（ワンタップ入れ替え・6種拡張用プリセット）
const PLANNED_BEER_PRESETS = [
  'オリオンビール',
  '晴れ風',
  '本麒麟',
  '黒ラベル',
  'アサヒゼロ',
  'エビスビール',
];

// 銘柄名から缶デザイン種別を判定するヘルパー
const detectBeerBrandKey = (rawName = '') => {
  const name = String(rawName).trim().toLowerCase();
  if (name.includes('オリオン') || name.includes('orion')) return 'orion';
  if (
    name.includes('晴れ風') ||
    name.includes('はれかぜ') ||
    name.includes('harekaze')
  ) {
    return 'harekaze';
  }
  if (name.includes('本麒麟') || name.includes('ほんきりん')) return 'honkirin';
  if (
    name.includes('黒ラベル') ||
    name.includes('サッポロ') ||
    name.includes('sapporo')
  ) {
    return 'kurolabel';
  }
  if (
    name.includes('アサヒゼロ') ||
    name.includes('asahi zero') ||
    name.includes('ゼロ') ||
    name.includes('zero')
  ) {
    return 'asahizero';
  }
  if (
    name.includes('エビス') ||
    name.includes('ヱビス') ||
    name.includes('yebisu')
  ) {
    return 'yebisu';
  }
  return 'generic';
};

// 銘柄ごとの特徴タグ（回答者がイメージしやすい一口メモ）
const getBeerFlavorHint = (rawName = '') => {
  const key = detectBeerBrandKey(rawName);
  switch (key) {
    case 'orion':
      return '沖縄の恵み 爽快×旨味（ALC.5%）';
    case 'harekaze':
      return '麦芽100%＆国産ホップ（ALC.5%）';
    case 'honkirin':
      return '長期低温熟成・力強いコク（ALC.6%）';
    case 'kurolabel':
      return '麦のうまみと爽快な後味（ALC.5%）';
    case 'asahizero':
      return '濃厚な麦のうまみ・ノンアル（ALC.0.00%）';
    case 'yebisu':
      return '麦芽100%・芳醇なコク（ALC.5%）';
    default:
      return 'エントリー銘柄';
  }
};

// 外部画像ファイル不要・GitHub Pages単体で確実に表示されるリアル3D缶パッケージSVGコンポーネント
const BeerCanVisual = ({ beerName, size = 'md', className = '' }) => {
  const rawId = useId();
  const uid = rawId.split(':').join('');
  const brand = detectBeerBrandKey(beerName);

  const sizeClasses = {
    xs: 'w-7 h-10',
    sm: 'w-9 h-[52px]',
    md: 'w-12 h-[68px]',
    lg: 'w-16 h-[92px]',
    xl: 'w-24 h-[136px]',
  };
  const dimClass = sizeClasses[size] || sizeClasses.md;

  const clipId = `can_clip_${uid}`;
  const shadeId = `can_shade_${uid}`;
  const lidId = `can_lid_${uid}`;
  const rimId = `can_rim_${uid}`;
  const subGradId = `can_sub_${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none drop-shadow-md ${dimClass} ${className}`}
      title={beerName}
    >
      <svg
        viewBox="0 0 100 146"
        className="w-full h-full overflow-visible"
        aria-label={beerName}
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M18,12 L82,12 L88,23 L88,126 L81,137 L19,137 L12,126 L12,23 Z" />
          </clipPath>

          <linearGradient id={shadeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.34" />
            <stop offset="14%" stopColor="#000000" stopOpacity="0.06" />
            <stop offset="28%" stopColor="#ffffff" stopOpacity="0.36" />
            <stop offset="40%" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="72%" stopColor="#000000" stopOpacity="0.04" />
            <stop offset="88%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.38" />
          </linearGradient>

          <linearGradient id={lidId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#856220" />
            <stop offset="30%" stopColor="#f6e29c" />
            <stop offset="55%" stopColor="#d4af37" />
            <stop offset="82%" stopColor="#fff3c4" />
            <stop offset="100%" stopColor="#7c5816" />
          </linearGradient>

          <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="30%" stopColor="#f1f5f9" />
            <stop offset="60%" stopColor="#cbd5e1" />
            <stop offset="85%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          {brand === 'orion' && (
            <linearGradient id={subGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="38%" stopColor="#f59e0b" />
              <stop offset="72%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
          )}
          {brand === 'harekaze' && (
            <linearGradient id={subGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#b48222" />
              <stop offset="35%" stopColor="#fde68a" />
              <stop offset="65%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#926214" />
            </linearGradient>
          )}
          {brand === 'honkirin' && (
            <linearGradient id={subGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
          )}
          {brand === 'asahizero' && (
            <linearGradient id={subGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0f3f96" />
              <stop offset="50%" stopColor="#1454c4" />
              <stop offset="100%" stopColor="#08245c" />
            </linearGradient>
          )}
        </defs>

        <ellipse cx="50" cy="141" rx="34" ry="4" fill="rgba(0,0,0,0.28)" />

        <g clipPath={`url(#${clipId})`}>
          {brand === 'orion' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#f5eedc" />
              <ellipse
                cx="50"
                cy="66"
                rx="33"
                ry="44"
                fill="#faf6eb"
                stroke={`url(#${subGradId})`}
                strokeWidth="3.5"
              />
              <text
                x="50"
                y="43"
                textAnchor="middle"
                fill="#0b318f"
                fontSize="11"
                fontWeight="900"
              >
                ★★★
              </text>
              <text
                x="50"
                y="67"
                textAnchor="middle"
                fill="#0b318f"
                fontSize="24"
                fontWeight="900"
                fontFamily="sans-serif"
                letterSpacing="-0.5"
              >
                Orion
              </text>
              <text
                x="50"
                y="82"
                textAnchor="middle"
                fill="#d91c24"
                fontSize="10.5"
                fontWeight="900"
                letterSpacing="0.3"
              >
                THE DRAFT
              </text>
              <circle cx="24" cy="118" r="7.5" fill="#9a6311" />
              <text
                x="24"
                y="121"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="6.5"
                fontWeight="900"
              >
                お酒
              </text>
              <text
                x="57"
                y="119"
                textAnchor="middle"
                fill="#0b318f"
                fontSize="8.5"
                fontWeight="900"
              >
                爽快×旨味
              </text>
              <text
                x="54"
                y="128"
                textAnchor="middle"
                fill="#92580a"
                fontSize="6"
                fontWeight="800"
              >
                ALC.5% 生ビール
              </text>
            </g>
          )}

          {brand === 'harekaze' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#23a9c7" />
              <path
                d="M17,40 Q50,15 83,40 L79,47 Q50,25 21,47 Z"
                fill={`url(#${subGradId})`}
              />
              <ellipse cx="50" cy="48" rx="18" ry="9" fill="#facc15" />
              <path
                d="M36,49 Q45,38 58,43 Q66,40 68,48 Q56,55 41,53 Z"
                fill="#b45309"
              />
              <path
                d="M40,48 Q50,41 61,46"
                stroke="#fef08a"
                strokeWidth="2"
                fill="none"
              />
              <rect
                x="14"
                y="67"
                width="72"
                height="16"
                fill={`url(#${subGradId})`}
              />
              <text
                x="50"
                y="79"
                textAnchor="middle"
                fill="#091e3a"
                fontSize="11.5"
                fontWeight="900"
                letterSpacing="0.4"
              >
                KIRIN BEER
              </text>
              <rect x="15" y="83" width="70" height="9" fill="#ffffff" />
              <text
                x="50"
                y="89.5"
                textAnchor="middle"
                fill="#0f172a"
                fontSize="5.6"
                fontWeight="900"
              >
                麦芽100% &amp; 国産ホップ
              </text>
              <text
                x="50"
                y="112"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="18"
                fontWeight="900"
                fontFamily="serif"
              >
                晴れ風
              </text>
              <circle cx="76" cy="119" r="8" fill="#eab308" />
              <text
                x="76"
                y="121.5"
                textAnchor="middle"
                fill="#0f172a"
                fontSize="6"
                fontWeight="900"
              >
                お酒
              </text>
              <text
                x="42"
                y="128"
                textAnchor="middle"
                fill="#fde047"
                fontSize="6.5"
                fontWeight="800"
              >
                ALC.5%
              </text>
            </g>
          )}

          {brand === 'honkirin' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#b91119" />
              <ellipse
                cx="50"
                cy="39"
                rx="28"
                ry="19"
                fill="#ffffff"
                stroke="#fde047"
                strokeWidth="2.5"
              />
              <ellipse
                cx="50"
                cy="39"
                rx="24"
                ry="15.5"
                fill="none"
                stroke={`url(#${subGradId})`}
                strokeWidth="3.5"
              />
              <path
                d="M36,41 Q47,29 61,35 Q65,41 56,44 Q45,46 36,41 Z"
                fill="#d97706"
              />
              <path
                d="M40,40 Q50,34 58,39"
                stroke="#1e293b"
                strokeWidth="1.6"
                fill="none"
              />
              <text
                x="50"
                y="82"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="21"
                fontWeight="900"
                fontFamily="serif"
              >
                本麒麟
              </text>
              <rect
                x="17"
                y="89"
                width="66"
                height="10"
                rx="2"
                fill="#63170b"
                stroke="#d97706"
                strokeWidth="0.8"
              />
              <text
                x="50"
                y="96.2"
                textAnchor="middle"
                fill="#fde047"
                fontSize="6"
                fontWeight="800"
                letterSpacing="1"
              >
                長期低温熟成
              </text>
              <text
                x="45"
                y="120"
                textAnchor="middle"
                fill="#fde047"
                fontSize="8.5"
                fontWeight="900"
              >
                ALC.6%
              </text>
              <circle cx="75" cy="118" r="8.5" fill="#facc15" />
              <text
                x="75"
                y="120.5"
                textAnchor="middle"
                fill="#7f1d1d"
                fontSize="6.2"
                fontWeight="900"
              >
                お酒
              </text>
            </g>
          )}

          {brand === 'kurolabel' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#f8fafc" />
              <circle cx="50" cy="46" r="24" fill="#09090b" />
              <polygon
                points="50,25 55.2,39.5 70.5,39.5 58.2,48.5 62.8,63 50,54 37.2,63 41.8,48.5 29.5,39.5 44.8,39.5"
                fill="#f59e0b"
              />
              <text
                x="50"
                y="87"
                textAnchor="middle"
                fill="#09090b"
                fontSize="14.5"
                fontWeight="900"
                letterSpacing="0.5"
              >
                SAPPORO
              </text>
              <text
                x="50"
                y="95.5"
                textAnchor="middle"
                fill="#ca8a04"
                fontSize="5"
                fontWeight="900"
              >
                THE PERFECT BALANCE
              </text>
              <text
                x="46"
                y="109"
                textAnchor="middle"
                fill="#09090b"
                fontSize="6"
                fontWeight="900"
              >
                サッポロ生ビール
              </text>
              <text
                x="46"
                y="122"
                textAnchor="middle"
                fill="#09090b"
                fontSize="13.5"
                fontWeight="900"
              >
                黒ラベル
              </text>
              <circle cx="77" cy="118" r="7.5" fill="#eab308" />
              <text
                x="77"
                y="120.5"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="6"
                fontWeight="900"
              >
                お酒
              </text>
            </g>
          )}

          {brand === 'asahizero' && (
            <g>
              <rect
                x="10"
                y="10"
                width="80"
                height="130"
                fill={`url(#${subGradId})`}
              />
              <rect
                x="19"
                y="21"
                width="62"
                height="103"
                rx="28"
                fill="#040d26"
                stroke="#d4af37"
                strokeWidth="1"
              />
              <text
                x="50"
                y="45"
                textAnchor="middle"
                fill="#e5c158"
                fontSize="14.5"
                fontWeight="900"
                fontStyle="italic"
              >
                Asahi
              </text>
              <text
                x="50"
                y="67"
                textAnchor="middle"
                fill="#e5c158"
                fontSize="21"
                fontWeight="900"
                fontFamily="serif"
              >
                ZERO
              </text>
              <text
                x="50"
                y="77"
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="5.2"
                fontWeight="800"
              >
                濃厚な麦のうまみ
              </text>
              <text
                x="50"
                y="85"
                textAnchor="middle"
                fill="#e5c158"
                fontSize="5.8"
                fontWeight="800"
              >
                アサヒ ゼロ
              </text>
              <text
                x="50"
                y="100"
                textAnchor="middle"
                fill="#f6e29c"
                fontSize="11.5"
                fontWeight="900"
                fontFamily="serif"
              >
                0.00%
              </text>
              <path
                d="M29,92 Q29,113 50,115 Q71,113 71,92"
                fill="none"
                stroke="#d4af37"
                strokeWidth="1.5"
                strokeDasharray="3 1.5"
              />
            </g>
          )}

          {brand === 'yebisu' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#d4a12a" />
              <rect
                x="10"
                y="10"
                width="80"
                height="130"
                fill="rgba(254,240,138,0.22)"
              />
              <ellipse
                cx="50"
                cy="55"
                rx="24"
                ry="22"
                fill="#7f1d1d"
                stroke="#fef08a"
                strokeWidth="2"
              />
              <text
                x="50"
                y="59"
                textAnchor="middle"
                fill="#fef08a"
                fontSize="14"
                fontWeight="900"
              >
                ヱビス
              </text>
              <text
                x="50"
                y="95"
                textAnchor="middle"
                fill="#451a03"
                fontSize="14"
                fontWeight="900"
                fontFamily="serif"
              >
                YEBISU
              </text>
              <text
                x="50"
                y="112"
                textAnchor="middle"
                fill="#7f1d1d"
                fontSize="7"
                fontWeight="900"
              >
                PREMIUM BEER
              </text>
            </g>
          )}

          {brand === 'generic' && (
            <g>
              <rect x="10" y="10" width="80" height="130" fill="#d97706" />
              <rect x="14" y="34" width="72" height="72" rx="8" fill="#fffbeb" />
              <text
                x="50"
                y="60"
                textAnchor="middle"
                fill="#b45309"
                fontSize="18"
                fontWeight="900"
              >
                🍺
              </text>
              <text
                x="50"
                y="84"
                textAnchor="middle"
                fill="#451a03"
                fontSize="10"
                fontWeight="900"
              >
                {String(beerName || 'BEER').slice(0, 6)}
              </text>
            </g>
          )}

          <polygon
            points="18,12 82,12 88,23 12,23"
            fill="rgba(255,255,255,0.22)"
          />
          <polygon
            points="12,126 88,126 81,137 19,137"
            fill="rgba(0,0,0,0.18)"
          />
          <rect
            x="10"
            y="10"
            width="80"
            height="130"
            fill={`url(#${shadeId})`}
          />
        </g>

        <rect
          x="17"
          y="9.5"
          width="66"
          height="4.5"
          rx="2.2"
          fill={`url(#${lidId})`}
          stroke="#785313"
          strokeWidth="0.6"
        />

        <path
          d="M18,135.5 Q50,139.5 82,135.5 L80,139 Q50,142.5 20,139 Z"
          fill={`url(#${rimId})`}
        />
      </svg>
    </div>
  );
};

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

  let rngState = 2463534242;
  const nextRand = () => {
    rngState ^= rngState << 13;
    rngState ^= rngState >>> 17;
    rngState ^= rngState << 5;
    return ((rngState >>> 0) / 4294967296) * 2 - 1;
  };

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

      const wireNoise = band * 0.65 + high * 0.52;
      const wireEnv = (1 - Math.exp(-t / 0.0011)) * Math.exp(-t / wireDecay);

      const instHeadFreq = 188 + 56 * Math.exp(-t / 0.0055);
      headPhase += (2 * Math.PI * instHeadFreq) / sr;
      const headBody = Math.sin(headPhase) * Math.exp(-t / headDecay) * headAmp;
      const headOvertone =
        Math.sin(2 * Math.PI * overtoneHz * t) *
        Math.exp(-t / overtoneDecay) *
        (isBuzzBounce ? 0.14 : 0.22);

      const stickClick =
        (Math.sin(2 * Math.PI * 2850 * t) * Math.exp(-t / 0.0013) * 0.34 +
          Math.sin
