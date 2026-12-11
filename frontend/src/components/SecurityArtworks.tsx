import { useId } from 'react';

export function EncryptPadlockArtwork({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgGlow = `fl-enc-glow-${uid}`;
  const orbBg = `fl-enc-orb-${uid}`;
  const docGrad = `fl-enc-doc-${uid}`;
  const lockBody = `fl-enc-lock-${uid}`;
  const shackleGrad = `fl-enc-shackle-${uid}`;
  const goldRim = `fl-enc-gold-${uid}`;

  return (
    <svg viewBox="0 0 320 220" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={bgGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#d2f3df" stopOpacity="0.92" />
          <stop offset="68%" stopColor="#e8f7ee" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={orbBg} cx="45%" cy="40%" r="58%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#ddf3e5" />
          <stop offset="100%" stopColor="#c2ead2" />
        </radialGradient>
        <linearGradient id={docGrad} x1="90" y1="26" x2="188" y2="156" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eef6f1" />
        </linearGradient>
        <linearGradient id={lockBody} x1="162" y1="90" x2="238" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1ca858" />
          <stop offset="52%" stopColor="#096030" />
          <stop offset="100%" stopColor="#032b15" />
        </linearGradient>
        <linearGradient id={shackleGrad} x1="176" y1="48" x2="224" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#35c470" />
          <stop offset="55%" stopColor="#0a6030" />
          <stop offset="100%" stopColor="#05381b" />
        </linearGradient>
        <linearGradient id={goldRim} x1="150" y1="60" x2="248" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe57f" />
          <stop offset="50%" stopColor="#f7b908" />
          <stop offset="100%" stopColor="#d98c00" />
        </linearGradient>
      </defs>

      <circle cx="160" cy="108" r="96" fill={`url(#${bgGlow})`} />
      <circle cx="158" cy="104" r="68" fill={`url(#${orbBg})`} />

      {/* Back golden orbital ring */}
      <path
        d="M84 128C70 98 106 66 168 62C220 58 256 76 250 104"
        stroke={`url(#${goldRim})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.45"
      />

      {/* Crisp white document sheet */}
      <g filter="drop-shadow(0 12px 22px rgba(7, 56, 30, 0.12))">
        <rect
          x="96"
          y="30"
          width="94"
          height="118"
          rx="14"
          fill={`url(#${docGrad})`}
          stroke="#d5e9dd"
          strokeWidth="1.6"
        />
        <rect x="113" y="49" width="50" height="7" rx="3.5" fill="#ccd8d1" />
        <rect x="113" y="65" width="60" height="6" rx="3" fill="#d9e4de" />
        <rect x="113" y="80" width="56" height="6" rx="3" fill="#d9e4de" />
        <rect x="113" y="95" width="46" height="6" rx="3" fill="#e2ebe6" />
        <rect x="113" y="110" width="40" height="6" rx="3" fill="#e2ebe6" />
      </g>

      {/* 3D Emerald & Gold Padlock */}
      <g filter="drop-shadow(0 16px 24px rgba(4, 37, 20, 0.28))">
        <path
          d="M178 96V74C178 60.2 189.2 49 203 49C216.8 49 228 60.2 228 74V96"
          stroke={`url(#${shackleGrad})`}
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M178 94V74C178 60.2 189.2 49 203 49C216.8 49 228 60.2 228 74V94"
          stroke="#72e8a4"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.55"
        />
        <rect
          x="164"
          y="92"
          width="78"
          height="68"
          rx="16"
          fill={`url(#${lockBody})`}
          stroke="#198d4b"
          strokeWidth="1.8"
        />
        <rect
          x="167"
          y="95"
          width="72"
          height="62"
          rx="13.5"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.2"
        />
        <circle cx="203" cy="119" r="8.2" fill={`url(#${goldRim})`} />
        <path d="M199.4 124.5L197 141H209L206.6 124.5H199.4Z" fill={`url(#${goldRim})`} />
      </g>

      {/* Front glowing golden orbital ring */}
      <path
        d="M84 128C96 168 164 186 226 164C258 152 266 126 250 104"
        stroke={`url(#${goldRim})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity="0.96"
      />

      {/* Floating mint & gold accents matching the mockup */}
      <rect x="64" y="106" width="12" height="12" rx="3" transform="rotate(-12 64 106)" fill="#f2b705" opacity="0.9" />
      <rect x="254" y="54" width="10" height="10" rx="2.5" transform="rotate(14 254 54)" fill="#f2b705" opacity="0.88" />
      <rect x="266" y="138" width="12" height="12" rx="3" transform="rotate(-10 266 138)" fill="#58b97e" opacity="0.72" />
      <circle cx="82" cy="56" r="4" fill="#8ad8aa" opacity="0.75" />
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
