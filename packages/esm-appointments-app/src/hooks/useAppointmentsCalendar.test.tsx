import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { type FetchResponse, getDefaultCalendar, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useAppointmentsCalendar } from './useAppointmentsCalendar';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

const mockGetDefaultCalendar = vi.mocked(getDefaultCalendar);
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

const requestedRange = async () => {
  await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalled());
  const url = new URL(mockOpenmrsFetch.mock.calls[0][0] as string, 'http://localhost');
  return [url.searchParams.get('startDate'), url.searchParams.get('endDate')];
};

describe('useAppointmentsCalendar', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    mockGetDefaultCalendar.mockReturnValue('gregory');
  });

  it('asks for the Gregorian month that contains the date', async () => {
    mockGetDefaultCalendar.mockReturnValue('gregory');

    renderHook(() => useAppointmentsCalendar('2026-06-15', 'monthly'), { wrapper });

    const [startDate, endDate] = await requestedRange();
    expect(startDate).toMatch(/^2026-06-01T00:00:00/);
    expect(endDate).toMatch(/^2026-06-30T23:59:59/);
  });

  it('asks for the Ethiopic month that contains the date when the locale uses the Ethiopic calendar', async () => {
    mockGetDefaultCalendar.mockReturnValue('ethiopic');

    renderHook(() => useAppointmentsCalendar('2026-06-15', 'monthly'), { wrapper });

    const [startDate, endDate] = await requestedRange();
    expect(startDate).toMatch(/^2026-06-08T00:00:00/);
    expect(endDate).toMatch(/^2026-07-07T23:59:59/);
  });

  it('asks for a single day in the daily view, whatever the calendar', async () => {
    mockGetDefaultCalendar.mockReturnValue('ethiopic');

    renderHook(() => useAppointmentsCalendar('2026-06-15', 'daily'), { wrapper });

    const [startDate, endDate] = await requestedRange();
    expect(startDate).toMatch(/^2026-06-15T00:00:00/);
    expect(endDate).toMatch(/^2026-06-15T23:59:59/);
  });

  it('does not fetch when no date is given', () => {
    const { result } = renderHook(() => useAppointmentsCalendar(null, 'monthly'), { wrapper });

    expect(result.current.calendarEvents).toEqual([]);
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });

  it('requests the appointment summary for the month without filter params by default', async () => {
    renderHook(() => useAppointmentsCalendar('2026-06-09', 'monthly'), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain(`${restBaseUrl}/appointment/appointmentSummary?startDate=2026-06-01`);
    expect(url).toContain('endDate=2026-06-30');
    expect(url).not.toContain('providerUuids');
    expect(url).not.toContain('serviceUuids');
    expect(url).not.toContain('locationUuids');
  });

  it('adds one providerUuids param per selected provider', async () => {
    renderHook(
      () => useAppointmentsCalendar('2026-06-09', 'monthly', { providerUuids: ['provider-a', 'provider-b'] }),
      { wrapper },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&providerUuids=provider-a&providerUuids=provider-b');
  });

  it('omits the providerUuids param when the selection is empty', async () => {
    renderHook(() => useAppointmentsCalendar('2026-06-09', 'daily', { providerUuids: [] }), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).not.toContain('providerUuids');
  });

  it('adds one serviceUuids param per selected service', async () => {
    renderHook(() => useAppointmentsCalendar('2026-06-09', 'monthly', { serviceUuids: ['service-a', 'service-b'] }), {
      wrapper,
    });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&serviceUuids=service-a&serviceUuids=service-b');
    expect(url).not.toContain('providerUuids');
  });

  it('adds one locationUuids param per selected location', async () => {
    renderHook(
      () => useAppointmentsCalendar('2026-06-09', 'monthly', { locationUuids: ['location-a', 'location-b'] }),
      { wrapper },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&locationUuids=location-a&locationUuids=location-b');
    expect(url).not.toContain('serviceUuids');
    expect(url).not.toContain('providerUuids');
  });

  it('omits the locationUuids param when the selection is empty', async () => {
    renderHook(() => useAppointmentsCalendar('2026-06-09', 'daily', { locationUuids: [] }), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    expect(mockOpenmrsFetch.mock.calls[0][0]).not.toContain('locationUuids');
  });

  it('sends all three filters together', async () => {
    renderHook(
      () =>
        useAppointmentsCalendar('2026-06-09', 'monthly', {
          providerUuids: ['provider-a'],
          serviceUuids: ['service-a'],
          locationUuids: ['location-a'],
        }),
      { wrapper },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&providerUuids=provider-a&serviceUuids=service-a&locationUuids=location-a');
  });

  it('sends the service and provider filters together', async () => {
    renderHook(
      () =>
        useAppointmentsCalendar('2026-06-09', 'monthly', {
          providerUuids: ['provider-a'],
          serviceUuids: ['service-a'],
        }),
      { wrapper },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('&providerUuids=provider-a&serviceUuids=service-a');
  });

  it('omits the serviceUuids param when the selection is empty', async () => {
    renderHook(() => useAppointmentsCalendar('2026-06-09', 'daily', { serviceUuids: [] }), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));
    expect(mockOpenmrsFetch.mock.calls[0][0]).not.toContain('serviceUuids');
  });

  it('re-fetches when the service filter changes', async () => {
    const { rerender } = renderHook(
      ({ serviceUuids }: { serviceUuids: Array<string> }) =>
        useAppointmentsCalendar('2026-06-09', 'monthly', { serviceUuids }),
      {
        wrapper,
        initialProps: { serviceUuids: [] as Array<string> },
      },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));

    rerender({ serviceUuids: ['service-a'] });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2));
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('serviceUuids=service-a');
  });

  it('re-fetches when the provider filter changes', async () => {
    const { rerender } = renderHook(
      ({ providerUuids }: { providerUuids: Array<string> }) =>
        useAppointmentsCalendar('2026-06-09', 'monthly', { providerUuids }),
      {
        wrapper,
        initialProps: { providerUuids: [] as Array<string> },
      },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1));

    rerender({ providerUuids: ['provider-a'] });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2));
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('providerUuids=provider-a');
  });

  it('groups appointment counts by date and service', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        {
          appointmentService: {
            name: 'General Medicine',
            uuid: 'service-123',
          },
          appointmentCountMap: {
            '2026-06-09': {
              allAppointmentsCount: 5,
              missedAppointmentsCount: 1,
              appointmentDate: 1780963200000,
              appointmentServiceUuid: 'service-123',
            },
            '2026-06-10': {
              allAppointmentsCount: 2,
              missedAppointmentsCount: 0,
              appointmentDate: 1781049600000,
              appointmentServiceUuid: 'service-123',
            },
          },
        },
        {
          appointmentService: {
            name: 'Pediatrics',
            uuid: 'service-456',
          },
          appointmentCountMap: {
            '2026-06-09': {
              allAppointmentsCount: 3,
              missedAppointmentsCount: 0,
              appointmentDate: 1780963200000,
              appointmentServiceUuid: 'service-456',
            },
          },
        },
      ],
    } as FetchResponse);

    const { result } = renderHook(() => useAppointmentsCalendar('2026-06-09', 'monthly'), { wrapper });

    await waitFor(() => {
      expect(result.current.calendarEvents).toHaveLength(2);
    });

    expect(result.current.calendarEvents).toEqual([
      {
        appointmentDate: '2026-06-09',
        services: [
          { serviceName: 'General Medicine', serviceUuid: 'service-123', count: 5 },
          { serviceName: 'Pediatrics', serviceUuid: 'service-456', count: 3 },
        ],
      },
      {
        appointmentDate: '2026-06-10',
        services: [{ serviceName: 'General Medicine', serviceUuid: 'service-123', count: 2 }],
      },
    ]);
  });
});
