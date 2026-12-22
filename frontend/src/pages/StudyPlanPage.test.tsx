import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { StudyPlanPage } from './StudyPlanPage';
import type { User } from '../types/auth';
import { StudyPlanResponse } from '../types/study_plan';

const mockStudentUser: User = {
  id: 2,
  email: 'student@test.edu',
  full_name: 'Jane Student',
  role: 'student',
  is_active: true,
  created_at: '2026-10-18T00:00:00Z',
  updated_at: '2026-10-18T00:00:00Z',
};

function renderStudyPlanPage(initialEntries?: string[]): ReturnType<typeof render> {
  return render(
    <MemoryRouter initialEntries={initialEntries ?? ['/']}>
      <AuthProvider initialUser={mockStudentUser}>
        <StudyPlanPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

function expectAppShellWithBrand(): void {
  const sidebar = screen.getByRole('complementary', { name: 'Navigation drawer' });
  expect(sidebar).toBeInTheDocument();
  expect(within(sidebar).getByTestId('platform-brand')).toBeInTheDocument();
}

const DISABLED_STATUS = {
  enabled: false,
  consented: false,
  consent_at: null,
  remaining_quota: 0,
  daily_limit: 10,
};

const mockFullPlan: StudyPlanResponse = {
  generated_at: '2026-11-07T08:00:00Z',
  window: { days: 7, start_date: '2026-11-07', end_date: '2026-11-13' },
  summary: {
    headline: 'You have 2 coursework tasks scheduled across 7 days.',
    sentences: [
      'You are currently enrolled in 2 published courses.',
      '1 assignment is currently overdue and scheduled for immediate catch-up.',
      "Your nearest achievement milestone is 'Course finisher' (1 of 3 completed).",
    ],
    metrics: {
      enrolled_courses_count: 2,
      assignments_due_count: 2,
      overdue_count: 1,
      tight_count: 0,
      total_suggested_minutes: 180,
      applications_count: 0,
      open_internships_count: 0,
    },
  },
  plan: [
    {
      date: '2026-11-07',
      items: [
        {
          type: 'assignment',
          title: 'Lab 1: Shell Implementation',
          link_path: '/assignments/101',
          due_at: '2026-11-06T12:00:00Z',
          suggested_minutes: 90,
          reason: 'Overdue assignment',
          flags: ['overdue'],
        },
      ],
    },
    {
      date: '2026-11-08',
      items: [
        {
          type: 'internship',
          title: 'Backend Software Engineering Intern',
          link_path: '/internships/401',
          due_at: '2026-11-08T23:59:59Z',
          suggested_minutes: 0,
          reason: 'Apply by 08 Nov 2026 (Complete your profile to apply)',
          flags: ['profile_incomplete'],
        },
      ],
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installFetch(
  plan: StudyPlanResponse,
  opts?: { planFailFirst?: boolean; status?: typeof DISABLED_STATUS }
): void {
  let planCalls = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/api/notifications/unread-count')) {
      return jsonResponse({ unread_count: 0 });
    }
    if (url.includes('/api/ai/status')) {
      return jsonResponse(opts?.status ?? DISABLED_STATUS);
    }
    if (url.includes('/api/ai/study-coach')) {
      return jsonResponse({ text: 'A short note.', source: 'ai' });
    }
    planCalls += 1;
    if (opts?.planFailFirst && planCalls === 1) {
      throw new Error('Server unavailable');
    }
    return jsonResponse(plan);
  });
}

describe('StudyPlanPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state and displays full study plan once loaded', async () => {
    installFetch(mockFullPlan);

    renderStudyPlanPage();

    expect(screen.getByRole('status')).toHaveTextContent(
      /Generating deterministic study schedule/i
    );
    expectAppShellWithBrand();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Study plan & weekly progress'
      );
      expect(screen.getByText(mockFullPlan.summary.headline)).toBeInTheDocument();
      expect(
        screen.getByText('1 assignment is currently overdue and scheduled for immediate catch-up.')
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Lab 1: Shell Implementation')).toBeInTheDocument();
    expect(screen.getByText('Backend Software Engineering Intern')).toBeInTheDocument();
    expect(screen.getAllByText('Overdue').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Profile incomplete')).toBeInTheDocument();
    expect(screen.getByTestId('back-link')).toBeInTheDocument();
  });

  it('switches window length selector between 7 days and 14 days', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/notifications/unread-count')) {
        return jsonResponse({ unread_count: 0 });
      }
      if (url.includes('/api/ai/status')) {
        return jsonResponse(DISABLED_STATUS);
      }
      if (url.includes('/api/ai/study-coach')) {
        return jsonResponse({ text: 'note', source: 'ai' });
      }
      const days = url.includes('days=14') ? 14 : 7;
      return jsonResponse({ ...mockFullPlan, window: { ...mockFullPlan.window, days } });
    });

    renderStudyPlanPage(['/study-plan']);

    await waitFor(() => {
      expect(screen.getByTestId('days-selector-7')).toHaveAttribute('aria-pressed', 'true');
    });

    fireEvent.click(screen.getByTestId('days-selector-14'));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('days=14'), expect.anything());
    });
  });

  it('toggles "How this plan is made" disclosure and verifies rule-based descriptions without AI', async () => {
    installFetch(mockFullPlan);

    renderStudyPlanPage();

    await waitFor(() => {
      expect(screen.getByText('How this plan is made')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('study-plan-rules-content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('How this plan is made'));

    const content = screen.getByTestId('study-plan-rules-content');
    expect(content).toBeInTheDocument();
    expect(content.textContent).toContain('deterministic');
    expect(content.textContent).toContain('120 minutes');
    expect(content.textContent).not.toMatch(/\bai\b/i);
    expect(content.textContent).not.toMatch(/artificial intelligence/i);
  });

  it('renders not enrolled empty state', async () => {
    const notEnrolledPlan: StudyPlanResponse = {
      ...mockFullPlan,
      summary: {
        ...mockFullPlan.summary,
        metrics: { ...mockFullPlan.summary.metrics, enrolled_courses_count: 0 },
      },
      plan: [],
    };

    installFetch(notEnrolledPlan);

    renderStudyPlanPage();

    await waitFor(() => {
      expect(screen.getByText('Not enrolled in any course')).toBeInTheDocument();
      expect(screen.getByText('Browse course catalog')).toBeInTheDocument();
    });
  });

  it('renders error state and retries on click', async () => {
    installFetch(mockFullPlan, { planFailFirst: true });

    renderStudyPlanPage();

    await waitFor(() => {
      expect(screen.getByText('Server unavailable')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(mockFullPlan.summary.headline)).toBeInTheDocument();
    });
  });
});
