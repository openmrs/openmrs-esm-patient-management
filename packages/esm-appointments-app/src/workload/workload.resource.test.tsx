import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { useMonthlyAppointmentSummary } from './workload.resource';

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

const countMap = (counts: Record<string, number>, serviceUuid: string) =>
  Object.fromEntries(
    Object.entries(counts).map(([date, count]) => [
      date,
      {
        allAppointmentsCount: count,
        missedAppointmentsCount: 0,
        appointmentDate: new Date(date).getTime(),
        appointmentServiceUuid: serviceUuid,
      },
    ]),
  );

describe('useMonthlyAppointmentSummary', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('returns every day of the month for the selected service, in date order', async () => {
    // 10 days, out of order, so a cap at 6 days or a missing sort would fail
    const selectedServiceCounts = {
      '2026-12-28': 28,
      '2026-12-01': 1,
      '2026-12-14': 14,
      '2026-12-05': 5,
      '2026-12-31': 31,
      '2026-12-08': 8,
      '2026-12-21': 21,
      '2026-12-10': 10,
      '2026-12-03': 3,
      '2026-12-17': 17,
    };

    mockOpenmrsFetch.mockResolvedValue({
      data: [
        {
          appointmentService: { uuid: 'other-service', display: 'Other' },
          appointmentCountMap: countMap({ '2026-12-31': 99 }, 'other-service'),
        },
        {
          appointmentService: { uuid: 'selected-service', display: 'Selected' },
          appointmentCountMap: countMap(selectedServiceCounts, 'selected-service'),
        },
      ],
    } as unknown as FetchResponse);

    const { result } = renderHook(
      () => useMonthlyAppointmentSummary(new Date('2026-12-15T10:00:00'), 'selected-service'),
      { wrapper },
    );

    await waitFor(() => expect(result.current).toHaveLength(10));

    expect(result.current).toEqual([
      { date: '2026-12-01', count: 1 },
      { date: '2026-12-03', count: 3 },
      { date: '2026-12-05', count: 5 },
      { date: '2026-12-08', count: 8 },
      { date: '2026-12-10', count: 10 },
      { date: '2026-12-14', count: 14 },
      { date: '2026-12-17', count: 17 },
      { date: '2026-12-21', count: 21 },
      { date: '2026-12-28', count: 28 },
      { date: '2026-12-31', count: 31 },
    ]);
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('startDate=2026-12-01');
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('endDate=2026-12-31');
  });

  it('returns an empty list when the selected service has no appointments that month', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        {
          appointmentService: { uuid: 'other-service', display: 'Other' },
          appointmentCountMap: countMap({ '2026-12-02': 4 }, 'other-service'),
        },
      ],
    } as unknown as FetchResponse);

    const { result } = renderHook(
      () => useMonthlyAppointmentSummary(new Date('2026-12-15T10:00:00'), 'selected-service'),
      { wrapper },
    );

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });
});
