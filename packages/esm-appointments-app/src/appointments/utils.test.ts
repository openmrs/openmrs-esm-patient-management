import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { AppointmentKind, AppointmentStatus, type Appointment } from '../types';
import { useAppointmentSearchResults, useSearchResults } from './utils';

const mockUnscheduledAppointments = [
  {
    uuid: 'patient-uuid-1',
    patientUuid: 'ignored-uuid-1',
    name: 'Puja Behera',
    identifier: '100GEJ',
    phoneNumber: '123-456-7890',
  },
  {
    uuid: 'patient-uuid-2',
    patientUuid: 'ignored-uuid-2',
    name: 'John Wilson',
    identifier: '200XYZ',
    phoneNumber: '987-654-3210',
  },
];

const createMockAppointment = (
  overrides: Partial<Appointment> & { patientOverrides?: Partial<Appointment['patient']> },
): Appointment => {
  const { patientOverrides, ...rest } = overrides;
  return {
    uuid: 'appt-uuid-1',
    appointmentNumber: '0001',
    appointmentKind: AppointmentKind.SCHEDULED,
    comments: '',
    dateAppointmentScheduled: null,
    endDateTime: null,
    location: { uuid: 'loc-uuid', name: 'Outpatient Clinic' },
    patient: {
      uuid: 'patient-uuid-1',
      name: 'Puja Behera',
      identifier: '100GEJ',
      ...patientOverrides,
    },
    provider: { uuid: 'prov-uuid', display: 'Dr. Cook' },
    providers: [],
    recurring: false,
    service: {
      appointmentServiceId: 1,
      creatorName: 'admin',
      description: 'Outpatient',
      endTime: '17:00',
      initialAppointmentStatus: 'Scheduled',
      maxAppointmentsLimit: null,
      name: 'Outpatient',
      startTime: '08:00',
      uuid: 'service-uuid',
    },
    startDateTime: 1700000000000,
    status: AppointmentStatus.SCHEDULED,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
    ...rest,
  };
};

const mockAppointments: Array<Appointment> = [
  createMockAppointment({
    uuid: 'appt-1',
    status: AppointmentStatus.SCHEDULED,
    patientOverrides: { uuid: 'patient-1', name: 'Puja Behera', identifier: '100GEJ' },
  }),
  createMockAppointment({
    uuid: 'appt-2',
    status: AppointmentStatus.CHECKEDIN,
    patientOverrides: { uuid: 'patient-2', name: 'John Wilson', identifier: '200XYZ' },
  }),
  createMockAppointment({
    uuid: 'appt-3',
    status: AppointmentStatus.CANCELLED,
    patientOverrides: { uuid: 'patient-3', name: 'Puja Sharma', identifier: '300ABC' },
  }),
];

describe('useSearchResults', () => {
  it.each([
    ['normal search', 'puja behera', ['Puja Behera']],
    ['leading whitespace', ' puja behera', ['Puja Behera']],
    ['trailing whitespace', 'puja behera ', ['Puja Behera']],
    ['leading and trailing whitespace', '  puja behera  ', ['Puja Behera']],
    ['uppercase search', 'PUJA BEHERA', ['Puja Behera']],
    ['partial match', 'puja', ['Puja Behera']],
    ['identifier search', '100GEJ', ['Puja Behera']],
    ['identifier search with surrounding whitespace', ' 100gej ', ['Puja Behera']],
  ])('matches results for %s (%j)', (_, searchString, expectedNames) => {
    const { result } = renderHook(() => useSearchResults(mockUnscheduledAppointments, searchString));
    expect(result.current.map((item) => item.name)).toEqual(expectedNames);
  });

  it('keeps internal spaces meaningful', () => {
    const { result: collapsedResult } = renderHook(() => useSearchResults(mockUnscheduledAppointments, 'pujabehera'));
    expect(collapsedResult.current).toEqual([]);

    const { result: doubleSpaceResult } = renderHook(() =>
      useSearchResults(mockUnscheduledAppointments, 'puja  behera'),
    );
    expect(doubleSpaceResult.current).toEqual([]);
  });

  it('returns the original dataset for empty and whitespace-only input', () => {
    const { result: emptyResult } = renderHook(() => useSearchResults(mockUnscheduledAppointments, ''));
    expect(emptyResult.current).toBe(mockUnscheduledAppointments);

    const { result: spacesResult } = renderHook(() => useSearchResults(mockUnscheduledAppointments, '   '));
    expect(spacesResult.current).toBe(mockUnscheduledAppointments);
  });
});

describe('useAppointmentSearchResults', () => {
  it.each([
    ['normal search', 'puja behera', ['appt-1']],
    ['leading whitespace', ' puja behera', ['appt-1']],
    ['trailing whitespace', 'puja behera ', ['appt-1']],
    ['leading and trailing whitespace', '  puja behera  ', ['appt-1']],
    ['uppercase search', 'PUJA BEHERA', ['appt-1']],
    ['uppercase search with whitespace', '  PUJA BEHERA  ', ['appt-1']],
    ['partial match', 'puja', ['appt-1', 'appt-3']],
    ['partial match with whitespace', ' beher ', ['appt-1']],
    ['patient identifier search', '100GEJ', ['appt-1']],
    ['patient identifier search with whitespace', ' 100GEJ ', ['appt-1']],
    ['lowercase partial identifier search', '200xy', ['appt-2']],
  ])('filters appointments for %s (%j)', (_, searchString, expectedUuids) => {
    const { result } = renderHook(() => useAppointmentSearchResults(mockAppointments, searchString, []));
    expect(result.current.map((appointment) => appointment.uuid)).toEqual(expectedUuids);
  });

  it('keeps internal spaces meaningful', () => {
    const { result: noSpaceResult } = renderHook(() => useAppointmentSearchResults(mockAppointments, 'pujabehera', []));
    expect(noSpaceResult.current).toEqual([]);

    const { result: extraSpaceResult } = renderHook(() =>
      useAppointmentSearchResults(mockAppointments, 'puja  behera', []),
    );
    expect(extraSpaceResult.current).toEqual([]);
  });

  it('returns all status-matching appointments for empty and whitespace-only input', () => {
    const { result: emptyResult } = renderHook(() => useAppointmentSearchResults(mockAppointments, '', []));
    expect(emptyResult.current).toEqual(mockAppointments);

    const { result: spacesResult } = renderHook(() => useAppointmentSearchResults(mockAppointments, '   ', []));
    expect(spacesResult.current).toEqual(mockAppointments);
  });

  it('preserves appointment status filtering alongside trimmed search', () => {
    const { result: statusOnlyResult } = renderHook(() =>
      useAppointmentSearchResults(mockAppointments, '   ', [AppointmentStatus.SCHEDULED]),
    );
    expect(statusOnlyResult.current.map((appointment) => appointment.uuid)).toEqual(['appt-1']);

    const { result: combinedResult } = renderHook(() =>
      useAppointmentSearchResults(mockAppointments, '  puja  ', [AppointmentStatus.CANCELLED]),
    );
    expect(combinedResult.current.map((appointment) => appointment.uuid)).toEqual(['appt-3']);
  });
});
