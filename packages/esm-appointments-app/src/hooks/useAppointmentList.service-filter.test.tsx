import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useAppointmentList } from './useAppointmentList';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig
    value={{
      dedupingInterval: 0,
      provider: () => new Map(),
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    }}>
    {children}
  </SWRConfig>
);

describe('useAppointmentList server-side service filtering', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
  });

  it('omits serviceUuids when no services are selected', async () => {
    renderHook(() => useAppointmentList('2026-06-09'), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain(`${restBaseUrl}/appointments?forDate=`);
    expect(url).not.toContain('serviceUuids=');
  });

  it('includes a single serviceUuids parameter when one service is selected', async () => {
    renderHook(() => useAppointmentList('2026-06-09', { serviceUuids: ['service-a'] }), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('serviceUuids=service-a');
  });

  it('sends repeated serviceUuids parameters when multiple services are selected', async () => {
    renderHook(() => useAppointmentList('2026-06-09', { serviceUuids: ['service-a', 'service-b'] }), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&serviceUuids=service-a&serviceUuids=service-b');
  });

  it('updates the SWR key and triggers a new request when selected services change', async () => {
    const { rerender } = renderHook(
      ({ serviceUuids }: { serviceUuids: Array<string> }) => useAppointmentList('2026-06-09', { serviceUuids }),
      {
        initialProps: { serviceUuids: ['service-a'] },
        wrapper,
      },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('serviceUuids=service-a');

    rerender({ serviceUuids: ['service-a', 'service-b'] });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2));
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('&serviceUuids=service-a&serviceUuids=service-b');
  });
});
