import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiApiError, getStudyCoach } from '../../api/ai';
import { useAiStatus } from '../../hooks/useAiStatus';
import { StudyCoachCard } from './StudyCoachCard';

vi.mock('../../hooks/useAiStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../hooks/useAiStatus')>();
  return { ...actual, useAiStatus: vi.fn() };
});

vi.mock('../../api/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/ai')>();
  return { ...actual, getStudyCoach: vi.fn() };
});

const baseStatus = {
  enabled: true,
  consented: true,
  consent_at: null,
  remaining_quota: 10,
  daily_limit: 10,
};

function mockHook(overrides: Partial<ReturnType<typeof useAiStatus>>) {
  vi.mocked(useAiStatus).mockReturnValue({
    status: baseStatus,
    isLoading: false,
    isSaving: false,
    error: null,
    refetch: vi.fn(),
    setConsent: vi.fn(),
    ...overrides,
  });
}

describe('StudyCoachCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a loading line while status loads', () => {
    mockHook({ isLoading: true, status: null });
    render(<StudyCoachCard />);
    expect(screen.getByText(/checking ai availability/i)).toBeInTheDocument();
  });

  it('shows the account-settings hint when enabled but not consented', () => {
    mockHook({ status: { ...baseStatus, consented: false } });
    render(<StudyCoachCard />);
    expect(screen.getByText(/enable ai assistance in account settings/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /get coach note/i })).not.toBeInTheDocument();
  });

  it('shows the disabled line when AI is off', () => {
    mockHook({ status: { ...baseStatus, enabled: false } });
    render(<StudyCoachCard />);
    expect(screen.getByText(/disabled by the platform administrator/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /get coach note/i })).not.toBeInTheDocument();
  });

  it('fetches and renders an AI note when enabled and consented', async () => {
    mockHook({});
    vi.mocked(getStudyCoach).mockResolvedValueOnce({ text: 'You are on track.', source: 'ai' });
    render(<StudyCoachCard />);

    fireEvent.click(screen.getByRole('button', { name: /get coach note/i }));

    await waitFor(() => {
      expect(getStudyCoach).toHaveBeenCalled();
      expect(screen.getByText('You are on track.')).toBeInTheDocument();
      expect(screen.getByText(/AI-generated draft. Check it before use./i)).toBeInTheDocument();
    });
  });

  it('shows a clear message on 429', async () => {
    mockHook({});
    vi.mocked(getStudyCoach).mockRejectedValueOnce(
      new AiApiError(
        'Daily AI usage limit reached for your account.',
        429,
        'AI_USER_LIMIT_EXCEEDED'
      )
    );
    render(<StudyCoachCard />);

    fireEvent.click(screen.getByRole('button', { name: /get coach note/i }));

    expect(
      await screen.findByText(/daily ai limit reached. please try again tomorrow/i)
    ).toBeInTheDocument();
  });
});
