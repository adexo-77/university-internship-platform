import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudyPlanPage } from './StudyPlanPage';
import { StudyPlanResponse } from '../types/study_plan';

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
      total_scheduled_minutes: 0,
      overdue_assignments_count: 0,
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
    render(
      <MemoryRouter>
        <StudyPlanPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText('Schedule is clear')).toBeInTheDocument();
    });
  });

  it('shows the coach card disabled line when AI is off', async () => {
    installFetch(clearPlan);
    render(
      <MemoryRouter>
        <StudyPlanPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText('Coach note')).toBeInTheDocument();
      expect(
        screen.getByText(/AI coach notes are currently disabled by the platform administrator/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /get coach note/i })).not.toBeInTheDocument();
  });
});
