import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { LiveSubmissions } from './LiveSubmissions';

const GUIDE_DISMISSED_KEY = 'general-submissions-guide-dismissed';
const STUDENT_GUIDE_DISMISSED_KEY = 'student-submissions-guide-dismissed';
const ALL_SUBMISSIONS_GUIDE_KEY = 'all-submissions-guide-dismissed';

function renderPage(fixedCategory = 'general', roles = []) {
  return render(
    <MemoryRouter>
      <LiveSubmissions
        token="mock-token"
        roles={roles}
        onUnauthorized={vi.fn()}
        fixedCategory={fixedCategory}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.setItem(GUIDE_DISMISSED_KEY, 'true');
  window.localStorage.setItem(STUDENT_GUIDE_DISMISSED_KEY, 'true');
  window.localStorage.setItem(ALL_SUBMISSIONS_GUIDE_KEY, 'true');
  server.use(
    http.get(`${API_BASE_URL}/sectors/filter-options`, () => HttpResponse.json([
      { id: 'sector-1', name: 'Agriculture' },
    ])),
    http.get(`${API_BASE_URL}/submissions`, () => HttpResponse.json({
      items: [{
        id: 'case-1',
        title: 'Solar drying initiative',
        code: 'GEN-1',
        category: 'general',
        stage: 'SUBMITTED',
        responsibleSectorName: 'Agriculture',
        receivedAt: null,
      }],
      page: 0,
      size: 25,
      totalElements: 1,
      totalPages: 1,
    })),
  );
});

describe('LiveSubmissions guide', () => {
  it('walks through the general innovations page, persists dismissal, and can be reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Review general innovations' })).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Solar drying initiative/ })).toBeInTheDocument();
    const guide = within(screen.getByRole('dialog'));
    const searchBar = document.querySelector('#general-submissions-search');
    expect(searchBar.tagName).toBe('LABEL');
    vi.spyOn(searchBar, 'getBoundingClientRect').mockReturnValue({
      left: 120,
      top: 200,
      right: 420,
      bottom: 240,
      width: 300,
      height: 40,
      x: 120,
      y: 200,
      toJSON: () => ({}),
    });

    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Search by title' })).toBeInTheDocument();
    expect(document.querySelector('.page-guide__spotlight')).toHaveStyle({
      left: '113px',
      top: '193px',
      width: '314px',
      height: '54px',
    });
    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Narrow the results' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Open and browse cases' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');
    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    expect(guideTrigger).toHaveFocus();
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a guided walkthrough of search, filters, and case details.',
    );

    await user.unhover(guideTrigger);
    await user.click(guideTrigger);
    expect(await screen.findByRole('heading', { name: 'Review general innovations' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();
  });

  it('guides users through Student Projects and keeps the help control compact after dismissal', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(STUDENT_GUIDE_DISMISSED_KEY);
    renderPage('student', ['ROLE_SUBMITTER']);

    expect(await screen.findByRole('heading', { name: 'Student projects' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Student projects' })).toHaveClass('inbox-hero');
    expect(screen.getByText('STUDENT PROJECTS · SUBMISSIONS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New submission' })).toHaveAttribute('href', '/submissions/new');
    expect(screen.getByRole('button', { name: 'Search' })).toHaveClass(
      'btn-primary',
      'student-submissions-search-submit',
    );
    expect(await screen.findByRole('heading', { name: 'Review student projects' })).toBeInTheDocument();
    const guide = within(screen.getByRole('dialog'));

    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Search by title' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Narrow the results' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Open and browse projects' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(STUDENT_GUIDE_DISMISSED_KEY)).toBe('true');
    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a guided walkthrough of searching and reviewing student projects.',
    );
  });

  it('guides users through all submissions and keeps the help control compact after dismissal', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(ALL_SUBMISSIONS_GUIDE_KEY);
    renderPage(null);

    expect(await screen.findByRole('heading', { name: 'Search by title' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filter by category' })).toBeInTheDocument();
    const guide = within(screen.getByRole('dialog'));

    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Filter submissions' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Review and open cases' })).toBeInTheDocument();
    await user.click(guide.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(ALL_SUBMISSIONS_GUIDE_KEY)).toBe('true');
    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    expect(guideTrigger.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a walkthrough of searching, filtering, and reviewing submissions.',
    );
    await user.click(guideTrigger);
    expect(await screen.findByRole('heading', { name: 'Search by title' })).toBeInTheDocument();
  });
});
