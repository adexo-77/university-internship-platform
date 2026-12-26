import React from 'react';
import { cn } from '../../lib/cn';

export type BrandMarkKind = 'full' | 'icon';
export type BrandMarkTone = 'default' | 'reverse' | 'mono';

export interface BrandMarkProps {
  kind: BrandMarkKind;
  tone?: BrandMarkTone;
  className?: string;
  title?: string;
}

const fullMarkPaths = (
  <g strokeWidth="18" strokeLinejoin="round" strokeLinecap="round" fill="none">
    <path d="M40 60V92A34 34 0 0 0 108 92V60" />
  </g>
);

const iconMarkPaths = (
  <g strokeWidth="20" strokeLinejoin="round" strokeLinecap="round" fill="none">
    <path d="M42 28V88A38 38 0 0 0 118 88V28" />
  </g>
);

const fullMarkPathStroke = (
  <g strokeWidth="11" strokeLinecap="round" fill="none">
    <path d="M14 118C54 130 96 104 126 62" />
  </g>
);

const iconMarkPathStroke = (
  <g strokeWidth="14" strokeLinecap="round" fill="none">
    <path d="M16 134C56 142 112 106 146 42" />
  </g>
);

const fullMarkCapBand = <path d="M112 49V60C112 65 148 65 148 60V49Z" fill="currentColor" />;

const fullMarkCapBoard = <polygon points="94,40 130,28 166,40 130,52" fill="currentColor" />;

const fullMarkTassel = (
  <g strokeWidth="3" strokeLinecap="round" fill="none">
    <path d="M163 41V58" />
    <circle cx="163" cy="61" r="4" fill="currentColor" />
  </g>
);

const fullMarkMask = (
  <mask id="unipath-gap-full" maskUnits="userSpaceOnUse">
    <rect x="0" y="0" width="176" height="150" fill="white" />
    <path
      d="M14 118C54 130 96 104 126 62"
      strokeWidth="21"
      stroke="black"
      fill="none"
      strokeLinecap="round"
    />
  </mask>
);

const iconMarkMask = (
  <mask id="unipath-gap-icon" maskUnits="userSpaceOnUse">
    <rect x="0" y="0" width="160" height="160" fill="white" />
    <path
      d="M16 134C56 142 112 106 146 42"
      strokeWidth="26"
      stroke="black"
      fill="none"
      strokeLinecap="round"
    />
  </mask>
);

function getToneClasses(tone: BrandMarkTone) {
  switch (tone) {
    case 'reverse':
      return {
        wrapper: 'text-chalk',
        uStroke: 'text-chalk',
        pathStroke: 'text-petrol-tint',
        capFill: 'text-chalk',
      };
    case 'mono':
      return {
        wrapper: 'text-ink',
        uStroke: 'text-ink',
        pathStroke: 'text-ink',
        capFill: 'text-ink',
      };
    default:
      return {
        wrapper: 'text-ink',
        uStroke: 'text-ink',
        pathStroke: 'text-petrol',
        capFill: 'text-ink',
      };
  }
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  kind,
  tone = 'default',
  className,
  title,
}) => {
  const toneClasses = getToneClasses(tone);
  const isFull = kind === 'full';
  const viewBox = isFull ? '0 0 176 150' : '0 0 160 160';
  const maskId = isFull ? 'unipath-gap-full' : 'unipath-gap-icon';
  const paths = isFull ? fullMarkPaths : iconMarkPaths;
  const pathStroke = isFull ? fullMarkPathStroke : iconMarkPathStroke;
  const mask = isFull ? fullMarkMask : iconMarkMask;
  const capElements = isFull ? (
    <>
      {fullMarkCapBand}
      {fullMarkCapBoard}
      {fullMarkTassel}
    </>
  ) : null;

  const a11yProps: { role?: 'img'; 'aria-label'?: string; 'aria-hidden'?: boolean } = title
    ? { role: 'img', 'aria-label': title }
    : { 'aria-hidden': true };

  return (
    <svg
      viewBox={viewBox}
      className={cn('inline-block select-none', className)}
      {...a11yProps}
      focusable="false"
    >
      <defs>{mask}</defs>
      <g className={toneClasses.wrapper} stroke="currentColor" fill="currentColor">
        <g className={toneClasses.uStroke}>{paths}</g>
        <g className={toneClasses.pathStroke} mask={`url(#${maskId})`}>
          {pathStroke}
        </g>
        <g className={toneClasses.capFill}>{capElements}</g>
      </g>
    </svg>
  );
};
