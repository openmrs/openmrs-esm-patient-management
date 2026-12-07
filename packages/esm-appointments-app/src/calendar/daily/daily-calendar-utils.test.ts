import { describe, it, expect } from 'vitest';
import {
  type Appointment,
  AppointmentKind,
  AppointmentStatus,
  type DailyAppointmentsCountByService,
} from '../../types';
import {
  filterAppointmentsByServices,
  filterCalendarEventsByServices,
  getAppointmentInterval,
  getMaxConcurrentOverlaps,
  groupAppointmentsByHour,
  summarizeAppointmentsByService,
} from './daily-calendar-utils';

const BASE_SERVICE: Appointment['service'] = {
  appointmentServiceId: 1,
  creatorName: 'Test Creator',
  description: 'General Medicine service',
  durationMins: 30,
  endTime: '17:00',
  initialAppointmentStatus: 'Scheduled',
  maxAppointmentsLimit: null,
  name: 'General Medicine',
  startTime: '08:00',
  uuid: 'service-general-med',
};

function makeAppointment(
  uuid: string,
  startIso: string,
  endIso: string | null,
  serviceOverrides: Partial<Appointment['service']> = {},
): Appointment {
  return {
    uuid,
    appointmentNumber: `APT-${uuid}`,
    appointmentKind: AppointmentKind.SCHEDULED,
    comments: '',
    startDateTime: new Date(startIso).getTime(),
    endDateTime: endIso === null ? null : new Date(endIso).getTime(),
    location: { uuid: 'loc-1', name: 'Outpatient Clinic' },
    patient: {
      identifier: '100GEJ',
      name: `Patient ${uuid}`,
      uuid: `patient-${uuid}`,
    },
    provider: { uuid: 'prov-1', display: 'Dr. Smith' },
    providers: [{ uuid: 'prov-1' }],
    recurring: false,
    service: { ...BASE_SERVICE, ...serviceOverrides },
    dateAppointmentScheduled: new Date('2026-06-09T00:00:00.000Z').getTime(),
    status: AppointmentStatus.SCHEDULED,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
  };
}

describe('daily-calendar-utils', () => {
  describe('getMaxConcurrentOverlaps', () => {
    it('does not count back-to-back appointments touching at boundaries as overlapping', () => {
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
      ];

      expect(getMaxConcurrentOverlaps(appointments)).toBe(1);
    });

    it('counts strictly intersecting intervals accurately across 4 vs 5 threshold', () => {
      const fourOverlapping = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T09:05:00', '2026-06-09T09:35:00'),
        makeAppointment('3', '2026-06-09T09:10:00', '2026-06-09T09:40:00'),
        makeAppointment('4', '2026-06-09T09:15:00', '2026-06-09T09:45:00'),
      ];
      expect(getMaxConcurrentOverlaps(fourOverlapping)).toBe(4);

      const fiveOverlapping = [...fourOverlapping, makeAppointment('5', '2026-06-09T09:20:00', '2026-06-09T09:50:00')];
      expect(getMaxConcurrentOverlaps(fiveOverlapping)).toBe(5);
    });

    it('handles two back-to-back waves of four appointments without exceeding 4 concurrent overlaps', () => {
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('3', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('4', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('5', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
        makeAppointment('6', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
        makeAppointment('7', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
        makeAppointment('8', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
      ];

      expect(getMaxConcurrentOverlaps(appointments)).toBe(4);
    });

    it('treats zero-duration appointments as non-overlapping and falls back when endDateTime is null', () => {
      const zeroLength = makeAppointment('zero', '2026-06-09T09:00:00', '2026-06-09T09:00:00');
      expect(getAppointmentInterval(zeroLength)).toBeNull();

      const missingEnd = makeAppointment('missing-end', '2026-06-09T09:00:00', null, { durationMins: 20 });
      const interval = getAppointmentInterval(missingEnd);
      expect(interval).toEqual({
        start: new Date('2026-06-09T09:00:00').getTime(),
        end: new Date('2026-06-09T09:20:00').getTime(),
      });
    });
  });

  describe('groupAppointmentsByHour', () => {
    it('groups every appointment in exactly one hour (its start hour), including multi-hour appointments', () => {
      const multiHour = makeAppointment('multi', '2026-06-09T08:30:00', '2026-06-09T11:30:00');
      const nineAmAppts = [
        makeAppointment('a', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('b', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('c', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('d', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
      ];

      const slots = groupAppointmentsByHour([multiHour, ...nineAmAppts]);

      expect(slots).toHaveLength(2);
      expect(slots[0]).toMatchObject({ hour: 8, peakOverlapCount: 1, shouldSummarize: false });
      expect(slots[0].appointments.map((a) => a.uuid)).toEqual(['multi']);

      expect(slots[1]).toMatchObject({ hour: 9, peakOverlapCount: 4, shouldSummarize: false });
      expect(slots[1].appointments.map((a) => a.uuid)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('flags busy hours with > 4 concurrent overlaps separately in chronological order', () => {
      const appointments = [
        // 9 AM: 6 total appointments, 5 overlap at 09:00-09:30 and 1 is 09:30-10:00
        makeAppointment('9-1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('9-2', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('9-3', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('9-4', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('9-5', '2026-06-09T09:15:00', '2026-06-09T09:45:00'),
        makeAppointment('9-6', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
        // 10 AM: 5 overlapping appointments
        makeAppointment('10-1', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
        makeAppointment('10-2', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
        makeAppointment('10-3', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
        makeAppointment('10-4', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
        makeAppointment('10-5', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
      ];

      const slots = groupAppointmentsByHour(appointments);
      expect(slots).toHaveLength(2);
      expect(slots[0]).toMatchObject({ hour: 9, peakOverlapCount: 5, shouldSummarize: true });
      expect(slots[0].appointments).toHaveLength(6);
      expect(slots[1]).toMatchObject({ hour: 10, peakOverlapCount: 5, shouldSummarize: true });
      expect(slots[1].appointments).toHaveLength(5);
    });
  });

  describe('summarizeAppointmentsByService', () => {
    it('aggregates counts per service, sorts by count desc then name asc, and resolves colors', () => {
      const colorMap = new Map([
        ['svc-gen', '#73A947'],
        ['svc-hiv', '#1990DC'],
      ]);
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: 'svc-hiv',
          name: 'HIV Clinic',
        }),
        makeAppointment('2', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: 'svc-gen',
          name: 'General Medicine',
        }),
        makeAppointment('3', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: 'svc-gen',
          name: 'General Medicine',
        }),
        makeAppointment('4', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: 'svc-tb',
          name: 'TB Clinic',
          color: '#925FA2',
        }),
      ];

      const summary = summarizeAppointmentsByService(appointments, 'Unknown service', colorMap);

      expect(summary).toEqual([
        { key: 'svc-gen', uuid: 'svc-gen', name: 'General Medicine', count: 2, color: '#73A947' },
        { key: 'svc-hiv', uuid: 'svc-hiv', name: 'HIV Clinic', count: 1, color: '#1990DC' },
        { key: 'svc-tb', uuid: 'svc-tb', name: 'TB Clinic', count: 1, color: '#925FA2' },
      ]);
    });
  });

  describe('filterAppointmentsByServices', () => {
    it('returns all appointments when no service filter is active and matches by UUID when active', () => {
      const genMed = makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
        uuid: 'svc-gen',
        name: 'General Medicine',
      });
      const lab = makeAppointment('2', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
        uuid: 'svc-lab',
        name: 'Laboratory',
      });
      const unknownService = makeAppointment('3', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
        uuid: '',
        name: '',
      });

      expect(filterAppointmentsByServices([genMed, lab, unknownService], [])).toHaveLength(3);
      expect(filterAppointmentsByServices([genMed, lab, unknownService], ['svc-lab'])).toEqual([lab]);
    });
  });

  describe('filterCalendarEventsByServices', () => {
    it('filters monthly summary events to matching service UUIDs and drops empty dates', () => {
      const events: Array<DailyAppointmentsCountByService> = [
        {
          appointmentDate: '2026-06-09',
          services: [
            { serviceUuid: 'svc-gen', serviceName: 'General Medicine', count: 3 },
            { serviceUuid: 'svc-lab', serviceName: 'Laboratory', count: 2 },
          ],
        },
        {
          appointmentDate: '2026-06-10',
          services: [{ serviceUuid: 'svc-gen', serviceName: 'General Medicine', count: 4 }],
        },
      ];

      expect(filterCalendarEventsByServices(events, [])).toEqual(events);
      expect(filterCalendarEventsByServices(events, ['svc-lab'])).toEqual([
        {
          appointmentDate: '2026-06-09',
          services: [{ serviceUuid: 'svc-lab', serviceName: 'Laboratory', count: 2 }],
        },
      ]);
    });
  });
});
