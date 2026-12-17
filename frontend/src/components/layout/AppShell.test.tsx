import { act, fireEvent, render, screen } from '@testing-library/react';
import { Activity, BookOpen } from 'lucide-react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { User } from '../../types/auth';
import { AppShell } from './AppShell';

vi.mock('../../api/notification', () => ({
  fetchUnreadCount: vi.fn().mockResolvedValue({ unread_count: 0 }),
}));

const mockAdminUser: User = {
  id: 1,
  email: 'admin@example.com',
  full_name: 'Admin Boss',
  role: 'admin',
  is_active: true,
  created_at: '2026-10-18T00:00:00Z',
  updated_at: '2026-10-18T00:00:00Z',
};

const mockStudentUser: User = {
  ...mockAdminUser,
  id: 2,
  email: 'student@example.com',
  full_name: 'Jane Student',
  role: 'student',
};

const mockCoordinatorUser: User = {
  ...mockAdminUser,
  id: 3,
  full_name: 'Selamawit Tadesse',
  role: 'coordinator',
};

async function renderShell(ui: React.ReactElement) {
  const res = render(ui);
  await screen.findAllByRole('link', { name: 'Notifications' });
  return res;
}

describe('AppShell Component', () => {
  it('renders navigation filtered for admin user (Account, Courses, and System status)', async () => {
    await renderShell(
      <MemoryRouter initialEntries={['/status']}>
        <AuthProvider initialUser={mockAdminUser}>
          <AppShell currentPath="/status">
            <div>Page test content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Organizations' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courses' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'System status' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My courses' })).not.toBeInTheDocument();
    expect(screen.getByText('Page test content')).toBeInTheDocument();
    expect(screen.getAllByText('Admin Boss').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: 'Log out' }).length).toBeGreaterThanOrEqual(1);
  });

  it('filters out admin-only navigation for student role and shows Courses, My courses, Profile', async () => {
    await renderShell(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider initialUser={mockStudentUser}>
          <AppShell currentPath="/account">
            <div>Student account content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Courses' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My courses' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'System status' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Jane Student').length).toBeGreaterThanOrEqual(1);
  });

  it('renders coordinator navigation and role badge correctly', async () => {
    await renderShell(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider initialUser={mockCoordinatorUser}>
          <AppShell currentPath="/dashboard">
            <div>Coordinator content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Organizations' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Internship reviews' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Internships' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Courses' })).not.toBeInTheDocument();
    expect(screen.getByText('coordinator')).toBeInTheDocument();
  });

  it('renders custom navigation items passed via navItems prop', async () => {
    const customNavItems = [
      { path: '/account', label: 'Account', icon: Activity },
      { path: '/courses', label: 'Courses', icon: BookOpen },
    ];

    await renderShell(
      <MemoryRouter initialEntries={['/courses']}>
        <AuthProvider initialUser={mockStudentUser}>
          <AppShell navItems={customNavItems} currentPath="/courses">
            <div>Courses content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
    const coursesLink = screen.getByRole('link', { name: 'Courses' });
    expect(coursesLink).toBeInTheDocument();
    expect(coursesLink).toHaveAttribute('aria-current', 'page');
  });

  it('toggles mobile menu open and closed', async () => {
    await renderShell(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider initialUser={mockStudentUser}>
          <AppShell currentPath="/account">
            <div>Content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    const toggleButton = screen.getByRole('button', { name: 'Open menu' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggleButton);
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('calls logout when header Log out button is clicked', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Logged out' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await renderShell(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider initialUser={mockStudentUser}>
          <AppShell currentPath="/account">
            <div>Content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    const logoutBtns = screen.getAllByRole('button', { name: 'Log out' });
    await act(async () => {
      fireEvent.click(logoutBtns[0]);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('displays section title in top bar on detail routes instead of falling back to Dashboard', async () => {
    let unmountFn: () => void = () => {};
    await act(async () => {
      const res = render(
        <MemoryRouter initialEntries={['/courses/42']}>
          <AuthProvider initialUser={mockStudentUser}>
            <AppShell currentPath="/courses/42">
              <div>Course detail content</div>
            </AppShell>
          </AuthProvider>
        </MemoryRouter>
      );
      unmountFn = res.unmount;
    });

    const headers = screen.getAllByText('Courses');
    expect(headers.length).toBeGreaterThanOrEqual(1);
    const coursesLink = screen.getByRole('link', { name: 'Courses' });
    expect(coursesLink).toHaveAttribute('aria-current', 'page');
    unmountFn();

    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/assignments/99']}>
          <AuthProvider initialUser={mockStudentUser}>
            <AppShell currentPath="/assignments/99">
              <div>Assignment detail content</div>
            </AppShell>
          </AuthProvider>
        </MemoryRouter>
      );
    });

    expect(screen.getByText('Assignments')).toBeInTheDocument();
  });

  it('renders explicit title in top bar when provided via title prop', async () => {
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/courses/42/assignments/new']}>
          <AuthProvider initialUser={mockStudentUser}>
            <AppShell currentPath="/courses/42/assignments/new" title="New Assignment">
              <div>Form content</div>
            </AppShell>
          </AuthProvider>
        </MemoryRouter>
      );
    });

    expect(screen.getByText('New Assignment')).toBeInTheDocument();
  });

  it('renders compact lockup brand in mobile top nav and sidebar without tagline', async () => {
    await renderShell(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider initialUser={mockStudentUser}>
          <AppShell currentPath="/account">
            <div>Content</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    // Mobile top nav brand and sidebar brand both render the compact lockup
    // (size sm/md, descriptor short, no tagline); both exist in the DOM.
    const brands = screen.getAllByTestId('platform-brand');
    expect(brands.length).toBeGreaterThanOrEqual(2);
    for (const brand of brands) {
      expect(brand).toHaveClass('items-center');
      expect(brand).toHaveClass('gap-[10px]');
      expect(brand).toHaveTextContent('UniPath');
      expect(brand).toHaveTextContent('Learning & Internship Platform');
      expect(brand).not.toHaveTextContent('From Learning to Opportunity.');
    }
    // Sidebar mark is 36 px high, vertically centred beside the two-line text block.
    const sidebarBrand = brands[brands.length - 1];
    const mark = sidebarBrand.querySelector('svg');
    expect(mark).toHaveClass('h-[36px] w-[42px]');
    // Wordmark sits in a two-line block beside the mark.
    const textBlock = sidebarBrand.querySelector('.flex-col');
    expect(textBlock).not.toBeNull();
    expect(textBlock).toHaveTextContent('UniPath');
  });
});
