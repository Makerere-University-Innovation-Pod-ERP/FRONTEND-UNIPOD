import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { MyTrainingMentorshipPage } from './MyTrainingMentorshipPage';
import { notificationLink } from '@/services/notifications';

describe('MyTrainingMentorshipPage', () => {
  it('shows follow-ups, training seats and studio sessions linked to the submitter', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter><MyTrainingMentorshipPage token="test-token" /></MemoryRouter>
      </QueryClientProvider>,
    );

    const followUps = await screen.findByRole('region', { name: /mentorship follow-ups/i });
    expect(within(followUps).getByText('Pitch deck review')).toBeInTheDocument();
    expect(within(followUps).getByText(/Refine the ask/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /training sessions/i })).getByText('Podcast Mixing Workshop')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /podcast & studio sessions/i })).getByText(/BKG-2026-000200/)).toBeInTheDocument();
  });

  it('opens a details window when a mentorship follow-up is tapped', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter><MyTrainingMentorshipPage token="test-token" /></MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click(await screen.findByRole('listitem', { name: /view details for pitch deck review/i }));
    const dialog = await screen.findByRole('dialog', { name: /pitch deck review/i });
    expect(within(dialog).getByText(/focus area/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/next steps/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /close follow-up details/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('links training and mentorship notifications to the page', () => {
    expect(notificationLink('mentorship_follow_up', 'x')).toBe('/my-submissions/training-mentorship');
    expect(notificationLink('training_session', 'x')).toBe('/my-submissions/training-mentorship');
  });
});
