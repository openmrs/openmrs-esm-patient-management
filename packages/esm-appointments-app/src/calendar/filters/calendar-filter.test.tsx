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
  it('shows the "all" label when nothing is selected', () => {
    renderFilter();

    expect(screen.getByText('All things')).toBeInTheDocument();
  });

  it('shows the count label when items are selected', () => {
    renderFilter({ selectedUuids: ['uuid-a', 'uuid-b'] });

    expect(screen.getByText('2 things')).toBeInTheDocument();
    expect(screen.queryByText('All things')).not.toBeInTheDocument();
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

  it('shows pre-selected items as checked when the dropdown opens', async () => {
    const user = userEvent.setup();
    renderFilter({ selectedUuids: ['uuid-a'] });

    await user.click(screen.getByRole('combobox', { name: /^thing/i }));

    expect(screen.getByRole('option', { name: 'Alpha' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'Beta' })).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps the existing selection when a second item is added', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['uuid-a'], onChange });

    await user.click(screen.getByRole('combobox', { name: /^thing/i }));
    await user.click(screen.getByRole('option', { name: 'Beta' }));

    expect(onChange).toHaveBeenLastCalledWith(['uuid-a', 'uuid-b']);
  });

  it('leaves the other item selected when one of two is unticked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['uuid-a', 'uuid-b'], onChange });

    await user.click(screen.getByRole('combobox', { name: /^thing/i }));
    await user.click(screen.getByRole('option', { name: 'Alpha' }));

    expect(onChange).toHaveBeenLastCalledWith(['uuid-b']);
  });

  it('calls onChange with an empty list when the selection is cleared', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['uuid-a'], onChange });

    await user.click(screen.getByRole('button', { name: /clear (all )?selected items?/i }));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('clears the selection when every saved id is stale', () => {
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['stale'], onChange });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('drops selected ids that are not in the items once loaded', () => {
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['uuid-a', 'stale'], onChange });

    expect(onChange).toHaveBeenCalledWith(['uuid-a']);
  });

  it.each([
    { name: 'while loading', props: { isLoading: true }, disabled: true },
    { name: 'on error', props: { error: new Error('boom') }, disabled: false },
    { name: 'before items arrive', props: { items: [] }, disabled: false },
  ])('keeps the selection $name', ({ props, disabled }) => {
    const onChange = vi.fn();
    renderFilter({ selectedUuids: ['stale'], onChange, ...props });

    expect(onChange).not.toHaveBeenCalled();
    const combobox = screen.getByRole('combobox', { name: /^thing/i });
    if (disabled) {
      expect(combobox).toBeDisabled();
    } else {
      expect(combobox).toBeEnabled();
    }
  });
});
