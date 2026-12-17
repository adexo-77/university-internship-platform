import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiApiError, getCoverLetter } from '../../api/ai';
import { useAiStatus } from '../../hooks/useAiStatus';
import { ApplyForm } from './ApplyForm';

vi.mock('../../hooks/useAiStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../hooks/useAiStatus')>();
  return { ...actual, useAiStatus: vi.fn() };
});

vi.mock('../../api/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/ai')>();
  return { ...actual, getCoverLetter: vi.fn() };
});

const baseStatus = {
  enabled: true,
  consented: true,
  consent_at: null,
  remaining_quota: 10,
  daily_limit: 10,
};

function mockStatus(overrides: Partial<typeof baseStatus>) {
  vi.mocked(useAiStatus).mockReturnValue({
    status: { ...baseStatus, ...overrides },
    isLoading: false,
    isSaving: false,
    error: null,
    refetch: vi.fn(),
    setConsent: vi.fn(),
  });
}

function renderForm(onSubmit = vi.fn(), error: string | null = null) {
  return render(<ApplyForm internshipId={7} onSubmit={onSubmit} error={error} />);
}

describe('ApplyForm Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStatus({ enabled: false });
  });

  it('blocks submit and shows error when cover letter is empty', () => {
    const handleSubmit = vi.fn();
    renderForm(handleSubmit);
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(screen.getByText('Cover letter is required.')).toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('submits valid trimmed cover letter', () => {
    const handleSubmit = vi.fn();
    renderForm(handleSubmit);
    fireEvent.change(screen.getByLabelText(/cover letter/i), {
      target: { value: '  I am very interested in this engineering role.  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(handleSubmit).toHaveBeenCalledWith('I am very interested in this engineering role.');
  });

  it('displays error message from props', () => {
    renderForm(vi.fn(), 'You have already applied to this internship');
    expect(screen.getByText('You have already applied to this internship')).toBeInTheDocument();
  });

  it('hides the draft button when AI is disabled', () => {
    mockStatus({ enabled: false });
    renderForm();
    expect(screen.queryByRole('button', { name: /draft with ai/i })).not.toBeInTheDocument();
  });

  it('hides the draft button when enabled but not consented', () => {
    mockStatus({ consented: false });
    renderForm();
    expect(screen.queryByRole('button', { name: /draft with ai/i })).not.toBeInTheDocument();
  });

  it('fills an empty field on success and shows the AI notice', async () => {
    mockStatus({});
    vi.mocked(getCoverLetter).mockResolvedValueOnce({ text: 'Draft text.', source: 'ai' });
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: /draft with ai/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/cover letter/i)).toHaveValue('Draft text.');
      expect(screen.getByText(/AI-generated draft/i)).toBeInTheDocument();
    });
  });

  it('requires confirmation before replacing a non-empty field', async () => {
    mockStatus({});
    vi.mocked(getCoverLetter).mockResolvedValueOnce({ text: 'Draft text.', source: 'ai' });
    renderForm();
    fireEvent.change(screen.getByLabelText(/cover letter/i), {
      target: { value: 'Existing text' },
    });
    fireEvent.click(screen.getByRole('button', { name: /draft with ai/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Existing text');

    fireEvent.click(screen.getByRole('button', { name: /use draft/i }));
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveValue('Draft text.');
    });
  });

  it('shows an unavailable message and leaves the field untouched', async () => {
    mockStatus({});
    vi.mocked(getCoverLetter).mockResolvedValueOnce({ text: null, source: 'unavailable' });
    renderForm();
    fireEvent.change(screen.getByLabelText(/cover letter/i), {
      target: { value: 'Existing text' },
    });
    fireEvent.click(screen.getByRole('button', { name: /draft with ai/i }));
    expect(await screen.findByText(/AI draft is unavailable right now/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/cover letter/i)).toHaveValue('Existing text');
  });

  it('shows the limit message on 429', async () => {
    mockStatus({});
    vi.mocked(getCoverLetter).mockRejectedValueOnce(
      new AiApiError(
        'Daily AI usage limit reached for your account.',
        429,
        'AI_USER_LIMIT_EXCEEDED'
      )
    );
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: /draft with ai/i }));
    expect(
      await screen.findByText(/Daily AI limit reached. Please try again tomorrow/i)
    ).toBeInTheDocument();
  });
});
