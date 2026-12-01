import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import InsightList from '../../src/components/ui/InsightList';
import type { Insight } from '../../src/types/analytics';

const insights: Insight[] = [
  {
    id: 'rating-drop',
    priority: 'critical',
    category: 'data',
    title: 'Average rating dropped 0.6 points',
    description: 'A falling average rating can suppress installs.',
    evidence: '4.6 → 4.0 with 20 ratings.',
    actionLabel: 'Open Overview',
    actionHref: '/extension/test.ext/overview',
  },
  {
    id: 'growth-rate-change',
    priority: 'high',
    category: 'growth',
    title: '30-day growth slowed sharply',
    description: 'Growth differs materially from the previous 30 days.',
    evidence: 'Last 30 days +10.0% vs prior 30 days +100.0%.',
  },
];

function renderList(node: ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

describe('InsightList', () => {
  it('shows an empty state when there is nothing to report', () => {
    renderList(<InsightList insights={[]} />);

    expect(screen.getByText('No insights yet')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Insights' })).toBeNull();
  });

  it('renders priority, category, title, description, and evidence', () => {
    renderList(<InsightList insights={insights} />);

    const list = screen.getByRole('list', { name: 'Insights' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(2);

    expect(cards[0]).toHaveAttribute('data-priority', 'critical');
    expect(cards[0]).toHaveAttribute('data-category', 'data');
    expect(within(cards[0]).getByText('Critical')).toBeInTheDocument();
    expect(within(cards[0]).getByText('Average rating dropped 0.6 points')).toBeInTheDocument();
    expect(within(cards[0]).getByText('4.6 → 4.0 with 20 ratings.')).toBeInTheDocument();

    expect(cards[1]).toHaveAttribute('data-priority', 'high');
    expect(within(cards[1]).getByText('High')).toBeInTheDocument();
  });

  it('links to the owning workspace when an action href is present', () => {
    renderList(<InsightList insights={insights} />);

    const action = screen.getByRole('link', { name: 'Open Overview' });
    expect(action).toHaveAttribute('href', '/extension/test.ext/overview');
    // The second insight has no action, so it contributes no link.
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('falls back to a generic action label', () => {
    renderList(
      <InsightList insights={[{ ...insights[1], id: 'generic', actionHref: '/extension/x/growth' }]} />
    );

    expect(screen.getByRole('link', { name: 'Open workspace' })).toHaveAttribute(
      'href',
      '/extension/x/growth'
    );
  });

  it('caps the number of visible insights', () => {
    renderList(<InsightList insights={insights} limit={1} />);

    const list = screen.getByRole('list', { name: 'Insights' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  });

  it('never renders a negative limit as a slice from the end', () => {
    renderList(<InsightList insights={insights} limit={-1} />);

    expect(screen.getByText('No insights yet')).toBeInTheDocument();
  });
});

describe('InsightList — category filter', () => {
  it('offers a chip per category with its count when filtering is enabled', () => {
    renderList(<InsightList insights={insights} filterable />);

    const group = screen.getByRole('group', { name: 'Filter insights by category' });
    const chips = within(group).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(['All (2)', 'Growth (1)', 'Data (1)']);
    expect(within(group).getByRole('button', { name: 'All (2)' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('hides the cards of the other categories without reordering them', () => {
    renderList(<InsightList insights={insights} filterable />);

    fireEvent.click(screen.getByRole('button', { name: 'Growth (1)' }));

    expect(within(screen.getByRole('list', { name: 'Insights' })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('30-day growth slowed sharply')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Growth (1)' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'All (2)' }));

    const items = within(screen.getByRole('list', { name: 'Insights' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute('data-priority', 'critical');
  });

  it('only offers the categories the capped list actually contains', () => {
    renderList(<InsightList insights={insights} limit={1} filterable />);

    // The cap leaves a single category, so a filter row would be noise.
    expect(
      screen.queryByRole('group', { name: 'Filter insights by category' })
    ).not.toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Insights' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('renders no chips for a single-category feed', () => {
    renderList(<InsightList insights={[insights[0]]} filterable />);

    expect(
      screen.queryByRole('group', { name: 'Filter insights by category' })
    ).not.toBeInTheDocument();
  });

  it('renders no chips unless filtering is requested', () => {
    renderList(<InsightList insights={insights} />);

    expect(
      screen.queryByRole('group', { name: 'Filter insights by category' })
    ).not.toBeInTheDocument();
  });
});
