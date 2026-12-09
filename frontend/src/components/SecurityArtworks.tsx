import { useId } from 'react';

export function EncryptPadlockArtwork({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgGlow = `fl-enc-glow-${uid}`;
  const docGrad = `fl-enc-doc-${uid}`;
  const lockBody = `fl-enc-lock-${uid}`;
  const goldRim = `fl-enc-gold-${uid}`;

  return (
    <svg viewBox="0 0 320 220" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={bgGlow} cx="54%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#26d06b" stopOpacity="0.26" />
          <stop offset="60%" stopColor="#f2b705" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#f5faf7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={docGrad} x1="95" y1="22" x2="210" y2="170" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e8f5ed" />
        </linearGradient>
        <linearGradient id={lockBody} x1="165" y1="90" x2="245" y2="172" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1ca858" />
          <stop offset="55%" stopColor="#09542b" />
          <stop offset="100%" stopColor="#042915" />
        </linearGradient>
        <linearGradient id={goldRim} x1="150" y1="60" x2="248" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe57f" />
          <stop offset="50%" stopColor="#f2b705" />
          <stop offset="100%" stopColor="#c48600" />
        </linearGradient>
      </defs>

      <ellipse cx="166" cy="110" rx="134" ry="96" fill={`url(#${bgGlow})`} />

      {/* Back envelope wing */}
      <path
        d="M90 54L185 24C192 22 199 26 202 33L230 116C232 123 228 131 221 133L126 163C119 165 111 161 109 154L81 71C79 64 83 56 90 54Z"
        fill="#d5efe0"
        opacity="0.72"
      />

      {/* Crisp translucent document */}
      <g filter="drop-shadow(0 14px 24px rgba(7, 56, 30, 0.14))">
        <rect
          x="104"
          y="26"
          width="102"
          height="130"
          rx="14"
          fill={`url(#${docGrad})`}
          stroke="#c5e3d1"
          strokeWidth="1.8"
        />
        <rect x="122" y="48" width="54" height="7" rx="3.5" fill="#8cc9a6" />
        <rect x="122" y="65" width="66" height="6" rx="3" fill="#bce2cb" />
        <rect x="122" y="80" width="60" height="6" rx="3" fill="#bce2cb" />
        <rect x="122" y="95" width="44" height="6" rx="3" fill="#d3ecdd" />
        <circle cx="176" cy="126" r="14" fill="#e5f6ec" stroke="#85c8a1" strokeWidth="1.5" />
        <path d="M170 126.5L174 130.5L183 121.5" stroke="#0d743c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Golden orbital protection arc */}
      <path
        d="M84 128C96 168 158 188 220 166C256 153 276 127 272 104"
        stroke={`url(#${goldRim})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.92"
      />

      {/* 3D Emerald & Gold Padlock */}
      <g filter="drop-shadow(0 14px 22px rgba(4, 37, 20, 0.28))">
        <path
          d="M180 96V76C180 61.6 191.2 50.5 205 50.5C218.8 50.5 230 61.6 230 76V96"
          stroke="#134e2e"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M180 96V76C180 61.6 191.2 50.5 205 50.5C218.8 50.5 230 61.6 230 76V96"
          stroke="#5ee395"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.7"
        />
        <rect
          x="166"
          y="94"
          width="78"
          height="68"
          rx="16"
          fill={`url(#${lockBody})`}
          stroke={`url(#${goldRim})`}
          strokeWidth="2.4"
        />
        <circle cx="205" cy="121" r="8.5" fill={`url(#${goldRim})`} />
        <path d="M201 127L198.5 142H211.5L209 127H201Z" fill={`url(#${goldRim})`} />
      </g>

      {/* Subtle floating security particles */}
      <rect x="66" y="102" width="12" height="12" rx="3" transform="rotate(-18 66 102)" fill="#77d69e" opacity="0.6" />
      <circle cx="256" cy="56" r="5" fill="#f2b705" opacity="0.8" />
      <circle cx="78" cy="58" r="4" fill="#1ca858" opacity="0.45" />
    </svg>
  );
}

export function DecryptPadlockArtwork({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgGlow = `fl-dec-glow-${uid}`;
  const docGrad = `fl-dec-doc-${uid}`;
  const lockBody = `fl-dec-lock-${uid}`;
  const goldRim = `fl-dec-gold-${uid}`;

  return (
    <svg viewBox="0 0 340 230" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={bgGlow} cx="52%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#1bc464" stopOpacity="0.32" />
          <stop offset="65%" stopColor="#f2b705" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#f5faf7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={docGrad} x1="100" y1="22" x2="220" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eaf7ef" />
        </linearGradient>
        <linearGradient id={lockBody} x1="184" y1="90" x2="270" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#23b963" />
          <stop offset="52%" stopColor="#0a5a2e" />
          <stop offset="100%" stopColor="#032212" />
        </linearGradient>
        <linearGradient id={goldRim} x1="172" y1="62" x2="272" y2="182" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffea8a" />
          <stop offset="52%" stopColor="#f2b705" />
          <stop offset="100%" stopColor="#bd8100" />
        </linearGradient>
      </defs>

      <ellipse cx="174" cy="115" rx="146" ry="102" fill={`url(#${bgGlow})`} />

      {/* Outer translucent emerald envelope */}
      <path
        d="M84 54L194 22C202 20 211 25 213 33L244 128C246 136 241 144 233 147L123 179C115 181 107 176 105 168L74 73C72 65 76 56 84 54Z"
        fill="#a3e3be"
        opacity="0.58"
      />

      {/* Document card */}
      <g filter="drop-shadow(0 16px 26px rgba(6, 54, 28, 0.16))">
        <rect
          x="104"
          y="28"
          width="110"
          height="138"
          rx="15"
          fill={`url(#${docGrad})`}
          stroke="#bde2cd"
          strokeWidth="2"
        />
        <rect x="123" y="52" width="58" height="7" rx="3.5" fill="#7dc69c" />
        <rect x="123" y="70" width="72" height="6" rx="3" fill="#b4dfc5" />
        <rect x="123" y="86" width="68" height="6" rx="3" fill="#b4dfc5" />
        <rect x="123" y="102" width="54" height="6" rx="3" fill="#cdebd9" />
        <rect x="123" y="118" width="44" height="6" rx="3" fill="#cdebd9" />
      </g>

      {/* Golden verification arc */}
      <path
        d="M80 132C94 176 164 196 238 172C276 159 294 132 288 106"
        stroke={`url(#${goldRim})`}
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.95"
      />

      {/* 3D Glossy Padlock (Slightly unlocked/verifying posture) */}
      <g filter="drop-shadow(0 16px 24px rgba(3, 30, 15, 0.3))">
        <path
          d="M200 94V72C200 57.6 211.6 46 226 46C240.4 46 252 57.6 252 72V84"
          stroke="#0f4729"
          strokeWidth="10.5"
          strokeLinecap="round"
        />
        <path
          d="M200 94V72C200 57.6 211.6 46 226 46C240.4 46 252 57.6 252 72V84"
          stroke="#6ae89e"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.72"
        />
        <rect
          x="184"
          y="92"
          width="84"
          height="74"
          rx="18"
          fill={`url(#${lockBody})`}
          stroke={`url(#${goldRim})`}
          strokeWidth="2.6"
        />
        <circle cx="226" cy="121" r="9.5" fill={`url(#${goldRim})`} />
        <path d="M221.5 128L218.5 145H233.5L230.5 128H221.5Z" fill={`url(#${goldRim})`} />
      </g>

      {/* Floating security facets */}
      <rect x="66" y="106" width="14" height="14" rx="3.5" transform="rotate(-16 66 106)" fill="#52cf86" opacity="0.62" />
      <circle cx="276" cy="54" r="5.5" fill="#f2b705" opacity="0.86" />
      <circle cx="88" cy="48" r="4" fill="#189852" opacity="0.45" />
    </svg>
  );
}
