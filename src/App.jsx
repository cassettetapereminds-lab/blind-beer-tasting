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
          Math.sin(2 * Math.PI * 1280 * t) * Math.exp(-t / 0.0024) * 0.24) *
        (isBuzzBounce ? 0.78 : 1.0);

      proto[i] =
        headBody + headOvertone + stickClick + wireNoise * wireEnv * 0.74;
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

  const rollStopSec = Math.max(0.2, rollDuration - 0.038);
  let tCursor = 0.0;
  let strokeCount = 0;

  while (tCursor < rollStopSec) {
    const progress = tCursor / rollStopSec;
    const isRight = strokeCount % 2 === 1;
    const panL = isRight ? 0.82 : 1.0;
    const panR = isRight ? 1.0 : 0.82;

    const baseGain = 0.58 + 0.42 * Math.pow(progress, 1.5);
    const humanVel = 0.94 + 0.06 * ((nextRand() + 1) * 0.5);

    mixPrototype(
      isRight ? fullSnareR : fullSnareL,
      tCursor,
      baseGain * humanVel,
      panL,
      panR
    );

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

  const hitSec = rollDuration;
  mixPrototype(fullSnareL, Math.max(0, hitSec - 0.022), 0.62, 1.0, 0.8);
  mixPrototype(fullSnareR, hitSec, 1.32, 0.9, 1.0);

  const hitIdx = Math.floor(hitSec * sr);
  const crashSamples = Math.min(
    totalSamples - hitIdx,
    Math.floor(tailSec * sr)
  );

  const cymbalModes = [
    337, 461, 619, 829, 1103, 1487, 1993, 2677, 3581, 4789, 6323,
  ];
  const cymF = 2 * Math.sin((Math.PI * Math.min(4800, sr * 0.34)) / sr);
  let cLowL = 0;
  let cBandL = 0;
  let cLowR = 0;
  let cBandR = 0;
  let kickPhase = 0;

  for (let i = 0; i < crashSamples; i++) {
    const t = i / sr;
    const idx = hitIdx + i;

    let punch = 0;
    if (t < 0.24) {
      const kickFreq = 51 + 92 * Math.exp(-t / 0.018);
      kickPhase += (2 * Math.PI * kickFreq) / sr;
      const kickBody = Math.sin(kickPhase) * Math.exp(-t / 0.085) * 0.68;
      const rimCrack =
        Math.sin(2 * Math.PI * 940 * t) * Math.exp(-t / 0.008) * 0.26 +
        Math.sin(2 * Math.PI * 2180 * t) * Math.exp(-t / 0.0045) * 0.22;
      punch = kickBody + rimCrack;
    }

    let modalSum = 0;
    if (t < 1.15) {
      const fm = Math.sin(2 * Math.PI * 43 * t) * 1.8 * Math.exp(-t / 0.25);
      for (let m = 0; m < cymbalModes.length; m++) {
        modalSum += Math.sin(
          2 * Math.PI * cymbalModes[m] * t + fm * (m + 1) * 0.25
        );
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
      const sparkleNotes = [
        523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0,
      ];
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
          osc.frequency.linearRampToValueAtTime(
            f * hit.slide,
            now + hit.t + hit.d
          );

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1600, now + hit.t);
          filter.frequency.exponentialRampToValueAtTime(
            480,
            now + hit.t + hit.d
          );

          gain.gain.setValueAtTime(0.14, now + hit.t);
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + hit.t + hit.d + 0.04
          );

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
        h.freqs.forEach((f) =>
          triggerBrassVoice(ctx, bus, f, now + h.t, 0.26, 0.11)
        );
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
        {
          t: 0.48,
          d: 0.42,
          freqs: [130.81, 261.63, 523.25, 659.25, 1046.5],
          timp: 130.81,
        },
        {
          t: 0.93,
          d: 0.22,
          freqs: [174.61, 349.23, 523.25, 698.46, 880.0],
          timp: 174.61,
        },
        {
          t: 1.17,
          d: 0.22,
          freqs: [196.0, 392.0, 587.33, 783.99, 987.77],
          timp: 98.0,
        },
        {
          t: 1.42,
          d: 1.45,
          freqs: [
            130.81, 261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5,
          ],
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

      const victoryBells = [
        523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0,
      ];
      victoryBells.forEach((f, idx) => {
        triggerBellNote(ctx, bus, f, now + 1.45 + idx * 0.06, 1.1, 0.15);
      });
    } else if (type === 'beer_pour_build') {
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
      [0, 0.11].forEach((offset, idx) => {
        const pt = now + offset;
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

        const popOsc = ctx.createOscillator();
        const popGain = ctx.createGain();
        popOsc.type = 'sine';
        popOsc.frequency.setValueAtTime(165 + idx * 18, pt + 0.01);
        popOsc.frequency.exponentialRampToValueAtTime(
          490 + idx * 35,
          pt + 0.065
        );
        popGain.gain.setValueAtTime(0.32, pt + 0.01);
        popGain.gain.exponentialRampToValueAtTime(0.0001, pt + 0.085);
        popOsc.connect(popGain);
        popGain.connect(bus.dry);
        popOsc.start(pt + 0.01);
        popOsc.stop(pt + 0.09);
      });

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

      const clinkT = now + 0.32;
      [1420, 2195, 3540, 4980].forEach((cf, idx) => {
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(cf, clinkT);
        cGain.gain.setValueAtTime(0.14 / (idx * 0.55 + 1), clinkT);
        cGain.gain.exponentialRampToValueAtTime(
          0.0001,
          clinkT + 0.55 - idx * 0.08
        );
        cOsc.connect(cGain);
        cGain.connect(bus.reverb);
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
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + idx * 0.11 + 0.12
        );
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
            <div className="bg-amber-950/90 border-2 border-amber-400/70 rounded-2xl p-3.5 text-amber-100 font-bold text-sm shadow-xl inline-flex items-center gap-2.5">
              <BeerCanVisual beerName={myGuess} size="xs" />
              <span>
                あなたの予想：
                <strong className="text-yellow-300 text-base">{myGuess}</strong>
              </span>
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

          <div className="py-4 px-5 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-200 to-yellow-300 text-amber-950 shadow-inner border-2 border-white flex flex-col sm:flex-row items-center justify-center gap-4">
            <BeerCanVisual beerName={beerName} size="xl" />
            <div className="text-center sm:text-left">
              <div className="text-xs font-black text-amber-800 mb-1">
                注がれていたビールは…
              </div>
              <div className="text-2xl sm:text-4xl font-black tracking-tight text-amber-950 leading-snug">
                {beerName} ！！
              </div>
              <div className="text-xs font-extrabold text-amber-800/90 mt-1">
                {getBeerFlavorHint(beerName)}
              </div>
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
  if (score === TOTAL_CUPS) {
    return {
      isMagicTongue: false,
      badge: '👑 パーフェクト・マイスター 👑',
      mainComment: '全問正解！！ダミーも見破る圧倒的な「神の舌」の持ち主です！！',
      subComment: '全4杯の銘柄を完璧に言い当てました！文句なしの伝説級チャンピオンです！',
    };
  }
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
// ==========================================
const createPhotorealBeerSprites = () => {
  if (typeof document === 'undefined') return null;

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

    const specGrad = bCtx.createRadialGradient(22, 20, 1, 22, 20, 9);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    bCtx.fillStyle = specGrad;
    bCtx.beginPath();
    bCtx.arc(22, 20, 9, 0, Math.PI * 2);
    bCtx.fill();

    const caustGrad = bCtx.createRadialGradient(41, 43, 1, 41, 43, 8);
    caustGrad.addColorStop(0, 'rgba(254, 240, 138, 0.78)');
    caustGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    bCtx.fillStyle = caustGrad;
    bCtx.beginPath();
    bCtx.arc(41, 43, 8, 0, Math.PI * 2);
    bCtx.fill();
  }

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

    const microPositions = [
      [34, 34, 6],
      [56, 36, 5],
      [44, 54, 7],
      [60, 52, 4],
      [32, 49, 4.5],
    ];
    microPositions.forEach(([mx, my, mr]) => {
      const mg = fCtx.createRadialGradient(
        mx - 1.5,
        my - 1.5,
        0.5,
        mx,
        my,
        mr
      );
      mg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      mg.addColorStop(0.7, 'rgba(254, 249, 195, 0.35)');
      mg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      fCtx.fillStyle = mg;
      fCtx.beginPath();
      fCtx.arc(mx, my, mr, 0, Math.PI * 2);
      fCtx.fill();
    });
  }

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

  ctx.save();
  traceBottlePath();
  ctx.clip();

  const innerGlow = ctx.createRadialGradient(0, 115, 6, 0, 135, 68);
  innerGlow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
  innerGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.42)');
  innerGlow.addColorStop(1, 'rgba(69, 26, 3, 0)');
  ctx.fillStyle = innerGlow;
  ctx.fillRect(-50, 0, 100, 250);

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

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(12, 10);
  ctx.bezierCurveTo(16, 65, 39, 122, 41, 235);
  ctx.stroke();

  ctx.restore();

  const lipGrad = ctx.createLinearGradient(-15, 0, 15, 0);
  lipGrad.addColorStop(0, '#451a03');
  lipGrad.addColorStop(0.4, '#fef08a');
  lipGrad.addColorStop(1, '#451a03');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(0, 3, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (foamPressure > 0.05) {
    const pGrad = ctx.createRadialGradient(
      0,
      -2,
      2,
      0,
      -2,
      18 + foamPressure * 14
    );
    pGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    pGrad.addColorStop(0.6, 'rgba(254, 243, 199, 0.72)');
    pGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, -2, 18 + foamPressure * 14, 0, Math.PI * 2);
    ctx.fill();
  }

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

      flyingCaps = [
        {
          x: leftBottle.x + Math.sin(leftBottle.angle) * 20,
          y: leftBottle.y - Math.cos(leftBottle.angle) * 20,
          vx: 5.5 + Math.random() * 3,
          vy: -17 - Math.random() * 4,
          rot: leftBottle.angle,
          vRot: 0.28,
        },
        {
          x: rightBottle.x + Math.sin(rightBottle.angle) * 20,
          y: rightBottle.y - Math.cos(rightBottle.angle) * 20,
          vx: -5.5 - Math.random() * 3,
          vy: -17 - Math.random() * 4,
          rot: rightBottle.angle,
          vRot: -0.31,
        },
      ];

      lensDroplets = Array.from({ length: 24 }).map((_, idx) => {
        const isFoamFleck = idx % 3 === 0;
        const edgeBias =
          idx % 2 === 0
            ? Math.random() * 0.32
            : 0.68 + Math.random() * 0.32;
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
            reachSpeedBase *
            (0.68 + Math.random() * 0.62) *
            (0.75 + intensity * 0.3);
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

      const targetFill =
        curStage === 'intro'
          ? 0.24
          : curStage === 'drumroll'
          ? 0.72
          : 0.44;
      fillLevel += (targetFill - fillLevel) * 0.038 * dt;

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

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let r = 0; r < 3; r++) {
        const rayX =
          width * (0.25 + r * 0.25) + Math.sin(tSec * 0.45 + r * 1.7) * 60;
        const rayGrad = ctx.createLinearGradient(
          rayX - 110,
          0,
          rayX + 140,
          height
        );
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

      // 途切れていた波面計算・液体描画・泡・ビールかけ演出の補完
      const waveAmp =
        curStage === 'drumroll' ? 14 : curStage === 'climax' ? 11 : 5;
      const getWaveY = (xPos) =>
        liquidSurfaceY +
        Math.sin(xPos * 0.012 + tSec * 3.4) * waveAmp +
        Math.cos(xPos * 0.025 - tSec * 2.3) * (waveAmp * 0.5);

      // 黄金のビール液体レイヤー
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, getWaveY(0));
      for (let x = 0; x <= width + 24; x += 24) {
        ctx.lineTo(x, getWaveY(x));
      }
      ctx.lineTo(width, height);
      ctx.closePath();

      const liqGrad = ctx.createLinearGradient(0, liquidSurfaceY, 0, height);
      if (isMagic && curStage === 'climax') {
        liqGrad.addColorStop(0, 'rgba(216, 180, 254, 0.72)');
        liqGrad.addColorStop(0.35, 'rgba(147, 51, 234, 0.78)');
        liqGrad.addColorStop(1, 'rgba(59, 7, 100, 0.92)');
      } else {
        liqGrad.addColorStop(0, 'rgba(253, 224, 71, 0.82)');
        liqGrad.addColorStop(0.28, 'rgba(245, 158, 11, 0.88)');
        liqGrad.addColorStop(0.75, 'rgba(180, 83, 9, 0.92)');
        liqGrad.addColorStop(1, 'rgba(69, 26, 3, 0.96)');
      }
      ctx.fillStyle = liqGrad;
      ctx.fill();

      // 液体内を上昇するきめ細かな炭酸バブル
      ctx.clip();
      if (sprites?.bubble) {
        const liqHeight = Math.max(40, height - liquidSurfaceY);
        liquidBubbles.forEach((lb) => {
          lb.yOffset -= (lb.speed * 0.0085 * dt) / Math.max(0.3, fillLevel);
          if (lb.yOffset < 0) {
            lb.yOffset = 1;
            lb.xRatio = Math.random();
          }
          const bx =
            lb.xRatio * width +
            Math.sin(tSec * lb.wobbleFreq + lb.phase) * lb.wobbleAmp;
          const by = liquidSurfaceY + lb.yOffset * liqHeight;
          ctx.globalAlpha = 0.65;
          ctx.drawImage(
            sprites.bubble,
            bx - lb.r,
            by - lb.r,
            lb.r * 2,
            lb.r * 2
          );
        });
      }
      ctx.restore();

      // クリーミーな泡のクラウン層
      if (sprites?.foam) {
        ctx.save();
        const baseFoamR = Math.max(24, Math.min(width * 0.045, 48));
        foamCrestPuffs.forEach((fp) => {
          const fx = fp.xRatio * width;
          const fy =
            getWaveY(fx) +
            fp.yJitter +
            Math.sin(tSec * 2.4 + fp.phase) * 4;
          const fr = baseFoamR * fp.rFactor;
          ctx.globalAlpha = 0.92;
          ctx.drawImage(sprites.foam, fx - fr, fy - fr, fr * 2, fr * 2);
        });
        ctx.restore();
      }

      // クライマックス時のビールかけジェット＆左右のビール瓶
      const isPortrait = width < height;
      const bottleScale = isPortrait ? 0.68 : 0.88;
      const shakePower =
        curStage === 'drumroll' ? 4.5 : curStage === 'climax' ? 2.2 : 0.6;
      const shakeL = {
        x: Math.sin(tSec * 42) * shakePower,
        y: Math.cos(tSec * 37) * shakePower,
      };
      const shakeR = {
        x: Math.cos(tSec * 40) * shakePower,
        y: Math.sin(tSec * 44) * shakePower,
      };
      const foamPress =
        curStage === 'climax' ? 1.0 : curStage === 'drumroll' ? 0.65 : 0.1;

      if (curStage === 'climax') {
        emitBeerShowerJets(nowMs, dt);
      }

      // スプレー飛沫パーティクルの更新と描画
      if (sprayParticles.length > 0 && sprites) {
        ctx.save();
        for (let i = sprayParticles.length - 1; i >= 0; i--) {
          const p = sprayParticles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += p.gravity * dt;
          p.vx *= p.drag;
          p.vy *= p.drag;
          p.size += p.grow * dt;
          p.alpha -= p.decay * dt;

          if (p.alpha <= 0.01 || p.y > height + 80) {
            sprayParticles.splice(i, 1);
            continue;
          }

          ctx.globalAlpha = Math.max(0, p.alpha);
          const img =
            p.kind === 'foam'
              ? sprites.foam
              : p.kind === 'drop'
              ? sprites.drop
              : sprites.bubble;
          if (img) {
            ctx.drawImage(
              img,
              p.x - p.size * 0.5,
              p.y - p.size * 0.5,
              p.size,
              p.size
            );
          }
        }
        ctx.restore();
      }

      // 左右のリアルビール瓶
      drawRealisticBeerBottle(
        ctx,
        width * (isPortrait ? 0.12 : 0.15),
        height * (isPortrait ? 0.86 : 0.9),
        isPortrait ? 0.32 : 0.52,
        bottleScale,
        shakeL,
        curStage !== 'climax',
        foamPress
      );
      drawRealisticBeerBottle(
        ctx,
        width * (isPortrait ? 0.88 : 0.85),
        height * (isPortrait ? 0.86 : 0.9),
        isPortrait ? -0.32 : -0.52,
        bottleScale,
        shakeR,
        curStage !== 'climax',
        foamPress
      );

      // 弾け飛ぶ王冠キャップ
      if (flyingCaps.length > 0) {
        ctx.save();
        flyingCaps.forEach((cap) => {
          cap.x += cap.vx * dt;
          cap.y += cap.vy * dt;
          cap.vy += 0.55 * dt;
          cap.rot += cap.vRot * dt;

          if (cap.y < height + 60) {
            ctx.save();
            ctx.translate(cap.x, cap.y);
            ctx.rotate(cap.rot);
            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-14, -6, 28, 12, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        });
        ctx.restore();
      }

      // カメラレンズに付着したビール水滴・泡演出
      if (curStage === 'climax' && lensDroplets.length > 0 && sprites) {
        const elapsed = nowMs - climaxStartTime;
        ctx.save();
        lensDroplets.forEach((ld) => {
          if (elapsed < ld.appearDelay) return;
          ld.alpha += (ld.targetAlpha - ld.alpha) * 0.08 * dt;
          ld.y += ld.vy * dt;
          ctx.globalAlpha = Math.min(0.85, ld.alpha);
          const sprite = ld.isFoam ? sprites.foam : sprites.drop;
          if (sprite) {
            ctx.drawImage(
              sprite,
              ld.x - ld.r,
              ld.y - ld.r,
              ld.r * 2,
              ld.r * 2
            );
          }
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
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
};

// ==========================================
// 最終結果発表シネマティック・オーバーレイモーダル
// ==========================================
const FinaleCeremonyModal = ({
  ceremony,
  rankedParticipants,
  dummyBeer,
  myPlayerResult,
  isHost,
  onReplayShower,
  onClose,
}) => {
  if (!ceremony) return null;
  const { stage, burstSeed } = ceremony;

  const winners = rankedParticipants.filter((p) => p.rank === 1);
  const myComment = myPlayerResult
    ? getPersonalizedComment(myPlayerResult)
    : null;
  const isMagicMode = Boolean(myComment?.isMagicTongue);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-stone-950/90">
      <RealisticBeerCinemaCanvas
        stage={stage}
        isMagicMode={isMagicMode}
        burstSeed={burstSeed}
      />

      {stage === 'climax' && <VictoryConfetti />}

      <div className="relative z-10 max-w-2xl w-full my-auto text-center space-y-5 py-6">
        {stage === 'intro' && (
          <div className="space-y-4 animate-pulse">
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-amber-400 text-amber-950 font-black text-sm tracking-widest shadow-lg">
              <Sparkles className="w-4 h-4" />
              <span>GRAND FINALE</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-black text-yellow-200 drop-shadow-lg">
              全4杯の利きビール集計完了！！
            </h2>
            <p className="text-amber-100 font-bold text-base sm:text-lg">
              今夜のナンバーワン「神の舌」は誰の手に…！？
            </p>
          </div>
        )}

        {stage === 'drumroll' && (
          <div
            className="space-y-5"
            style={{ animation: 'shakeHard 0.16s infinite' }}
          >
            <div className="w-28 h-28 mx-auto rounded-full bg-gradient-to-br from-yellow-300 via-amber-500 to-amber-700 flex items-center justify-center border-4 border-white shadow-[0_0_80px_rgba(251,191,36,0.95)]">
              <Trophy className="w-14 h-14 text-white" />
            </div>
            <h2 className="text-3xl sm:text-5xl font-black text-yellow-300 drop-shadow-lg">
              🥁 優勝者発表…！！
            </h2>
          </div>
        )}

        {stage === 'climax' && (
          <div
            className="bg-stone-950/85 backdrop-blur-md border-4 border-yellow-300 rounded-3xl p-6 sm:p-8 shadow-[0_0_100px_rgba(250,204,21,0.75)] space-y-5 text-white"
            style={{
              animation:
                'slamDown 0.5s cubic-bezier(0.22, 1.35, 0.36, 1) forwards',
            }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 text-amber-950 font-black text-xs sm:text-sm shadow">
              <Crown className="w-4 h-4 fill-current" />
              <span>CHAMPION CEREMONY 🍻 優勝ビールかけ！！</span>
            </div>

            {winners.length > 0 ? (
              <div className="space-y-2">
                <div className="text-xs sm:text-sm font-bold text-amber-200">
                  第1位（{TOTAL_CUPS}杯中 {winners[0].correctCount}杯正解）
                </div>
                <div className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-100 drop-shadow">
                  👑 {winners.map((w) => w.nickname).join(' ＆ ')} 👑
                </div>
              </div>
            ) : (
              <div className="text-xl font-black text-amber-200">
                回答提出者がいませんでした
              </div>
            )}

            {dummyBeer && (
              <div className="bg-purple-950/80 border-2 border-purple-400/70 rounded-2xl p-3.5 text-purple-100 text-xs sm:text-sm font-bold">
                👻 実は注がれていなかった「幻のダミー銘柄」：
                <span className="text-yellow-300 font-black text-base ml-1">
                  {dummyBeer}
                </span>
              </div>
            )}

            {!isHost && myPlayerResult && myComment && (
              <div
                className={`rounded-2xl p-4 border-2 text-left space-y-1.5 ${
                  myComment.isMagicTongue
                    ? 'bg-gradient-to-br from-purple-900/90 to-indigo-950/90 border-purple-300'
                    : 'bg-amber-900/60 border-amber-300/70'
                }`}
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="px-3 py-0.5 rounded-full bg-yellow-300 text-amber-950 font-black text-xs">
                    {myComment.badge}
                  </span>
                  <span className="text-sm font-black text-yellow-200">
                    あなたの順位：{myPlayerResult.rank}位（
                    {myPlayerResult.correctCount}/{TOTAL_CUPS}正解）
                  </span>
                </div>
                <p className="font-black text-sm sm:text-base text-white pt-1">
                  {myComment.mainComment}
                </p>
                <p className="text-xs text-amber-200/90">{myComment.subComment}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onReplayShower}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-sm shadow-lg transition"
              >
                <PartyPopper className="w-4 h-4" />
                <span>もう一度ビールかけ！！🍻</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-stone-800 hover:bg-stone-700 border border-amber-400/50 text-amber-100 font-black text-sm shadow-lg transition"
              >
                <span>ランキング詳細を見る</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// メインアプリケーションコンポーネント
// ==========================================
export default function App() {
  const initialFb = useMemo(() => resolveInitialFirebaseConfig(), []);
  const [fbState, setFbState] = useState(initialFb);
  const [fbPasteText, setFbPasteText] = useState('');
  const [fbSetupOpen, setFbSetupOpen] = useState(false);
  const [fbError, setFbError] = useState('');

  const [user, setUser] = useState(null);
  const [db, setDb] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const urlRoom = useMemo(() => extractRoomCodeFromLocation(), []);
  const [mode, setMode] = useState(urlRoom ? 'player' : 'landing'); // 'landing' | 'host' | 'player'
  const [roomCode, setRoomCode] = useState(urlRoom || '');
  const [joinCodeInput, setJoinCodeInput] = useState(urlRoom || '');

  // ルーム同期ステート
  const [roomData, setRoomData] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [uiNotice, setUiNotice] = useState('');

  // ホスト設定用ステート
  const [candidateBeers, setCandidateBeers] = useState(DEFAULT_BEERS);
  const [newBeerInput, setNewBeerInput] = useState('');
  const [hostCupAnswers, setHostCupAnswers] = useState(() =>
    makeDefaultHostSelections(DEFAULT_BEERS)
  );
  const [publicUrlInput, setPublicUrlInput] = useState(() =>
    getAutoDetectedPublicUrl()
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);

  // プレイヤー回答用ステート
  const [nickname, setNickname] = useState('');
  const [playerJoined, setPlayerJoined] = useState(false);
  const [myGuesses, setMyGuesses] = useState(() => makeEmptyCupMap());
  const [submitting, setSubmitting] = useState(false);

  // 演出モーダル用ステート
  const [activeCutIn, setActiveCutIn] = useState(null);
  const [finaleCeremony, setFinaleCeremony] = useState(null);
  const prevRevealedCupsRef = useRef([]);
  const prevFinaleDoneRef = useRef(false);

  // Firebase 初期化＆認証
  useEffect(() => {
    if (!fbState.config) {
      setUser({ uid: getOrCreateFallbackUid(), isLocalFallback: true });
      setDb(null);
      return;
    }

    try {
      const appName =
        fbState.source === 'custom'
          ? `beer_party_${fbState.config.projectId}`
          : '[DEFAULT]';
      const existing = getApps().find((a) => a.name === appName);
      const fbApp = existing || initializeApp(fbState.config, appName);
      const authInstance = getAuth(fbApp);
      const dbInstance = getFirestore(fbApp);
      setDb(dbInstance);
      setFbError('');

      const initAuth = async () => {
        try {
          if (
            fbState.source === 'env' &&
            typeof __initial_auth_token !== 'undefined' &&
            __initial_auth_token
          ) {
            await signInWithCustomToken(authInstance, __initial_auth_token);
          } else {
            await signInAnonymously(authInstance);
          }
        } catch (authErr) {
          // Anonymous Authが無効でもFirestoreルール次第で動作可能なためフォールバックUIDを設定
          setUser({ uid: getOrCreateFallbackUid(), isAnonFallback: true });
        }
      };
      initAuth();

      const unsub = onAuthStateChanged(authInstance, (u) => {
        if (u) {
          setUser(u);
        }
      });
      return () => unsub();
    } catch (err) {
      setFbError(`Firebase接続エラー: ${err.message}`);
    }
  }, [fbState]);

  const getRoomDocRef = ( database, code ) =>
    doc(database, 'artifacts', appId, 'public', 'data', 'rooms', code);

  const getParticipantsColRef = ( database, code ) =>
    collection(
      database,
      'artifacts',
      appId,
      'public',
      'data',
      'rooms',
      code,
      'participants'
    );

  // Firestore リアルタイム購読
  useEffect(() => {
    if (!db || !user || !roomCode) return;

    const roomRef = getRoomDocRef(db, roomCode);
    const partRef = getParticipantsColRef(db, roomCode);

    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setRoomData(data);
          if (Array.isArray(data.candidateBeers) && data.candidateBeers.length >= 4) {
            setCandidateBeers(data.candidateBeers);
          }
          if (data.correctBeersByCup) {
            setHostCupAnswers(data.correctBeersByCup);
          }
        } else if (mode === 'player') {
          setRoomData(null);
        }
      },
      (err) => {
        setFbError(`ルーム同期エラー: ${err.message}`);
      }
    );

    const unsubParts = onSnapshot(
      partRef,
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        setParticipants(list);

        if (user?.uid) {
          const me = list.find((p) => p.id === user.uid);
          if (me) {
            setPlayerJoined(true);
            if (me.nickname) setNickname(me.nickname);
            if (me.answers) setMyGuesses((prev) => ({ ...prev, ...me.answers }));
          }
        }
      },
      () => {}
    );

    return () => {
      unsubRoom();
      unsubParts();
    };
  }, [db, user, roomCode, mode]);

  // カップ正解発表およびグランドフィナーレ演出の自動トリガー検知
  useEffect(() => {
    if (!roomData) return;

    const currentRevealed = Array.isArray(roomData.revealedCups)
      ? roomData.revealedCups
      : [];
    const prevRevealed = prevRevealedCupsRef.current;

    if (currentRevealed.length > prevRevealed.length) {
      const newlyAdded = currentRevealed.find((c) => !prevRevealed.includes(c));
      if (newlyAdded) {
        const truthBeer = roomData.correctBeersByCup?.[newlyAdded] || '';
        const myAns = myGuesses?.[newlyAdded] || '';
        const isCorrect = Boolean(truthBeer && myAns === truthBeer);
        const correctPlayers = participants.filter(
          (p) => p.submitted && p.answers?.[newlyAdded] === truthBeer
        );

        setActiveCutIn({
          phase: 'rolling',
          cupLabel: newlyAdded,
          beerName: truthBeer,
          isPlayerView: mode === 'player',
          myGuess: myAns,
          isCorrect,
          correctCountPlayers: correctPlayers,
        });
        playSoundEffect('drumroll', soundEnabled);

        const timer = setTimeout(() => {
          setActiveCutIn((prev) =>
            prev && prev.cupLabel === newlyAdded
              ? { ...prev, phase: 'revealed' }
              : prev
          );
          if (mode === 'player') {
            playSoundEffect(isCorrect ? 'correct' : 'wrong', soundEnabled);
          } else {
            playSoundEffect(
              correctPlayers.length > 0 ? 'correct' : 'wrong',
              soundEnabled
            );
          }
        }, 1300);

        prevRevealedCupsRef.current = currentRevealed;
        return () => clearTimeout(timer);
      }
    }
    prevRevealedCupsRef.current = currentRevealed;
  }, [roomData, participants, myGuesses, mode, soundEnabled]);

  useEffect(() => {
    if (!roomData) return;
    const isFinale = roomData.status === 'finale';
    if (isFinale && !prevFinaleDoneRef.current) {
      prevFinaleDoneRef.current = true;
      launchFinaleSequence();
    } else if (!isFinale) {
      prevFinaleDoneRef.current = false;
    }
  }, [roomData?.status]);

  const launchFinaleSequence = () => {
    setActiveCutIn(null);
    setFinaleCeremony({ stage: 'intro', burstSeed: Date.now() });
    playSoundEffect('suspense', soundEnabled);

    setTimeout(() => {
      setFinaleCeremony((prev) =>
        prev ? { ...prev, stage: 'drumroll' } : null
      );
      playSoundEffect('drumroll_finale', soundEnabled);
      playSoundEffect('beer_pour_build', soundEnabled);
    }, 1150);

    setTimeout(() => {
      setFinaleCeremony((prev) =>
        prev ? { stage: 'climax', burstSeed: Date.now() } : null
      );
      playSoundEffect('beer_pop_shower', soundEnabled);
      playSoundEffect('fanfare', soundEnabled);
    }, 2850);
  };

  // Firebase設定保存ハンドラ
  const handleSaveCustomFirebase = () => {
    const parsed = parsePastedFirebaseConfig(fbPasteText);
    if (!parsed) {
      setFbError(
        'apiKey と projectId が見つかりませんでした。Firebaseコンソールの firebaseConfig コードをそのまま貼り付けてください。'
      );
      playSoundEffect('error', soundEnabled);
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_FB_CFG_KEY, JSON.stringify(parsed));
    } catch (e) {
      // ignore
    }
    setFbState({ config: parsed, source: 'custom', customCfg: parsed });
    setFbSetupOpen(false);
    setFbPasteText('');
    setUiNotice('Firebase設定を保存し、リアルタイム同期を有効化しました！');
  };

  // ホスト：新規ルーム作成
  const handleCreateHostRoom = async () => {
    getSharedAudioContext();
    const generated = Array.from({ length: 4 })
      .map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)])
      .join('');

    const initialAnswers = makeDefaultHostSelections(candidateBeers);
    const payload = {
      roomCode: generated,
      hostUid: user?.uid || 'host',
      status: 'tasting', // 'tasting' | 'revealing' | 'finale'
      candidateBeers,
      correctBeersByCup: initialAnswers,
      revealedCups: [],
      createdAt: Date.now(),
    };

    setLoadingRoom(true);
    try {
      if (db) {
        await setDoc(getRoomDocRef(db, generated), payload);
      } else {
        setRoomData(payload);
      }
      setRoomCode(generated);
      setHostCupAnswers(initialAnswers);
      setMode('host');
      prevRevealedCupsRef.current = [];
      prevFinaleDoneRef.current = false;
    } catch (err) {
      setFbError(`ルーム作成に失敗しました: ${err.message}`);
    } finally {
      setLoadingRoom(false);
    }
  };

  // ホスト：銘柄設定と正解カップ割り当ての保存
  const saveHostRoomConfig = async (nextBeers, nextCupMap) => {
    setCandidateBeers(nextBeers);
    setHostCupAnswers(nextCupMap);
    if (db && roomCode) {
      try {
        await updateDoc(getRoomDocRef(db, roomCode), {
          candidateBeers: nextBeers,
          correctBeersByCup: nextCupMap,
        });
      } catch (err) {
        setFbError(`設定の更新エラー: ${err.message}`);
      }
    } else if (roomData) {
      setRoomData((prev) => ({
        ...prev,
        candidateBeers: nextBeers,
        correctBeersByCup: nextCupMap,
      }));
    }
  };

  const handleTogglePresetBeer = (presetName) => {
    const exists = candidateBeers.includes(presetName);
    let nextBeers;
    if (exists) {
      if (candidateBeers.length <= 4) {
        setUiNotice('候補銘柄は最低4種類以上必要です（5種類でダミー1種になります）');
        return;
      }
      nextBeers = candidateBeers.filter((b) => b !== presetName);
    } else {
      nextBeers = [...candidateBeers, presetName];
    }
    const nextMap = { ...hostCupAnswers };
    CUP_LABELS.forEach((cup, i) => {
      if (!nextBeers.includes(nextMap[cup])) {
        nextMap[cup] = nextBeers[i % nextBeers.length] || '';
      }
    });
    saveHostRoomConfig(nextBeers, nextMap);
  };

  const handleAddCustomBeer = () => {
    const trimmed = newBeerInput.trim();
    if (!trimmed) return;
    if (candidateBeers.includes(trimmed)) {
      setNewBeerInput('');
      return;
    }
    const nextBeers = [...candidateBeers, trimmed];
    setNewBeerInput('');
    saveHostRoomConfig(nextBeers, hostCupAnswers);
  };

  const handleShuffleCups = () => {
    const pool = [...candidateBeers];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const shuffledMap = {};
    CUP_LABELS.forEach((cup, idx) => {
      shuffledMap[cup] = pool[idx % pool.length];
    });
    saveHostRoomConfig(candidateBeers, shuffledMap);
    setUiNotice('A〜Dの正解割り当てをランダムにシャッフルしました！（参加者には秘密です）');
  };

  // ホスト：カップ1つずつ正解発表
  const handleRevealCup = async (cupLabel) => {
    getSharedAudioContext();
    const current = Array.isArray(roomData?.revealedCups)
      ? roomData.revealedCups
      : [];
    if (current.includes(cupLabel)) return;
    const nextRevealed = [...current, cupLabel];

    if (db && roomCode) {
      await updateDoc(getRoomDocRef(db, roomCode), {
        status: 'revealing',
        revealedCups: nextRevealed,
      });
    } else {
      setRoomData((prev) => ({
        ...prev,
        status: 'revealing',
        revealedCups: nextRevealed,
      }));
    }
  };

  // ホスト：最終ランキング＆ビールかけフィナーレ発動
  const handleTriggerFinale = async () => {
    getSharedAudioContext();
    if (db && roomCode) {
      await updateDoc(getRoomDocRef(db, roomCode), {
        status: 'finale',
        revealedCups: CUP_LABELS,
      });
    } else {
      setRoomData((prev) => ({
        ...prev,
        status: 'finale',
        revealedCups: CUP_LABELS,
      }));
    }
  };

  // ホスト：リセットしてもう1回戦
  const handleResetRound = async () => {
    prevRevealedCupsRef.current = [];
    prevFinaleDoneRef.current = false;
    setFinaleCeremony(null);
    setActiveCutIn(null);
    if (db && roomCode) {
      await updateDoc(getRoomDocRef(db, roomCode), {
        status: 'tasting',
        revealedCups: [],
      });
    } else {
      setRoomData((prev) => ({
        ...prev,
        status: 'tasting',
        revealedCups: [],
      }));
    }
  };

  // プレイヤー：ルーム入室
  const handleJoinRoom = async (e) => {
    if (e) e.preventDefault();
    getSharedAudioContext();
    const code = joinCodeInput.trim().toUpperCase();
    const trimmedName = nickname.trim();
    if (!code || !trimmedName) {
      setUiNotice('ルームコードとニックネームを入力してください');
      return;
    }

    setLoadingRoom(true);
    try {
      if (db) {
        const snap = await getDoc(getRoomDocRef(db, code));
        if (!snap.exists()) {
          setUiNotice(`ルーム「${code}」が見つかりません。コードをご確認ください。`);
          playSoundEffect('error', soundEnabled);
          setLoadingRoom(false);
          return;
        }
        const uid = user?.uid || getOrCreateFallbackUid();
        const myRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'rooms',
          code,
          'participants',
          uid
        );
        const existingMe = await getDoc(myRef);
        if (existingMe.exists()) {
          await updateDoc(myRef, { nickname: trimmedName });
        } else {
          await setDoc(myRef, {
            nickname: trimmedName,
            answers: makeEmptyCupMap(),
            submitted: false,
            joinedAt: Date.now(),
          });
        }
      }
      setRoomCode(code);
      setPlayerJoined(true);
      setMode('player');
      setUiNotice('');
    } catch (err) {
      setFbError(`入室エラー: ${err.message}`);
    } finally {
      setLoadingRoom(false);
    }
  };

  // プレイヤー：予想選択＆提出
  const handleSelectBeerForCup = (cup, beerName) => {
    if (roomData?.status === 'finale') return;
    const alreadyRevealed = (roomData?.revealedCups || []).includes(cup);
    if (alreadyRevealed) return;

    setMyGuesses((prev) => {
      const next = { ...prev };
      // 他のカップで同じ銘柄を選んでいたら入れ替え・解除して重複防止しやすくする
      CUP_LABELS.forEach((otherCup) => {
        if (otherCup !== cup && next[otherCup] === beerName) {
          next[otherCup] = '';
        }
      });
      next[cup] = prev[cup] === beerName ? '' : beerName;
      return next;
    });
  };

  const handleSubmitGuesses = async () => {
    getSharedAudioContext();
    const unanswered = CUP_LABELS.filter((c) => !myGuesses[c]);
    if (unanswered.length > 0) {
      setUiNotice(`カップ ${unanswered.join('・')} の予想を選んでください！`);
      playSoundEffect('error', soundEnabled);
      return;
    }

    setSubmitting(true);
    try {
      const uid = user?.uid || getOrCreateFallbackUid();
      if (db && roomCode) {
        const myRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'rooms',
          roomCode,
          'participants',
          uid
        );
        await setDoc(
          myRef,
          {
            nickname: nickname.trim() || 'ゲスト',
            answers: myGuesses,
            submitted: true,
            submittedAt: Date.now(),
          },
          { merge: true }
        );
      } else {
        setParticipants((prev) => {
          const filtered = prev.filter((p) => p.id !== uid);
          return [
            ...filtered,
            {
              id: uid,
              nickname: nickname.trim() || 'ゲスト',
              answers: myGuesses,
              submitted: true,
            },
          ];
        });
      }
      playSoundEffect('magic', soundEnabled);
      setUiNotice('回答を提出しました！司会の正解発表をお楽しみに🍺');
    } catch (err) {
      setFbError(`提出エラー: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // 招待URLとQRコードURL生成
  const urlValidation = useMemo(
    () => classifyPublicUrl(publicUrlInput),
    [publicUrlInput]
  );

  const shareInviteUrl = useMemo(() => {
    if (!roomCode || urlValidation.status !== 'valid') return '';
    const base = urlValidation.cleanUrl;
    const cfgEncoded =
      fbState.source === 'custom' && fbState.customCfg
        ? encodeFirebaseCfgParam(fbState.customCfg)
        : '';
    const hashQuery = cfgEncoded
      ? `room=${encodeURIComponent(roomCode)}&cfg=${encodeURIComponent(cfgEncoded)}`
      : `room=${encodeURIComponent(roomCode)}`;
    return `${base}#${hashQuery}`;
  }, [roomCode, urlValidation, fbState]);

  const qrImageUrl = useMemo(() => {
    if (!shareInviteUrl) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(
      shareInviteUrl
    )}`;
  }, [shareInviteUrl]);

  // 集計・ランキング結果
  const activeBeers = roomData?.candidateBeers || candidateBeers;
  const activeTruthMap = roomData?.correctBeersByCup || hostCupAnswers;
  const revealedCups = roomData?.revealedCups || [];

  const { rankedParticipants, dummyBeer } = useMemo(
    () =>
      calculateRankingsAndResults(participants, activeTruthMap, activeBeers),
    [participants, activeTruthMap, activeBeers]
  );

  const myParticipantDoc = useMemo(
    () => participants.find((p) => p.id === user?.uid),
    [participants, user]
  );

  const myRankedResult = useMemo(
    () => rankedParticipants.find((p) => p.id === user?.uid) || null,
    [rankedParticipants, user]
  );

  const handleCopyInviteLink = () => {
    if (!shareInviteUrl) return;
    navigator.clipboard?.writeText(shareInviteUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-950 via-stone-950 to-amber-950 text-amber-50 relative overflow-x-hidden font-sans">
      <style>{`
        @keyframes riseBubble {
          0% { transform: translateY(0) scale(0.8); opacity: 0; }
          20% { opacity: 0.7; }
          100% { transform: translateY(-105vh) scale(1.25); opacity: 0; }
        }
        @keyframes fallConfetti {
          0% { transform: translateY(-5vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(108vh) rotate(720deg); opacity: 0.85; }
        }
        @keyframes fireworkBurst {
          0% { transform: translate(-50%, -50%) scale(0.15); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1.85); opacity: 0; }
        }
        @keyframes shakeHard {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          25% { transform: translate(-4px, 3px) rotate(-1.5deg); }
          50% { transform: translate(4px, -3px) rotate(1.5deg); }
          75% { transform: translate(-3px, -2px) rotate(-1deg); }
        }
        @keyframes slamDown {
          0% { transform: scale(1.35); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes stampSlam {
          0% { transform: scale(1.6) rotate(-6deg); opacity: 0; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes flashBang {
          0% { opacity: 0.9; }
          100% { opacity: 0; }
        }
        @keyframes spinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      <BeerBubblesBackground />

      {/* ヘッダーバー */}
      <header className="relative z-20 border-b border-amber-500/30 bg-stone-950/75 backdrop-blur-md sticky top-0">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {mode !== 'landing' && (
              <button
                type="button"
                onClick={() => setMode('landing')}
                className="p-1.5 rounded-xl bg-amber-900/50 hover:bg-amber-800/70 border border-amber-500/40 text-amber-200 transition"
                title="トップへ戻る"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-300 to-amber-500 flex items-center justify-center text-amber-950 shadow">
              <Beer className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black tracking-tight text-yellow-300 leading-none">
                利きビール王決定戦 🍺
              </h1>
              <p className="text-[11px] text-amber-200/80 font-bold mt-0.5">
                5種から注がれた4杯（A〜D）を当てろ！
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {roomCode && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-yellow-300 font-black text-xs">
                ROOM: {roomCode}
              </span>
            )}
            <button
              type="button"
              onClick={() => setFbSetupOpen((v) => !v)}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1 transition ${
                db
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                  : 'bg-amber-900/60 border-amber-400/50 text-amber-200'
              }`}
              title="Firebase通信設定"
            >
              <Database className="w-4 h-4" />
              <span className="hidden sm:inline">
                {db ? 'オンライン同期中' : 'DB設定'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                getSharedAudioContext();
                setSoundEnabled((v) => !v);
              }}
              className="p-2 rounded-xl bg-amber-900/60 hover:bg-amber-800/70 border border-amber-400/40 text-amber-100 transition"
              title={soundEnabled ? '効果音ON' : '効果音OFF'}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-yellow-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-stone-400" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Firebase設定ドロワー（GitHub Pages等の外部ホスティング用） */}
      {fbSetupOpen && (
        <div className="relative z-20 max-w-3xl mx-auto mt-4 px-4">
          <div className="bg-stone-900/95 border-2 border-amber-400/60 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-yellow-300 text-sm flex items-center gap-2">
                <Database className="w-4 h-4" />
                <span>Firebase リアルタイム同期設定（スマホ複数台参加用）</span>
              </h3>
              <button
                type="button"
                onClick={() => setFbSetupOpen(false)}
                className="text-amber-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-amber-100/85 leading-relaxed">
              GitHub Pages等で公開して複数スマホから同時接続する場合は、Firebaseコンソールのウェブアプリ設定（
              <code>const firebaseConfig = &#123; ... &#125;</code>
              ）をそのまま貼り付けて保存してください。QR招待リンクにも自動で接続情報が埋め込まれます。
            </p>
            <textarea
              rows={4}
              value={fbPasteText}
              onChange={(e) => setFbPasteText(e.target.value)}
              placeholder='apiKey: "AIza...", projectId: "your-project-id" などが含まれるテキストを貼り付け'
              className="w-full rounded-xl bg-stone-950 border border-amber-500/40 p-3 text-xs text-amber-100 font-mono focus:outline-none focus:border-yellow-300"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleSaveCustomFirebase}
                className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-amber-950 font-black text-xs shadow"
              >
                設定を保存して接続
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 通知・エラーバナー */}
      {(fbError || uiNotice) && (
        <div className="relative z-20 max-w-4xl mx-auto mt-3 px-4 space-y-2">
          {fbError && (
            <div className="bg-rose-950/90 border border-rose-400 rounded-xl px-4 py-2.5 text-xs text-rose-100 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                {fbError}
              </span>
              <button onClick={() => setFbError('')}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {uiNotice && (
            <div className="bg-amber-900/90 border border-yellow-300/70 rounded-xl px-4 py-2.5 text-xs text-yellow-100 flex items-center justify-between gap-2">
              <span className="font-bold">{uiNotice}</span>
              <button onClick={() => setUiNotice('')}>
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* メインコンテンツ */}
      <main className="relative z-10 max-w-5xl mx-auto px-4 py-6 pb-20">
        {/* ==================== 1. ランディング画面 ==================== */}
        {mode === 'landing' && (
          <div className="space-y-8">
            <div className="text-center space-y-3 pt-2">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-yellow-400/20 border border-yellow-300/50 text-yellow-200 font-black text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>ダミー銘柄1種が潜むスリリングな4杯ブラインド対決！</span>
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-100 drop-shadow">
                本物の「神の舌」は誰だ！？
              </h2>
              <p className="text-amber-100/85 text-sm sm:text-base max-w-2xl mx-auto font-bold">
                5種類のエントリー銘柄から、実際にカップ A・B・C・D に注がれるのは4種類だけ！
                注がれていない「幻の1本」に惑わされず全問正解を目指しましょう！
              </p>
            </div>

            {/* ラインナップ3D缶プレビュー */}
            <div className="bg-stone-900/75 border border-amber-500/30 rounded-3xl p-5">
              <div className="text-center text-xs font-black text-amber-300 mb-4 tracking-wider">
                🍺 本日のエントリー銘柄ラインナップ
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {candidateBeers.map((beer) => (
                  <div
                    key={beer}
                    className="bg-amber-950/50 border border-amber-500/30 rounded-2xl p-3 flex flex-col items-center text-center gap-2"
                  >
                    <BeerCanVisual beerName={beer} size="lg" />
                    <div className="font-black text-sm text-yellow-200">
                      {beer}
                    </div>
                    <div className="text-[11px] text-amber-200/75 font-bold leading-snug">
                      {getBeerFlavorHint(beer)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ホスト開始 or プレイヤー参加カード */}
            <div className="grid md:grid-cols-2 gap-5">
              <div className="bg-gradient-to-b from-amber-900/70 to-stone-900/90 border-2 border-yellow-400/70 rounded-3xl p-6 space-y-4 shadow-xl flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-400 text-amber-950 font-black text-xs">
                    <Crown className="w-3.5 h-3.5" />
                    <span>幹事・司会進行はこちら</span>
                  </div>
                  <h3 className="text-2xl font-black text-yellow-200">
                    パーティールームを開く
                  </h3>
                  <p className="text-xs text-amber-100/85 leading-relaxed font-bold">
                    正解の割り当て設定、QRコード招待、ドラムロール付きの1杯ずつ正解発表、クライマックスの優勝ビールかけ演出を操作できます。
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loadingRoom}
                  onClick={handleCreateHostRoom}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 hover:brightness-105 text-amber-950 font-black text-base shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>新しくルームを作成する</span>
                </button>
              </div>

              <form
                onSubmit={handleJoinRoom}
                className="bg-stone-900/85 border-2 border-amber-500/40 rounded-3xl p-6 space-y-4 shadow-xl"
              >
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-black text-xs">
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>回答チャレンジャーはこちら</span>
                </div>
                <h3 className="text-2xl font-black text-white">
                  ルームに参加して予想する
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-black text-amber-200 mb-1">
                      ルームコード（4文字）
                    </label>
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) =>
                        setJoinCodeInput(e.target.value.toUpperCase())
                      }
                      maxLength={8}
                      placeholder="例: K7P9"
                      className="w-full rounded-xl bg-stone-950 border border-amber-500/50 px-4 py-2.5 text-base font-black tracking-widest uppercase text-yellow-300 focus:outline-none focus:border-yellow-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-amber-200 mb-1">
                      あなたのニックネーム
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      maxLength={16}
                      placeholder="例: ビール大好き太郎"
                      className="w-full rounded-xl bg-stone-950 border border-amber-500/50 px-4 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-yellow-300"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loadingRoom}
                  className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-base shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <span>会場に入室する</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== 2. ホスト管理・進行画面 ==================== */}
        {mode === 'host' && (
          <div className="space-y-6">
            {/* QRコード＆ルーム招待パネル */}
            <div className="bg-stone-900/85 border-2 border-yellow-400/60 rounded-3xl p-5 sm:p-6 shadow-xl">
              <div className="grid md:grid-cols-3 gap-6 items-center">
                <div className="md:col-span-2 space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-full bg-yellow-400 text-amber-950 font-black text-xs">
                      司会進行コントロール
                    </span>
                    <span className="text-xs text-amber-200 font-bold">
                      ルームコード：
                      <strong className="text-xl text-yellow-300 tracking-widest ml-1">
                        {roomCode}
                      </strong>
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-amber-200 mb-1">
                      公開ページURL（QRコード生成用・GitHub Pages等のURL）
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={publicUrlInput}
                        onChange={(e) => setPublicUrlInput(e.target.value)}
                        placeholder="https://あなたのID.github.io/リポジトリ名/"
                        className="flex-1 rounded-xl bg-stone-950 border border-amber-500/50 px-3 py-2 text-xs text-amber-100 focus:outline-none focus:border-yellow-300"
                      />
                      {shareInviteUrl && (
                        <button
                          type="button"
                          onClick={handleCopyInviteLink}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-xs flex items-center gap-1.5 shrink-0"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>コピー済</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span>招待URLコピー</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {urlValidation.message && (
                      <p className="text-[11px] text-amber-300 mt-1 font-bold">
                        ※ {urlValidation.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center">
                  {qrImageUrl ? (
                    <div className="bg-white p-3 rounded-2xl shadow-lg text-center space-y-1.5">
                      <img
                        src={qrImageUrl}
                        alt="Room Invite QR"
                        className="w-36 h-36 mx-auto rounded-lg cursor-pointer"
                        onClick={() => setQrZoomOpen(true)}
                      />
                      <button
                        type="button"
                        onClick={() => setQrZoomOpen(true)}
                        className="text-[11px] font-black text-amber-900 flex items-center justify-center gap-1 mx-auto hover:underline"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>QRを拡大表示</span>
                      </button>
                    </div>
                  ) : (
                    <div className="w-full py-6 px-4 rounded-2xl border border-dashed border-amber-500/40 text-center text-xs text-amber-200/75 font-bold">
                      <QrCode className="w-8 h-8 mx-auto mb-1.5 opacity-60" />
                      公開URLを入力すると参加用QRコードが表示されます
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 候補銘柄＆カップA〜D正解セット（ネタバレ防止アコーディオン風） */}
            <details className="bg-stone-900/85 border border-amber-500/40 rounded-3xl p-5 group">
              <summary className="cursor-pointer font-black text-yellow-200 flex items-center justify-between list-none">
                <span className="flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-yellow-300" />
                  <span>
                    出題銘柄とカップ A〜D の正解設定（プロジェクター投影時は閉じておけます）
                  </span>
                </span>
                <span className="text-xs px-3 py-1 rounded-full bg-amber-800/70 text-amber-100">
                  クリックで開閉
                </span>
              </summary>

              <div className="mt-5 space-y-5 border-t border-amber-500/20 pt-4">
                {/* プリセット銘柄ワンタップ切替 */}
                <div className="space-y-2">
                  <div className="text-xs font-black text-amber-200">
                    エントリー候補銘柄（現在 {activeBeers.length} 種類 ／ 4杯分を超える銘柄が「ダミー」になります）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PLANNED_BEER_PRESETS.map((preset) => {
                      const active = activeBeers.includes(preset);
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleTogglePresetBeer(preset)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition ${
                            active
                              ? 'bg-amber-400 text-amber-950 border-white shadow'
                              : 'bg-stone-950 text-amber-200/70 border-amber-500/30 hover:border-amber-400'
                          }`}
                        >
                          <span>{active ? '✓' : '+'}</span>
                          <span>{preset}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 pt-1 max-w-md">
                    <input
                      type="text"
                      value={newBeerInput}
                      onChange={(e) => setNewBeerInput(e.target.value)}
                      placeholder="その他の銘柄を追加..."
                      className="flex-1 rounded-xl bg-stone-950 border border-amber-500/40 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomBeer}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-600 text-white font-black text-xs"
                    >
                      銘柄追加
                    </button>
                  </div>
                </div>

                {/* カップA〜Dの正解セレクト */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-black text-amber-200">
                      各カップ（A〜D）に実際に注いだ正解銘柄
                    </span>
                    <button
                      type="button"
                      onClick={handleShuffleCups}
                      className="px-3 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-700 text-yellow-200 font-black text-xs flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>ランダムに割り当てる</span>
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {CUP_LABELS.map((cup) => (
                      <div
                        key={cup}
                        className="bg-stone-950/90 border border-amber-500/40 rounded-2xl p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="w-7 h-7 rounded-full bg-yellow-400 text-amber-950 font-black text-sm flex items-center justify-center">
                            {cup}
                          </span>
                          <BeerCanVisual
                            beerName={activeTruthMap[cup]}
                            size="sm"
                          />
                        </div>
                        <select
                          value={activeTruthMap[cup] || ''}
                          onChange={(e) => {
                            const nextMap = {
                              ...activeTruthMap,
                              [cup]: e.target.value,
                            };
                            saveHostRoomConfig(activeBeers, nextMap);
                          }}
                          className="w-full rounded-xl bg-amber-950 border border-amber-500/50 px-2.5 py-2 text-xs font-black text-yellow-200"
                        >
                          {activeBeers.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {dummyBeer && (
                    <div className="text-xs text-purple-200 bg-purple-950/60 border border-purple-400/40 rounded-xl px-3.5 py-2 font-bold">
                      👻 現在のダミー銘柄（どのカップにも注がれない銘柄）：
                      <strong className="text-yellow-300 ml-1">
                        {dummyBeer}
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            </details>

            {/* 参加者ステータス一覧 */}
            <div className="bg-stone-900/85 border border-amber-500/40 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-black text-lg text-yellow-200 flex items-center gap-2">
                  <Users className="w-5 h-5 text-yellow-300" />
                  <span>
                    参加チャレンジャー（{participants.length}名 ／ 提出済{' '}
                    {participants.filter((p) => p.submitted).length}名）
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={handleResetRound}
                  className="text-xs font-bold text-amber-300 hover:text-white underline"
                >
                  発表状態をリセット
                </button>
              </div>

              {participants.length === 0 ? (
                <p className="text-xs text-amber-200/70 font-bold py-4 text-center">
                  まだ参加者が入室していません。QRコードまたはルームコード「{roomCode}」を案内してください！
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {participants.map((p) => (
                    <div
                      key={p.id}
                      className={`rounded-2xl px-3.5 py-2.5 border flex items-center justify-between ${
                        p.submitted
                          ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-100'
                          : 'bg-stone-950/70 border-amber-500/30 text-amber-200'
                      }`}
                    >
                      <span className="font-black text-sm truncate">
                        {p.nickname}
                      </span>
                      <span
                        className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
                          p.submitted
                            ? 'bg-emerald-500 text-stone-950'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {p.submitted ? '提出OK！' : 'テイスティング中…'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ドラムロール正解発表＆優勝ビールかけ発動パネル */}
            <div className="bg-gradient-to-b from-amber-900/75 to-stone-900/95 border-2 border-yellow-400 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xl font-black text-yellow-200 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-yellow-300" />
                  <span>正解発表＆クライマックス演出</span>
                </h3>
                <span className="text-xs text-amber-200 font-bold">
                  1杯ずつドラムロールで発表して会場を盛り上げましょう！
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {CUP_LABELS.map((cup) => {
                  const isRevealed = revealedCups.includes(cup);
                  const truth = activeTruthMap[cup];
                  return (
                    <div
                      key={cup}
                      className={`rounded-2xl p-4 border-2 text-center space-y-3 transition ${
                        isRevealed
                          ? 'bg-amber-950/90 border-yellow-300 shadow-lg'
                          : 'bg-stone-950/80 border-amber-500/40'
                      }`}
                    >
                      <div className="w-11 h-11 mx-auto rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 text-amber-950 font-black text-xl flex items-center justify-center shadow">
                        {cup}
                      </div>
                      {isRevealed ? (
                        <div className="space-y-1.5">
                          <BeerCanVisual beerName={truth} size="md" />
                          <div className="font-black text-sm text-yellow-300">
                            {truth}
                          </div>
                          <div className="text-[11px] text-emerald-300 font-bold">
                            発表済み ✓
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRevealCup(cup)}
                          className="w-full py-2.5 px-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-amber-950 font-black text-xs shadow transition"
                        >
                          🥁 カップ {cup} を発表！
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTriggerFinale}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 hover:brightness-105 text-amber-950 font-black text-base sm:text-lg shadow-[0_0_40px_rgba(250,204,21,0.5)] flex items-center justify-center gap-2.5 transition"
                >
                  <Trophy className="w-6 h-6" />
                  <span>
                    🏆 最終ランキング発表 ＆ 優勝ビールかけを発動！！ 🍻
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 3. プレイヤー参加・予想画面 ==================== */}
        {mode === 'player' && !playerJoined && (
          <form
            onSubmit={handleJoinRoom}
            className="max-w-md mx-auto bg-stone-900/90 border-2 border-yellow-400/70 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-2xl font-black text-yellow-200 text-center">
              利きビール会場に入室 🍺
            </h2>
            <div>
              <label className="block text-xs font-black text-amber-200 mb-1">
                ルームコード
              </label>
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                className="w-full rounded-xl bg-stone-950 border border-amber-500/50 px-4 py-2.5 text-lg font-black tracking-widest uppercase text-yellow-300"
              />
            </div>
            <div>
              <label className="block text-xs font-black text-amber-200 mb-1">
                ニックネーム
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="みんなに表示される名前"
                className="w-full rounded-xl bg-stone-950 border border-amber-500/50 px-4 py-2.5 text-sm font-bold text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-yellow-400 hover:bg-yellow-300 text-amber-950 font-black text-base shadow-lg"
            >
              テイスティング開始！
            </button>
          </form>
        )}

        {mode === 'player' && playerJoined && (
          <div className="space-y-6">
            <div className="bg-stone-900/85 border border-amber-500/40 rounded-3xl p-4 sm:p-5 flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="text-xs text-amber-300 font-bold">
                  チャレンジャー
                </div>
                <div className="text-xl font-black text-yellow-200">
                  {nickname} さん
                </div>
              </div>
              <div className="text-right">
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black ${
                    myParticipantDoc?.submitted
                      ? 'bg-emerald-500 text-stone-950'
                      : 'bg-amber-500/20 border border-amber-400/50 text-yellow-200'
                  }`}
                >
                  {myParticipantDoc?.submitted ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>予想提出済み（再提出で変更可）</span>
                    </>
                  ) : (
                    <span>A〜D の4杯を選んで提出してください</span>
                  )}
                </span>
              </div>
            </div>

            {/* カップA〜Dの銘柄選択カード */}
            <div className="space-y-4">
              {CUP_LABELS.map((cup) => {
                const selectedBeer = myGuesses[cup];
                const isRevealed = revealedCups.includes(cup);
                const truthBeer = activeTruthMap[cup];
                const isHit = isRevealed && selectedBeer === truthBeer;

                return (
                  <div
                    key={cup}
                    className={`rounded-3xl p-4 sm:p-5 border-2 transition ${
                      isRevealed
                        ? isHit
                          ? 'bg-emerald-950/75 border-emerald-400'
                          : 'bg-rose-950/65 border-rose-400/70'
                        : selectedBeer
                        ? 'bg-stone-900/90 border-yellow-400/80'
                        : 'bg-stone-900/75 border-amber-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 text-amber-950 font-black text-xl flex items-center justify-center shadow">
                          {cup}
                        </span>
                        <div>
                          <div className="font-black text-base text-white">
                            カップ {cup} の予想
                          </div>
                          <div className="text-xs font-bold text-amber-200/80">
                            {selectedBeer
                              ? `選択中：${selectedBeer}`
                              : '下の候補から1つタップして選択'}
                          </div>
                        </div>
                      </div>

                      {isRevealed && (
                        <div className="px-3 py-1 rounded-xl bg-stone-950/80 border border-yellow-300/60 text-xs font-black">
                          正解：
                          <span className="text-yellow-300 ml-1">
                            {truthBeer}
                          </span>
                          <span className="ml-2">
                            {isHit ? '⭕ 正解！' : '❌ 不正解'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {activeBeers.map((beer) => {
                        const isSelected = selectedBeer === beer;
                        const usedInOtherCup = CUP_LABELS.find(
                          (c) => c !== cup && myGuesses[c] === beer
                        );
                        return (
                          <button
                            key={beer}
                            type="button"
                            disabled={isRevealed || roomData?.status === 'finale'}
                            onClick={() => handleSelectBeerForCup(cup, beer)}
                            className={`rounded-2xl p-2.5 border-2 flex flex-col items-center text-center gap-1.5 transition ${
                              isSelected
                                ? 'bg-yellow-400 text-amber-950 border-white shadow-lg scale-[1.02]'
                                : usedInOtherCup
                                ? 'bg-stone-950/40 text-amber-200/45 border-amber-500/20'
                                : 'bg-stone-950/80 text-amber-100 border-amber-500/30 hover:border-amber-300'
                            }`}
                          >
                            <BeerCanVisual beerName={beer} size="sm" />
                            <div className="font-black text-xs leading-tight">
                              {beer}
                            </div>
                            {usedInOtherCup && !isSelected && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200">
                                カップ{usedInOtherCup}で選択中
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

            {roomData?.status !== 'finale' && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitGuesses}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-300 hover:brightness-105 text-amber-950 font-black text-base sm:text-lg shadow-xl flex items-center justify-center gap-2 transition"
              >
                <CheckCircle2 className="w-6 h-6" />
                <span>
                  {myParticipantDoc?.submitted
                    ? '予想内容を更新する'
                    : 'この予想でファイナルアンサー！！🍺'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* ==================== 共通：最終ランキング＆講評ボード ==================== */}
        {roomData?.status === 'finale' && (
          <div className="mt-8 bg-stone-900/90 border-2 border-yellow-400 rounded-3xl p-5 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h3 className="text-2xl font-black text-yellow-300 flex items-center gap-2">
                <Trophy className="w-6 h-6" />
                <span>最終結果ランキング</span>
              </h3>
              <button
                type="button"
                onClick={launchFinaleSequence}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-xs flex items-center gap-1.5 shadow"
              >
                <PartyPopper className="w-4 h-4" />
                <span>ビールかけ演出を再生</span>
              </button>
            </div>

            {dummyBeer && (
              <div className="bg-purple-950/75 border border-purple-400/60 rounded-2xl p-3.5 text-xs sm:text-sm font-bold text-purple-100">
                👻 注がれていなかったダミー銘柄：
                <strong className="text-yellow-300 ml-1">{dummyBeer}</strong>
              </div>
            )}

            <div className="space-y-3">
              {rankedParticipants.map((p) => {
                const comment = getPersonalizedComment(p);
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl p-4 border-2 space-y-2 ${
                      p.rank === 1
                        ? 'bg-gradient-to-r from-amber-900/80 via-yellow-900/50 to-amber-900/80 border-yellow-300'
                        : 'bg-stone-950/80 border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`px-3 py-1 rounded-full font-black text-xs ${
                            p.rank === 1
                              ? 'bg-yellow-300 text-amber-950'
                              : 'bg-amber-800 text-amber-100'
                          }`}
                        >
                          {p.rank === 1 ? '👑 第1位' : `第${p.rank}位`}
                        </span>
                        <span className="font-black text-base sm:text-lg text-white">
                          {p.nickname}
                        </span>
                        {comment && (
                          <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-yellow-200">
                            {comment.badge}
                          </span>
                        )}
                      </div>
                      <div className="font-black text-lg text-yellow-300">
                        {p.correctCount} / {TOTAL_CUPS} 正解
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {CUP_LABELS.map((cup) => {
                        const ans = p.answers?.[cup] || '未回答';
                        const truth = activeTruthMap[cup];
                        const hit = ans === truth;
                        return (
                          <div
                            key={cup}
                            className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border ${
                              hit
                                ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
                                : 'bg-stone-900 border-stone-700 text-stone-300'
                            }`}
                          >
                            <span className="font-black mr-1">{cup}:</span>
                            <span>{ans}</span>
                            <span className="ml-1">{hit ? '⭕' : '❌'}</span>
                          </div>
                        );
                      })}
                    </div>

                    {comment && (
                      <p className="text-xs text-amber-200/90 font-bold pt-1">
                        💬 {comment.mainComment}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* QR拡大モーダル */}
      {qrZoomOpen && qrImageUrl && (
        <div
          onClick={() => setQrZoomOpen(false)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-stone-900 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl"
          >
            <div className="font-black text-lg text-amber-900">
              スマホのカメラで読み取って参加！
            </div>
            <img
              src={qrImageUrl}
              alt="Zoomed QR"
              className="w-64 h-64 mx-auto"
            />
            <div className="bg-amber-100 rounded-xl py-2 px-3 font-black text-amber-950 text-sm">
              ルームコード：{roomCode}
            </div>
            <button
              type="button"
              onClick={() => setQrZoomOpen(false)}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-amber-950 font-black text-sm"
            >
              閉じる
            </button>
          </div>
        </div>
      )}

      {/* 1杯ずつのドラムロール正解発表カットインモーダル */}
      <CupRevealCutInModal
        cutIn={activeCutIn}
        onClose={() => setActiveCutIn(null)}
      />

      {/* 最終発表＆優勝ビールかけシネマティックモーダル */}
      <FinaleCeremonyModal
        ceremony={finaleCeremony}
        rankedParticipants={rankedParticipants}
        dummyBeer={dummyBeer}
        myPlayerResult={myRankedResult}
        isHost={mode === 'host'}
        onReplayShower={() => {
          playSoundEffect('beer_pop_shower', soundEnabled);
          setFinaleCeremony({ stage: 'climax', burstSeed: Date.now() });
        }}
        onClose={() => setFinaleCeremony(null)}
      />
    </div>
  );
}
