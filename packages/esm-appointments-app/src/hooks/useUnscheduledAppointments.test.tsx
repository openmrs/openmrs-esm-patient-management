import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { type FetchResponse, getDefaultsFromConfigSchema, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { type ConfigObject, configSchema } from '../config-schema';
import { useUnscheduledAppointments } from './useUnscheduledAppointments';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);

vi.mock('./useSelectedDate', () => ({
  useSelectedDate: () => '2026-06-09',
}));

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

const mockUnscheduledAppointment = (overrides = {}) => ({
  age: 20,
  dob: 1262304000,
  gender: 'M',
  identifiers: [{ identifier: 'PAT-001', identifierName: 'OpenMRS ID' }],
  name: 'Test Patient',
  phoneNumber: '123-456-7890',
  uuid: 'patient-uuid',
  visit: { startDateTime: new Date(), stopDateTime: new Date(), visitType: 'Outpatient' },
  ...overrides,
});

describe('useUnscheduledAppointments', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      patientIdentifierType: 'OpenMRS ID',
    });
  });

  it('picks the identifier of the configured type', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockUnscheduledAppointment({
          identifiers: [
            { identifier: 'LEGACY-9', identifierName: 'Legacy ID' },
            { identifier: 'PAT-001', identifierName: 'OpenMRS ID' },
          ],
        }),
      ],
    } as FetchResponse);

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data[0].identifier).toBe('PAT-001');
  });

  it('falls back to the first identifier when no identifier type is configured', async () => {
    mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), patientIdentifierType: '' });
    mockOpenmrsFetch.mockResolvedValue({
      data: [mockUnscheduledAppointment({ identifiers: [{ identifier: 'LEGACY-9', identifierName: 'Legacy ID' }] })],
    } as FetchResponse);

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data[0].identifier).toBe('LEGACY-9');
  });

  it('falls back to the first identifier when the patient has none of the configured type', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [mockUnscheduledAppointment({ identifiers: [{ identifier: 'LEGACY-9', identifierName: 'Legacy ID' }] })],
    } as FetchResponse);

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data[0].identifier).toBe('LEGACY-9');
  });

  it('returns an undefined identifier instead of throwing when the patient has none', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [mockUnscheduledAppointment({ identifiers: [] }), mockUnscheduledAppointment({ identifiers: undefined })],
    } as FetchResponse);

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeUndefined();
    expect(result.current.data).toHaveLength(2);
    expect(result.current.data[0].identifier).toBeUndefined();
    expect(result.current.data[1].identifier).toBeUndefined();
  });

  it('returns an undefined dateTime instead of throwing when the patient has no visit', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [mockUnscheduledAppointment({ visit: undefined })],
    } as FetchResponse);

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeUndefined();
    expect(result.current.data[0].dateTime).toBeUndefined();
  });

  it('surfaces an error when the fetch fails', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useUnscheduledAppointments(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeDefined();
    expect(result.current.data).toEqual([]);
  });
});
