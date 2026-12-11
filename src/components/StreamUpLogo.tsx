import React from 'react';

export function StreamUpLogo({
  size = 28,
  variant = 'signal_arrow',
}: {
  size?: number;
  variant?: 'signal_arrow' | 'minimal_pulse';
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="36"
        height="36"
        rx="9"
        fill={variant === 'minimal_pulse' ? '#FF5A1F' : '#121218'}
        stroke={variant === 'minimal_pulse' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.12)'}
      />
      {variant === 'signal_arrow' ? (
        <>
          <path
            d="M8.5 16.5C8.5 11.2533 12.7533 7 18 7C23.2467 7 27.5 11.2533 27.5 16.5"
            stroke="#FF5A1F"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M11.8 16.8C11.8 13.3758 14.5758 10.6 18 10.6C21.4242 10.6 24.2 13.3758 24.2 16.8"
            stroke="#FF5A1F"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M18 28V15M18 15L13.5 19.5M18 15L22.5 19.5"
            stroke="#FAFAFA"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="18" cy="12" r="2.6" fill="#08080A" />
          <path
            d="M18 27V16M18 16L13 21M18 16L23 21"
            stroke="#08080A"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
