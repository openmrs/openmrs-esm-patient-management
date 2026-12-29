import { describe, it, expect } from 'vitest';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import {
  formatActiveProviders,
  getAppointmentInterval,
  getPeakConcurrentCount,
  getTimeRange,
  groupAppointmentsByHour,
  resolveServiceColor,
  sortAppointmentsByTime,
  splitSummarizedAppointments,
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
  describe('getPeakConcurrentCount', () => {
    it('does not count back-to-back appointments touching at boundaries as overlapping', () => {
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T09:30:00', '2026-06-09T10:00:00'),
      ];

      expect(getPeakConcurrentCount(appointments)).toBe(1);
    });

    it('counts strictly intersecting intervals accurately across 4 vs 5 threshold', () => {
      const fourOverlapping = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T09:05:00', '2026-06-09T09:35:00'),
        makeAppointment('3', '2026-06-09T09:10:00', '2026-06-09T09:40:00'),
        makeAppointment('4', '2026-06-09T09:15:00', '2026-06-09T09:45:00'),
      ];
      expect(getPeakConcurrentCount(fourOverlapping)).toBe(4);

      const fiveOverlapping = [...fourOverlapping, makeAppointment('5', '2026-06-09T09:20:00', '2026-06-09T09:50:00')];
      expect(getPeakConcurrentCount(fiveOverlapping)).toBe(5);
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

      expect(getPeakConcurrentCount(appointments)).toBe(4);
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
      expect(slots[0]).toMatchObject({ hour: 8, peakConcurrentCount: 1, shouldSummarize: false });
      expect(slots[0].appointments.map((a) => a.uuid)).toEqual(['multi']);

      expect(slots[1]).toMatchObject({ hour: 9, peakConcurrentCount: 4, shouldSummarize: false });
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
      expect(slots[0]).toMatchObject({ hour: 9, peakConcurrentCount: 5, shouldSummarize: true });
      expect(slots[0].appointments).toHaveLength(6);
      expect(slots[1]).toMatchObject({ hour: 10, peakConcurrentCount: 5, shouldSummarize: true });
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

    it('trims whitespace-only service UUIDs and falls back to the service name as the key', () => {
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: '   ',
          name: 'Walk-in',
        }),
        makeAppointment('2', '2026-06-09T09:00:00', '2026-06-09T09:30:00', {
          uuid: ' svc-lab ',
          name: 'Laboratory',
        }),
      ];

      expect(summarizeAppointmentsByService(appointments, 'Unknown service')).toEqual([
        { key: 'svc-lab', uuid: 'svc-lab', name: 'Laboratory', count: 1, color: undefined },
        { key: 'Walk-in', uuid: '', name: 'Walk-in', count: 1, color: undefined },
      ]);
    });
  });

  describe('splitSummarizedAppointments', () => {
    it('returns an empty summary map and all appointments when no hour is summarized', () => {
      const appointments = [
        makeAppointment('1', '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
        makeAppointment('2', '2026-06-09T10:00:00', '2026-06-09T10:30:00'),
      ];
      const hourSlots = groupAppointmentsByHour(appointments);

      const { summarizedSlotByHour, timelineAppointments } = splitSummarizedAppointments(hourSlots, appointments);

      expect(summarizedSlotByHour.size).toBe(0);
      expect(timelineAppointments).toEqual(appointments);
    });

    it('separates summarized slots by hour and excludes their appointments from timelineAppointments', () => {
      const busyAppointments = [1, 2, 3, 4, 5].map((index) =>
        makeAppointment(`9-${index}`, '2026-06-09T09:00:00', '2026-06-09T09:30:00'),
      );
      const normalAppointment = makeAppointment('10-1', '2026-06-09T10:00:00', '2026-06-09T10:30:00');
      const appointments = [...busyAppointments, normalAppointment];
      const hourSlots = groupAppointmentsByHour(appointments);

      const { summarizedSlotByHour, timelineAppointments } = splitSummarizedAppointments(hourSlots, appointments);

      expect(Array.from(summarizedSlotByHour.keys())).toEqual([9]);
      expect(summarizedSlotByHour.get(9)?.peakConcurrentCount).toBe(5);
      expect(timelineAppointments).toEqual([normalAppointment]);
    });
  });

  describe('resolveServiceColor', () => {
    it('prefers serviceColorMap over service.color and falls back to service.color', () => {
      const colorMap = new Map([['svc-1', '#1990DC']]);

      expect(resolveServiceColor({ ...BASE_SERVICE, uuid: 'svc-1', color: '#925FA2' }, colorMap)).toBe('#1990DC');
      expect(resolveServiceColor({ ...BASE_SERVICE, uuid: 'svc-2', color: '#925FA2' }, colorMap)).toBe('#925FA2');
      expect(resolveServiceColor({ ...BASE_SERVICE, uuid: 'svc-2' }, colorMap)).toBeUndefined();
    });
  });

  describe('sortAppointmentsByTime', () => {
    it('sorts chronologically by parsed timestamp in ascending and descending directions', () => {
      const onePm = makeAppointment('1pm', '2026-06-30T13:00:00', '2026-06-30T13:30:00');
      const nineThirtyAm = makeAppointment('930am', '2026-06-30T09:30:00', '2026-06-30T10:00:00');
      const noon = makeAppointment('12pm', '2026-06-30T12:00:00', '2026-06-30T12:30:00');
      const tenAm = makeAppointment('10am', '2026-06-30T10:00:00', '2026-06-30T10:30:00');
      const missingStart = { ...makeAppointment('missing', '2026-06-30T08:00:00', null), startDateTime: null };

      const input = [onePm, missingStart, noon, nineThirtyAm, tenAm];

      expect(sortAppointmentsByTime(input, 'ASC').map((a) => a.uuid)).toEqual([
        '930am',
        '10am',
        '12pm',
        '1pm',
        'missing',
      ]);
      expect(sortAppointmentsByTime(input, 'DESC').map((a) => a.uuid)).toEqual([
        '1pm',
        '12pm',
        '10am',
        '930am',
        'missing',
      ]);
      // Does not mutate caller array
      expect(input.map((a) => a.uuid)).toEqual(['1pm', 'missing', '12pm', '930am', '10am']);
    });
  });

  describe('getTimeRange', () => {
    it('formats start and end times without leading zeros on hours and handles missing/invalid dates', () => {
      const morningWithEnd = makeAppointment('morning', '2026-06-30T08:05:00', '2026-06-30T08:35:00');
      expect(getTimeRange(morningWithEnd)).toBe('8:05 AM – 8:35 AM');

      const afternoonWithEnd = makeAppointment('afternoon', '2026-06-30T13:00:00', '2026-06-30T13:30:00');
      expect(getTimeRange(afternoonWithEnd)).toBe('1:00 PM – 1:30 PM');

      const startOnly = makeAppointment('start-only', '2026-06-30T13:00:00', null);
      expect(getTimeRange(startOnly)).toBe('1:00 PM');

      const endBeforeStart = makeAppointment('end-before', '2026-06-30T13:30:00', '2026-06-30T13:00:00');
      expect(getTimeRange(endBeforeStart)).toBe('1:30 PM');

      const missingStart = { ...startOnly, startDateTime: null };
      expect(getTimeRange(missingStart)).toBe('—');
    });
  });

  describe('formatActiveProviders', () => {
    it('filters out cancelled providers and falls back to -- when none remain', () => {
      expect(
        formatActiveProviders([
          { uuid: 'p-1', name: 'Dr. Cancelled', response: 'CANCELLED' },
          { uuid: 'p-2', name: 'Dr. Jane Doe', response: 'ACCEPTED' },
          { uuid: 'p-3', display: 'Dr. Ali Khan', response: 'AWAITING' },
        ]),
      ).toBe('Dr. Jane Doe, Dr. Ali Khan');

      expect(formatActiveProviders([{ uuid: 'p-1', name: 'Dr. Cancelled', response: 'CANCELLED' }])).toBe('--');
      expect(formatActiveProviders([])).toBe('--');
      expect(formatActiveProviders(null)).toBe('--');
    });
  });
});
