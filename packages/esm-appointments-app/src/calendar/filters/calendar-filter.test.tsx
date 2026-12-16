import React from 'react';
import { vi, describe, it, expect } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import CalendarFilter from './calendar-filter.component';

const items = [
  { id: 'uuid-a', label: 'Alpha' },
  { id: 'uuid-b', label: 'Beta' },
];

const renderFilter = (props: Partial<React.ComponentProps<typeof CalendarFilter>> = {}) =>
  render(
    <CalendarFilter
      id="calendarTestFilter"
      items={items}
      selectedUuids={[]}
      onChange={vi.fn()}
      titleText="Thing"
      allLabel="All things"
      countLabel={(count) => `${count} things`}
      {...props}
    />,
  );

describe('CalendarFilter', () => {
  it('shows the "all" label when nothing is selected and the count otherwise', () => {
    const { rerender } = renderFilter();
    expect(screen.getByText('All things')).toBeInTheDocument();

    rerender(
      <CalendarFilter
        id="calendarTestFilter"
        items={items}
        selectedUuids={['uuid-a', 'uuid-b']}
        onChange={vi.fn()}
        titleText="Thing"
        allLabel="All things"
        countLabel={(count) => `${count} things`}
      />,
    );
    expect(screen.getByText('2 things')).toBeInTheDocument();
  });

  it('calls onChange with the ids of the selected items', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderFilter({ onChange });

    await user.click(screen.getByRole('combobox', { name: /^thing$/i }));
    await user.click(screen.getByRole('option', { name: 'Alpha' }));

    expect(onChange).toHaveBeenLastCalledWith(['uuid-a']);
  });

  it('renders options with the custom element when one is given', async () => {
    const user = userEvent.setup();
    renderFilter({ itemToElement: (item) => <span data-testid={`custom-${item.id}`}>{item.label}</span> });

    await user.click(screen.getByRole('combobox', { name: /^thing$/i }));

    expect(screen.getByTestId('custom-uuid-a')).toBeInTheDocument();
  });

  it('drops selected ids that are not in the items once loaded', () => {
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['uuid-a', 'stale'], onChange });

    expect(onChange).toHaveBeenCalledWith(['uuid-a']);
  });

  it('keeps the selection while loading, on error, or before items arrive', () => {
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['stale'], onChange, isLoading: true });
    renderFilter({ selectedUuids: ['stale'], onChange, error: new Error('boom') });
    renderFilter({ selectedUuids: ['stale'], onChange, items: [] });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getAllByRole('combobox')[0]).toBeDisabled();
  });
});
