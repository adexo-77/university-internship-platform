import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Brand } from './Brand';
import { BrandMark } from './BrandMark';

describe('Brand Component', () => {
  it('default lockup renders horizontal mark beside wordmark and short descriptor', () => {
    render(<Brand />);
    const container = screen.getByTestId('platform-brand');
    expect(container).toHaveClass('items-center');
    expect(container).toHaveClass('gap-[10px]');
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('viewBox', '0 0 176 150');
    expect(svg).toHaveClass('h-[36px] w-[42px]');
    expect(screen.getByText('Uni').parentElement).toHaveClass('text-[20px]');
    expect(screen.getByText('Learning & Internship Platform')).toBeInTheDocument();
    expect(screen.queryByText('From Learning to Opportunity.')).not.toBeInTheDocument();
  });

  it('lockup mark is vertically centred against two-line text block', () => {
    render(<Brand variant="lockup" descriptor="short" />);
    const textBlock = screen.getByText('Learning & Internship Platform').parentElement;
    expect(textBlock).toHaveClass('flex-col');
    expect(textBlock).toHaveTextContent('Uni');
    expect(textBlock).toHaveTextContent('Path');
    expect(textBlock).toHaveTextContent('Learning & Internship Platform');
  });

  it('stacked renders centred mark above wordmark, full descriptor and tagline', () => {
    render(<Brand variant="stacked" size="lg" descriptor="full" showTagline />);
    const container = screen.getByTestId('platform-brand');
    expect(container).toHaveClass('items-center');
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('h-[60px] w-[70px]');
    expect(screen.getByText('Uni').parentElement).toHaveClass('text-[32px]');
    expect(screen.getByText('University Learning & Internship Platform')).toBeInTheDocument();
    expect(screen.getByText('From Learning to Opportunity.')).toBeInTheDocument();
  });

  it('stacked does not render tagline when showTagline is false', () => {
    render(<Brand variant="stacked" showTagline={false} />);
    expect(screen.queryByText('From Learning to Opportunity.')).not.toBeInTheDocument();
  });

  it('mark variant renders titled svg with role img and aria-label', () => {
    render(<Brand variant="mark" />);
    const svg = screen.getByRole('img', { name: 'UniPath' });
    expect(svg).toHaveAttribute('viewBox', '0 0 176 150');
    expect(svg).toHaveAttribute('aria-label', 'UniPath');
    const mask = svg.querySelector('mask[id="unipath-gap-full"]');
    expect(mask).toBeInTheDocument();
  });

  it('BrandMark icon kind renders icon viewBox with gap mask', () => {
    render(<BrandMark kind="icon" title="UniPath" />);
    const svg = screen.getByRole('img', { name: 'UniPath' });
    expect(svg).toHaveAttribute('viewBox', '0 0 160 160');
    expect(svg.querySelector('mask[id="unipath-gap-icon"]')).toBeInTheDocument();
  });

  it('renders reverse tone with chalk and petrol-tint', () => {
    render(<Brand tone="reverse" />);
    const uni = screen.getByText('Uni');
    const path = screen.getByText('Path');
    expect(uni).toHaveClass('text-chalk');
    expect(path).toHaveClass('text-petrol-tint');
  });

  it('renders mono tone with ink only', () => {
    render(<Brand tone="mono" />);
    const uni = screen.getByText('Uni');
    const path = screen.getByText('Path');
    expect(uni).toHaveClass('text-ink');
    expect(path).toHaveClass('text-ink');
  });

  it('wordmark has no uppercase class', () => {
    render(<Brand />);
    const uni = screen.getByText('Uni');
    expect(uni).not.toHaveClass('uppercase');
  });

  it('mark is decorative (aria-hidden) in lockup and stacked', () => {
    for (const variant of ['lockup', 'stacked'] as const) {
      const { container } = render(<Brand variant={variant} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('mark alone has role img and aria-label', () => {
    render(<Brand variant="mark" />);
    const mark = screen.getByRole('img', { name: 'UniPath' });
    expect(mark).toHaveAttribute('role', 'img');
    expect(mark).toHaveAttribute('aria-label', 'UniPath');
  });

  it('wordmark variant shows only wordmark, no mark or descriptor', () => {
    render(<Brand variant="wordmark" />);
    expect(screen.getByText('Uni')).toBeInTheDocument();
    expect(screen.getByText('Path')).toBeInTheDocument();
    expect(screen.queryByText('Learning & Internship Platform')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'UniPath' })).not.toBeInTheDocument();
  });
});
