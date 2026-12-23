import { render, screen, waitFor, within } from '@testing-library/react';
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

function renderStudyPlanPage(): ReturnType<typeof render> {
  return render(
    <MemoryRouter>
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

const clearPlan: StudyPlanResponse = {
  generated_at: '2026-11-07T08:00:00Z',
  window: { days: 7, start_date: '2026-11-07', end_date: '2026-11-13' },
  summary: {
    headline: 'Your study schedule is clear for the next 7 days.',
    sentences: ['There are no pending assignment deadlines scheduled in this 7-day study window.'],
    metrics: {
      enrolled_courses_count: 2,
      assignments_due_count: 0,
      overdue_count: 0,
      tight_count: 0,
      total_suggested_minutes: 0,
      applications_count: 0,
      open_internships_count: 0,
    },
  },
  plan: [{ date: '2026-11-07', items: [] }],
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installFetch(plan: StudyPlanResponse): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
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
    return jsonResponse(plan);
  });
}

describe('StudyPlanPage coach integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders schedule clear empty state when enrolled with 0 tasks', async () => {
    installFetch(clearPlan);
    renderStudyPlanPage();
    expectAppShellWithBrand();
    await waitFor(() => {
      expect(screen.getByText('Schedule is clear')).toBeInTheDocument();
    });
  });

  it('shows the coach card disabled line when AI is off', async () => {
    installFetch(clearPlan);
    renderStudyPlanPage();
    await waitFor(() => {
      expect(screen.getByText('Coach note')).toBeInTheDocument();
      expect(
        screen.getByText(/AI coach notes are currently disabled by the platform administrator/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /get coach note/i })).not.toBeInTheDocument();
  });
});
