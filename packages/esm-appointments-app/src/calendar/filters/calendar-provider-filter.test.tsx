import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { mockProviders } from '__mocks__';
import { useProviders } from '../../hooks/useProviders';
import CalendarProviderFilter from './calendar-provider-filter.component';

vi.mock('../../hooks/useProviders', () => ({
  useProviders: vi.fn(),
}));

const mockUseProviders = vi.mocked(useProviders);

const [jamesCook, amstrongNeil] = mockProviders.data;

describe('CalendarProviderFilter', () => {
  beforeEach(() => {
    mockUseProviders.mockReturnValue({
      providers: mockProviders.data,
      isLoading: false,
      error: undefined,
      isValidating: false,
    });
  });

  it('shows "All providers" when nothing is selected', () => {
    render(<CalendarProviderFilter selectedProviderUuids={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /^provider$/i })).toBeInTheDocument();
    expect(screen.getByText('All providers')).toBeInTheDocument();
  });

  it('lists every provider by display name when opened', async () => {
    const user = userEvent.setup();
    render(<CalendarProviderFilter selectedProviderUuids={[]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /^provider$/i }));

    expect(screen.getByRole('option', { name: /doctor - James Cook/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /doctor - Amstrong Neil/i })).toBeInTheDocument();
  });

  it('calls onChange with the selected provider uuids', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^provider$/i }));
    await user.click(screen.getByRole('option', { name: /doctor - James Cook/i }));

    expect(onChange).toHaveBeenLastCalledWith([jamesCook.uuid]);
  });

  it('shows the number of selected providers in the trigger label', () => {
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid, amstrongNeil.uuid]} onChange={vi.fn()} />);

    expect(screen.getByText('2 providers')).toBeInTheDocument();
    expect(screen.queryByText('All providers')).not.toBeInTheDocument();
  });

  it('calls onChange with an empty list when the selection is cleared', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: /clear (all )?selected items?/i }));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('shows pre-selected providers as checked when the dropdown opens', async () => {
    const user = userEvent.setup();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /^provider/i }));

    expect(screen.getByRole('option', { name: /doctor - James Cook/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: /doctor - Amstrong Neil/i })).toHaveAttribute('aria-selected', 'false');
  });

  it('disables the dropdown while providers are loading', () => {
    mockUseProviders.mockReturnValue({ providers: [], isLoading: true, error: undefined, isValidating: false });
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid]} onChange={onChange} />);

    expect(screen.getByRole('combobox', { name: /^provider/i })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the existing selection when a second provider is added', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^provider/i }));
    await user.click(screen.getByRole('option', { name: /doctor - Amstrong Neil/i }));

    expect(onChange).toHaveBeenLastCalledWith([jamesCook.uuid, amstrongNeil.uuid]);
  });

  it('leaves the other provider selected when one of two is unticked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid, amstrongNeil.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^provider/i }));
    await user.click(screen.getByRole('option', { name: /doctor - James Cook/i }));

    expect(onChange).toHaveBeenLastCalledWith([amstrongNeil.uuid]);
  });

  it('drops selected uuids that are no longer in the provider list once providers have loaded', () => {
    const onChange = vi.fn();
    render(
      <CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid, 'retired-provider-uuid']} onChange={onChange} />,
    );

    expect(onChange).toHaveBeenCalledWith([jamesCook.uuid]);
  });

  it('keeps the selection untouched when the provider list fails to load', () => {
    mockUseProviders.mockReturnValue({
      providers: [],
      isLoading: false,
      error: new Error('boom'),
      isValidating: false,
    });
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={[jamesCook.uuid]} onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears the selection when every saved uuid is stale', () => {
    const onChange = vi.fn();
    render(<CalendarProviderFilter selectedProviderUuids={['retired-provider-uuid']} onChange={onChange} />);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
