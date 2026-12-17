import React from 'react';
import { cn } from '../../lib/cn';
import { BrandMark } from './BrandMark';

export type BrandVariant = 'lockup' | 'stacked' | 'mark' | 'wordmark';
export type BrandDescriptor = 'short' | 'full';
export type BrandTone = 'default' | 'reverse' | 'mono';

export interface BrandProps {
  variant?: BrandVariant;
  size?: 'sm' | 'md' | 'lg';
  tone?: BrandTone;
  showTagline?: boolean;
  descriptor?: BrandDescriptor;
  className?: string;
}

const DESCRIPTOR_TEXT: Record<BrandDescriptor, string> = {
  short: 'Learning & Internship Platform',
  full: 'University Learning & Internship Platform',
};

const TAGLINE_TEXT = 'From Learning to Opportunity.';

function getToneTextClasses(tone: BrandTone) {
  switch (tone) {
    case 'reverse':
      return {
        uni: 'text-chalk',
        path: 'text-petrol-tint',
        descriptor: 'text-chalk',
        tagline: 'text-petrol-tint',
      };
    case 'mono':
      return { uni: 'text-ink', path: 'text-ink', descriptor: 'text-ink', tagline: 'text-ink' };
    default:
      return {
        uni: 'text-ink',
        path: 'text-petrol',
        descriptor: 'text-pencil',
        tagline: 'text-petrol',
      };
  }
}

function getToneMarkTone(tone: BrandTone) {
  switch (tone) {
    case 'reverse':
      return 'reverse';
    case 'mono':
      return 'mono';
    default:
      return 'default';
  }
}

export const Brand: React.FC<BrandProps> = ({
  variant = 'lockup',
  size = 'md',
  tone = 'default',
  showTagline = false,
  descriptor = 'short',
  className,
}) => {
  const toneText = getToneTextClasses(tone);
  const markTone = getToneMarkTone(tone);
  const isStacked = variant === 'stacked';

  const markStacked = { sm: 'h-[46px] w-[54px]', md: 'h-[52px] w-[61px]', lg: 'h-[60px] w-[70px]' }[
    size
  ];
  const markLockup = 'h-[36px] w-[42px]';

  const wordmark = (
    <span
      className={cn(
        'font-bold tracking-[-0.03em] leading-tight select-none font-[IBM_Plex_Sans]',
        isStacked ? 'text-[32px]' : 'text-[20px]'
      )}
    >
      <span className={toneText.uni}>Uni</span>
      <span className={toneText.path}>Path</span>
    </span>
  );

  const mark = (titled: boolean) => (
    <BrandMark
      kind="full"
      tone={markTone}
      className={isStacked ? markStacked : markLockup}
      {...(titled ? { title: 'UniPath' } : {})}
    />
  );

  const gap = 'gap-[10px]';

  if (variant === 'mark') {
    return (
      <div className={cn('flex flex-col items-start', className)} data-testid="platform-brand">
        {mark(true)}
      </div>
    );
  }

  if (variant === 'wordmark') {
    return (
      <div className={cn('flex flex-col items-start', className)} data-testid="platform-brand">
        {wordmark}
      </div>
    );
  }

  if (isStacked) {
    return (
      <div
        className={cn('flex flex-col items-center', gap, 'select-none', className)}
        data-testid="platform-brand"
      >
        {mark(false)}
        {wordmark}
        <span className={cn('text-xs leading-tight', toneText.descriptor)}>
          {DESCRIPTOR_TEXT[descriptor]}
        </span>
        {showTagline && (
          <span className={cn('font-medium italic leading-tight', toneText.tagline)}>
            {TAGLINE_TEXT}
          </span>
        )}
      </div>
    );
  }

  // lockup: horizontal mark (36 px) vertically centred against a two-line text block
  return (
    <div
      className={cn('flex items-center', gap, 'select-none', className)}
      data-testid="platform-brand"
    >
      {mark(false)}
      <div className="flex flex-col leading-[1.25]">
        {wordmark}
        <span className={cn('text-xs leading-tight', toneText.descriptor)}>
          {DESCRIPTOR_TEXT.short}
        </span>
      </div>
    </div>
  );
};
