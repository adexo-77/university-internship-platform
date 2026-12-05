import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiApiError, askCourseQa } from '../../api/ai';
import { useAiStatus } from '../../hooks/useAiStatus';
import { CourseQaCard } from './CourseQaCard';

vi.mock('../../hooks/useAiStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../hooks/useAiStatus')>();
  return { ...actual, useAiStatus: vi.fn() };
});

vi.mock('../../api/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/ai')>();
  return { ...actual, askCourseQa: vi.fn() };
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

describe('CourseQaCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is hidden while loading', () => {
    mockHook({ isLoading: true, status: null });
    const { container } = render(<CourseQaCard courseId={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden when AI is disabled', () => {
    mockHook({ status: { ...baseStatus, enabled: false } });
    const { container } = render(<CourseQaCard courseId={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden when user has not consented', () => {
    mockHook({ status: { ...baseStatus, consented: false } });
    const { container } = render(<CourseQaCard courseId={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders counter, AI provider note, and validates empty or long questions', async () => {
    mockHook({});
    render(<CourseQaCard courseId={7} />);

    expect(screen.getByRole('heading', { name: /ask about this course/i })).toBeInTheDocument();
    expect(screen.getByText(/sent to the ai provider/i)).toBeInTheDocument();
    expect(screen.getByText('0 / 300 characters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /ask ai/i }));
    expect(await screen.findByText(/please enter a question/i)).toBeInTheDocument();
    expect(askCourseQa).not.toHaveBeenCalled();

    const textarea = screen.getByLabelText(/question/i);
    fireEvent.change(textarea, { target: { value: 'a'.repeat(301) } });
    expect(screen.getByText('301 / 300 characters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ask ai/i }));
    expect(await screen.findByText(/cannot exceed 300 characters/i)).toBeInTheDocument();
    expect(askCourseQa).not.toHaveBeenCalled();
  });

  it('shows answer with AiNotice and keeps the question text on success', async () => {
    mockHook({});
    vi.mocked(askCourseQa).mockResolvedValueOnce({
      text: 'This course covers SQL joins and indexing.',
      source: 'ai',
    });
    render(<CourseQaCard courseId={7} />);

    const textarea = screen.getByLabelText(/question/i) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '  Does this cover indexing?  ' } });
    fireEvent.click(screen.getByRole('button', { name: /ask ai/i }));

    await waitFor(() => {
      expect(askCourseQa).toHaveBeenCalledWith(7, 'Does this cover indexing?');
      expect(screen.getByText('This course covers SQL joins and indexing.')).toBeInTheDocument();
      expect(screen.getByText(/AI-generated draft\. Check it before use\./i)).toBeInTheDocument();
    });
    expect(textarea.value).toBe('  Does this cover indexing?  ');
  });

  it('shows plain unavailable message and keeps question when source is unavailable', async () => {
    mockHook({});
    vi.mocked(askCourseQa).mockResolvedValueOnce({ text: null, source: 'unavailable' });
    render(<CourseQaCard courseId={7} />);

    const textarea = screen.getByLabelText(/question/i) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'When is the exam?' } });
    fireEvent.click(screen.getByRole('button', { name: /ask ai/i }));

    expect(await screen.findByText(/ai course q&a is unavailable right now/i)).toBeInTheDocument();
    expect(textarea.value).toBe('When is the exam?');
  });

  it('shows limit message and keeps question on 429', async () => {
    mockHook({});
    vi.mocked(askCourseQa).mockRejectedValueOnce(
      new AiApiError('Daily AI usage limit reached.', 429, 'AI_USER_LIMIT_EXCEEDED')
    );
    render(<CourseQaCard courseId={7} />);

    const textarea = screen.getByLabelText(/question/i) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'What are the prerequisites?' } });
    fireEvent.click(screen.getByRole('button', { name: /ask ai/i }));

    expect(
      await screen.findByText(/daily ai limit reached\. please try again tomorrow\./i)
    ).toBeInTheDocument();
    expect(textarea.value).toBe('What are the prerequisites?');
  });
});
