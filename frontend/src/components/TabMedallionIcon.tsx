import { useId } from 'react';
import type { WorkspaceTabId } from '../data/workspaceNavigation';

interface TabMedallionIconProps {
  tab: WorkspaceTabId;
  active?: boolean;
  className?: string;
}

export function TabMedallionIcon({
  tab,
  active = false,
  className = 'ws-medallion-svg'
}: TabMedallionIconProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `fl-med-${uid}`;
  const strokePaint = active ? '#052915' : `url(#${gradId})`;
  const fillPaint = active ? '#052915' : `url(#${gradId})`;
  const bgFill = active ? 'rgba(5, 41, 21, 0.1)' : '#041d10';
  const dotFill = active ? '#f8ca18' : '#041d10';

  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff099" />
          <stop offset="35%" stopColor="#f2c024" />
          <stop offset="68%" stopColor="#d49514" />
          <stop offset="100%" stopColor="#fae06e" />
        </linearGradient>
      </defs>

      <circle cx="24" cy="24" r="20.5" fill={bgFill} stroke={strokePaint} strokeWidth="3.2" />

      {tab === 'chiffrer' && (
        <g>
          <path
            d="M24 13.5C17.1 13.5 11.8 17.7 11.8 23C11.8 25.4 13 27.6 15 29.3L13.6 34.4L19.1 31.7C20.6 32.2 22.3 32.5 24 32.5C30.9 32.5 36.2 28.3 36.2 23C36.2 17.7 30.9 13.5 24 13.5Z"
            fill={fillPaint}
          />
          <circle cx="18.6" cy="23" r="1.8" fill={dotFill} />
          <circle cx="24" cy="23" r="1.8" fill={dotFill} />
          <circle cx="29.4" cy="23" r="1.8" fill={dotFill} />
        </g>
      )}

      {tab === 'dechiffrer' && (
        <g>
          <rect x="12.5" y="16" width="23" height="16.5" rx="2.5" fill={fillPaint} />
          <path
            d="M13.5 17.2L24 25.2L34.5 17.2"
            stroke={dotFill}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 31.2L20.3 24.4M34 31.2L27.7 24.4"
            stroke={dotFill}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      )}

      {tab === 'contacts' && (
        <g fill={fillPaint}>
          <circle cx="24" cy="18.2" r="5.6" />
          <path d="M13.6 33.8C13.6 28.6 18.2 25.2 24 25.2C29.8 25.2 34.4 28.6 34.4 33.8C34.4 34.6 33.7 35.2 32.8 35.2H15.2C14.3 35.2 13.6 34.6 13.6 33.8Z" />
        </g>
      )}

      {tab === 'coffre' && (
        <g>
          <rect x="15.5" y="12.5" width="19.5" height="23" rx="2.6" fill={fillPaint} />
          <rect x="12" y="16" width="4.8" height="2.4" rx="1" fill={fillPaint} />
          <rect x="12" y="22.8" width="4.8" height="2.4" rx="1" fill={fillPaint} />
          <rect x="12" y="29.6" width="4.8" height="2.4" rx="1" fill={fillPaint} />
          <circle cx="26.2" cy="20.6" r="3" fill={dotFill} />
          <path d="M21 29.2C21 26.4 23.3 24.6 26.2 24.6C29.1 24.6 31.4 26.4 31.4 29.2H21Z" fill={dotFill} />
        </g>
      )}

      {tab === 'parametres' && (
        <g>
          <path
            d="M24 12.2L26.3 15.2L30 14.3L30.8 18L34.4 19.3L33.4 23L35.4 26.2L32.4 28.7L32.7 32.5L28.9 33L26.7 36.2L23.2 34.6L19.6 36.1L17.6 32.9L13.8 32.3L14.2 28.5L11.3 26L13.4 22.8L12.5 19.1L16.1 17.9L17 14.2L20.7 15.2L24 12.2Z"
            fill={fillPaint}
          />
          <circle cx="24" cy="24" r="4.6" fill={dotFill} />
        </g>
      )}

      {tab === 'aide' && (
        <g>
          <path
            d="M18.8 19.2C18.8 16.3 21.1 14.2 24.2 14.2C27.2 14.2 29.6 16.2 29.6 19C29.6 21.3 28.2 22.8 26.4 23.9C25 24.7 24.4 25.5 24.4 27.1V27.6"
            stroke={strokePaint}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <circle cx="24.3" cy="33.2" r="2.2" fill={fillPaint} />
        </g>
      )}
    </svg>
  );
}
