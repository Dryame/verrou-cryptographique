import { useId } from 'react';

export type GoldMedallionName =
  | 'facebook'
  | 'x'
  | 'youtube'
  | 'phone'
  | 'map'
  | 'mail'
  | 'lock'
  | 'shield'
  | 'file'
  | 'zap'
  | 'key'
  | 'refresh';

interface GoldMedallionIconProps {
  name: GoldMedallionName;
  className?: string;
}

export function GoldMedallionIcon({
  name,
  className = 'fl-gold-medallion-svg'
}: GoldMedallionIconProps) {
  const uid = useId().replace(/:/g, '');
  const ringGradId = `fl-gm-ring-${uid}`;
  const glyphGradId = `fl-gm-glyph-${uid}`;

  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={ringGradId} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff2a8" />
          <stop offset="28%" stopColor="#f2bf34" />
          <stop offset="62%" stopColor="#b87811" />
          <stop offset="86%" stopColor="#e8b228" />
          <stop offset="100%" stopColor="#fff09d" />
        </linearGradient>
        <linearGradient id={glyphGradId} x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff3b2" />
          <stop offset="42%" stopColor="#f2c037" />
          <stop offset="78%" stopColor="#c78816" />
          <stop offset="100%" stopColor="#f9d86c" />
        </linearGradient>
      </defs>

      <circle
        cx="24"
        cy="24"
        r="21"
        fill="#032111"
        stroke={`url(#${ringGradId})`}
        strokeWidth="3.2"
      />
      <circle
        cx="24"
        cy="24"
        r="18.2"
        stroke="rgba(255, 242, 175, 0.28)"
        strokeWidth="0.8"
      />

      {name === 'facebook' && (
        <path
          d="M26.2 35V25.2H29.5L30 21.4H26.2V19C26.2 17.9 26.5 17.1 28.1 17.1H30.2V13.7C29.8 13.6 28.6 13.5 27.2 13.5C24.2 13.5 22.2 15.3 22.2 18.6V21.4H18.8V25.2H22.2V35H26.2Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'x' && (
        <path
          d="M29.9 14H33.2L26 22.3L34.5 34H27.8L22.6 27L16.6 34H13.3L21 25.1L12.9 14H19.8L24.5 20.4L29.9 14ZM28.7 32H30.5L18.7 15.9H16.8L28.7 32Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'youtube' && (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M34.3 17.2C33.9 15.7 32.7 14.5 31.2 14.1C28.5 13.4 24 13.4 24 13.4C24 13.4 19.5 13.4 16.8 14.1C15.3 14.5 14.1 15.7 13.7 17.2C13 19.9 13 24 13 24C13 24 13 28.1 13.7 30.8C14.1 32.3 15.3 33.5 16.8 33.9C19.5 34.6 24 34.6 24 34.6C24 34.6 28.5 34.6 31.2 33.9C32.7 33.5 33.9 32.3 34.3 30.8C35 28.1 35 24 35 24C35 24 35 19.9 34.3 17.2ZM21.8 28.2V19.8L28.6 24L21.8 28.2Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'phone' && (
        <path
          d="M32.4 27.6C30.8 27.6 29.3 27.3 27.9 26.8C27.4 26.6 26.9 26.7 26.6 27.1L24.5 29.7C21.4 28.2 18.8 25.6 17.3 22.5L19.9 20.4C20.3 20.1 20.4 19.5 20.2 19.1C19.7 17.7 19.4 16.2 19.4 14.6C19.4 13.7 18.7 13 17.8 13H14.6C13.7 13 13 13.7 13 14.6C13 25.3 21.7 34 32.4 34C33.3 34 34 33.3 34 32.4V29.2C34 28.3 33.3 27.6 32.4 27.6Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'map' && (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M24 12.2C18.8 12.2 14.6 16.3 14.6 21.4C14.6 28.3 24 35.8 24 35.8C24 35.8 33.4 28.3 33.4 21.4C33.4 16.3 29.2 12.2 24 12.2ZM24 25C22 25 20.4 23.4 20.4 21.4C20.4 19.4 22 17.8 24 17.8C26 17.8 27.6 19.4 27.6 21.4C27.6 23.4 26 25 24 25Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'mail' && (
        <g>
          <rect x="12.8" y="16" width="22.4" height="16" rx="2.4" fill={`url(#${glyphGradId})`} />
          <path
            d="M13.8 17.2L24 25L34.2 17.2"
            stroke="#032111"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.2 30.8L20.4 24.4M33.8 30.8L27.6 24.4"
            stroke="#032111"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      )}

      {name === 'lock' && (
        <g>
          <path
            d="M18.2 21V18.2C18.2 15 20.8 12.5 24 12.5C27.2 12.5 29.8 15 29.8 18.2V21"
            stroke={`url(#${glyphGradId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <rect x="14.5" y="20.6" width="19" height="14.4" rx="3" fill={`url(#${glyphGradId})`} />
          <circle cx="24" cy="26.8" r="2.1" fill="#032111" />
          <rect x="23" y="27.8" width="2" height="4" rx="1" fill="#032111" />
        </g>
      )}

      {name === 'shield' && (
        <g>
          <path
            d="M24 11.8L34.5 16.2V23.4C34.5 29.9 29.9 34.4 24 36.2C18.1 34.4 13.5 29.9 13.5 23.4V16.2L24 11.8Z"
            fill={`url(#${glyphGradId})`}
          />
          <path
            d="M19.3 23.9L22.5 27.1L29 20.6"
            stroke="#032111"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {name === 'file' && (
        <g>
          <path
            d="M16.5 12.6H26.8L32.2 18V33.6C32.2 34.6 31.4 35.4 30.4 35.4H16.5C15.5 35.4 14.7 34.6 14.7 33.6V14.4C14.7 13.4 15.5 12.6 16.5 12.6Z"
            fill={`url(#${glyphGradId})`}
          />
          <path d="M26.5 12.8V18.2H31.9" fill="#032111" fillOpacity="0.32" />
          <rect x="18.2" y="22.2" width="10.8" height="2.2" rx="1.1" fill="#032111" />
          <rect x="18.2" y="26.6" width="10.8" height="2.2" rx="1.1" fill="#032111" />
          <rect x="18.2" y="30.8" width="6.8" height="2.1" rx="1" fill="#032111" />
        </g>
      )}

      {name === 'zap' && (
        <path
          d="M26.4 11.8L15.2 25.8H23.1L21.6 36.2L32.8 22.2H24.9L26.4 11.8Z"
          fill={`url(#${glyphGradId})`}
        />
      )}

      {name === 'key' && (
        <g>
          <circle
            cx="18.6"
            cy="24"
            r="5.6"
            stroke={`url(#${glyphGradId})`}
            strokeWidth="3.2"
          />
          <path
            d="M24 24H35M31.5 24V28.2M34.5 24V27.2"
            stroke={`url(#${glyphGradId})`}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}

      {name === 'refresh' && (
        <g>
          <path
            d="M32.6 22C31.7 17.7 27.9 14.5 23.4 14.5C18.3 14.5 14.2 18.6 14.2 23.7M15.4 26C16.3 30.3 20.1 33.5 24.6 33.5C29.7 33.5 33.8 29.4 33.8 24.3"
            stroke={`url(#${glyphGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path d="M29.4 21.8H33.5V17.6" stroke={`url(#${glyphGradId})`} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18.6 26.2H14.5V30.4" stroke={`url(#${glyphGradId})`} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
