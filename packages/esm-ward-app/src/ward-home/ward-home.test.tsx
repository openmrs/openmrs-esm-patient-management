import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExtensionSlot } from '@openmrs/esm-framework';
import type * as SWR from 'swr';
import { renderWithSwr } from 'tools';
import useWardLocation from '../hooks/useWardLocation';
import WardHome from './ward-home.component';

const { mockMutate } = vi.hoisted(() => ({ mockMutate: vi.fn() }));

const mockUseWardLocation = vi.mocked(useWardLocation);
const mockExtensionSlot = vi.mocked(ExtensionSlot);

vi.mock('../hooks/useWardLocation', () => ({
  default: vi.fn(),
}));

vi.mock('../ward-view/ward-view.component', () => ({
  default: () => <div>Ward view content</div>,
}));

vi.mock('swr', async (importOriginal) => {
  const actual = await importOriginal<typeof SWR>();
  return {
    ...actual,
    useSWRConfig: () => ({ mutate: mockMutate }),
  };
});

beforeEach(() => {
  mockUseWardLocation.mockReturnValue({
    location: { uuid: 'ward-location-uuid', display: 'Ward A' },
    isLoadingLocation: false,
    errorFetchingLocation: null,
    invalidLocation: false,
  });
  mockExtensionSlot.mockImplementation(({ name }) => <div data-testid={name} />);
  mockMutate.mockClear();
});

describe('WardHome', () => {
  it('renders the Ward view and Beds tabs', () => {
    renderWithSwr(<WardHome />);

    expect(screen.getByRole('tab', { name: 'Ward view' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Beds' })).toBeInTheDocument();
  });

  it('shows the ward view by default', () => {
    renderWithSwr(<WardHome />);

    expect(screen.getByText('Ward view content')).toBeInTheDocument();
    expect(screen.queryByTestId('ward-beds-slot')).not.toBeInTheDocument();
  });

  it('shows the beds extension scoped to the current ward when the Beds tab is selected', async () => {
    const user = userEvent.setup();
    renderWithSwr(<WardHome />);

    await user.click(screen.getByRole('tab', { name: 'Beds' }));

    expect(screen.getByTestId('ward-beds-slot')).toBeInTheDocument();
    expect(mockExtensionSlot).toHaveBeenCalled();
    expect(mockExtensionSlot.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        name: 'ward-beds-slot',
        state: { locationUuid: 'ward-location-uuid', locationName: 'Ward A' },
      }),
    );
  });

  it('revalidates the current ward admission locations when returning to the Ward view', async () => {
    const user = userEvent.setup();
    renderWithSwr(<WardHome />);

    await user.click(screen.getByRole('tab', { name: 'Beds' }));
    expect(mockMutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('tab', { name: 'Ward view' }));

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const keyFilter = mockMutate.mock.calls[0][0];
    expect(keyFilter('/ws/rest/v1/admissionLocation/ward-location-uuid?v=full')).toBe(true);
    expect(keyFilter('/ws/rest/v1/admissionLocation/another-ward-uuid?v=full')).toBe(false);
  });
});
