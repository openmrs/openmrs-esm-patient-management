import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { getDefaultsFromConfigSchema, openmrsFetch, useConfig, useSession } from '@openmrs/esm-framework';
import { mockSession } from '__mocks__';
import { type ActiveVisitsConfigSchema, configSchema } from '../config-schema';
import { useActiveVisits } from './active-visits.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig<ActiveVisitsConfigSchema>);
const mockUseSession = vi.mocked(useSession);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
);

const makeVisit = (age: number | null) => ({
  uuid: 'visit-uuid',
  patient: { uuid: 'patient-uuid', identifiers: [], person: { age, display: 'Baby Doe', gender: 'F', attributes: [] } },
  visitType: { uuid: 'visit-type-uuid', display: 'Checkup' },
  location: { uuid: 'location-uuid' },
  startDatetime: '2027-01-01T10:00:00.000+0000',
  encounters: [],
});

describe('useActiveVisits', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema<ActiveVisitsConfigSchema>(configSchema));
    mockUseSession.mockReturnValue(mockSession.data);
  });

  it.each([
    { age: 0, expected: '0' },
    { age: 35, expected: '35' },
    { age: null, expected: null },
  ])('returns $expected for a patient whose age is $age', async ({ age, expected }) => {
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [makeVisit(age)], links: [], totalCount: 1 } } as never);

    const { result } = renderHook(() => useActiveVisits(), { wrapper });

    await waitFor(() => expect(result.current.activeVisits).toHaveLength(1));
    expect(result.current.activeVisits[0].age).toBe(expected);
  });
});
