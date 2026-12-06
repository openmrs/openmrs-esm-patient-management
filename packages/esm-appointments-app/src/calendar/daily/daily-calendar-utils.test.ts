import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import {
  buildTimelineSections,
  computeCardGeometry,
  formatAppointmentTimeRange,
  formatCompactTime,
  getAppointmentProviderName,
  getAppointmentServiceColor,
  layoutDayAppointments,
} from './daily-calendar-utils';

const makeAppointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  uuid: 'appt-1',
  appointmentNumber: 'APT-001',
  appointmentKind: AppointmentKind.SCHEDULED,
  comments: '',
  endDateTime: new Date('2026-07-01T09:30:00').getTime(),
  location: { uuid: 'loc-1', name: 'Outpatient Clinic' },
  patient: { identifier: '100', name: 'Jane Doe', uuid: 'pat-1' },
  provider: { uuid: 'prov-1', display: 'Dr. Fallback' },
  providers: [{ uuid: 'prov-1', name: 'Dr. Primary' }],
  recurring: false,
  service: {
    appointmentServiceId: 1,
    creatorName: 'Admin',
    description: '',
    durationMins: 30,
    endTime: '17:00',
    initialAppointmentStatus: 'Scheduled',
    maxAppointmentsLimit: null,
    name: 'General Medicine',
    startTime: '08:00',
    uuid: 'svc-1',
  },
  startDateTime: new Date('2026-07-01T09:00:00').getTime(),
  dateAppointmentScheduled: new Date('2026-07-01T00:00:00.000Z').getTime(),
  status: AppointmentStatus.SCHEDULED,
  voided: false,
  extensions: {},
  teleconsultationLink: null,
  ...overrides,
});

describe('daily-calendar-utils', () => {
  const selectedDate = dayjs('2026-07-01');

  describe('formatCompactTime and formatAppointmentTimeRange', () => {
    it('omits :00 on exact hours and keeps minutes otherwise', () => {
      expect(formatCompactTime(new Date('2026-07-01T00:00:00'))).toBe('12 AM');
      expect(formatCompactTime(new Date('2026-07-01T09:00:00'))).toBe('9 AM');
      expect(formatCompactTime(new Date('2026-07-01T12:00:00'))).toBe('12 PM');
      expect(formatCompactTime(new Date('2026-07-01T14:05:00'))).toBe('2:05 PM');
    });

    it('formats time ranges and handles missing end times', () => {
      const start = new Date('2026-07-01T09:30:00').getTime();
      const end = new Date('2026-07-01T10:00:00').getTime();
      expect(formatAppointmentTimeRange(start, end)).toBe('9:30 AM – 10 AM');
      expect(formatAppointmentTimeRange(start, null)).toBe('9:30 AM');
    });
  });

  describe('getAppointmentProviderName and getAppointmentServiceColor', () => {
    it('prefers ACCEPTED provider, then first provider, then appointment.provider', () => {
      const withAccepted = makeAppointment({
        providers: [
          { uuid: 'p1', name: 'Dr. Declined', response: 'DECLINED' },
          { uuid: 'p2', name: 'Dr. Accepted', response: 'ACCEPTED' },
        ],
      });
      expect(getAppointmentProviderName(withAccepted)).toBe('Dr. Accepted');

      const withProviderDisplay = makeAppointment({
        providers: [],
        provider: { uuid: 'p3', person: { uuid: 'per-1', display: 'Dr. Person' } } as Appointment['provider'],
      });
      expect(getAppointmentProviderName(withProviderDisplay)).toBe('Dr. Person');

      const withoutProvider = makeAppointment({
        providers: [],
        provider: undefined as unknown as Appointment['provider'],
      });
      expect(getAppointmentProviderName(withoutProvider)).toBeNull();
    });

    it('resolves color from serviceColorMap before service.color or hash fallback', () => {
      const map = new Map([['svc-1', '#1990DC']]);
      expect(getAppointmentServiceColor(makeAppointment(), map)).toBe('#1990DC');
      expect(
        getAppointmentServiceColor(makeAppointment({ service: { ...makeAppointment().service, color: '#73A947' } })),
      ).toBe('#73A947');
      expect(getAppointmentServiceColor(makeAppointment())).toMatch(/^#[0-9A-F]{6}$/);
    });
  });

  describe('layoutDayAppointments', () => {
    it('filters out appointments not belonging to the selected day or missing startDateTime', () => {
      const appts = [
        makeAppointment({ uuid: 'prev', startDateTime: new Date('2026-06-30T23:45:00').getTime() }),
        makeAppointment({ uuid: 'next', startDateTime: new Date('2026-07-02T00:05:00').getTime() }),
        makeAppointment({ uuid: 'null-start', startDateTime: null }),
        makeAppointment({ uuid: 'today', startDateTime: new Date('2026-07-01T10:00:00').getTime() }),
      ];

      const positioned = layoutDayAppointments(appts, selectedDate);
      expect(positioned.map((p) => p.appointment.uuid)).toEqual(['today']);
    });

    it('assigns non-overlapping columns for 4 simultaneous and partially overlapping appointments', () => {
      const appts = [
        makeAppointment({
          uuid: 'agnes',
          startDateTime: new Date('2026-07-01T09:00:00').getTime(),
          endDateTime: new Date('2026-07-01T09:10:00').getTime(),
        }),
        makeAppointment({
          uuid: 'tomas',
          startDateTime: new Date('2026-07-01T09:10:00').getTime(),
          endDateTime: new Date('2026-07-01T09:50:00').getTime(),
        }),
        makeAppointment({
          uuid: 'kevin',
          startDateTime: new Date('2026-07-01T09:23:00').getTime(),
          endDateTime: new Date('2026-07-01T10:08:00').getTime(),
        }),
        makeAppointment({
          uuid: 'owen',
          startDateTime: new Date('2026-07-01T09:30:00').getTime(),
          endDateTime: new Date('2026-07-01T10:00:00').getTime(),
        }),
        makeAppointment({
          uuid: 'priya',
          startDateTime: new Date('2026-07-01T09:40:00').getTime(),
          endDateTime: new Date('2026-07-01T09:55:00').getTime(),
        }),
        makeAppointment({
          uuid: 'hana',
          startDateTime: new Date('2026-07-01T09:50:00').getTime(),
          endDateTime: new Date('2026-07-01T10:20:00').getTime(),
        }),
        makeAppointment({
          uuid: 'rosa',
          startDateTime: new Date('2026-07-01T10:14:00').getTime(),
          endDateTime: new Date('2026-07-01T10:44:00').getTime(),
        }),
      ];

      const positioned = layoutDayAppointments(appts, selectedDate);
      const byId = Object.fromEntries(positioned.map((p) => [p.appointment.uuid, p]));

      expect(byId.agnes.column).toBe(0);
      expect(byId.agnes.totalColumns).toBe(1);
      expect(byId.tomas.column).toBe(0);
      expect(byId.kevin.column).toBe(1);
      expect(byId.owen.column).toBe(2);
      expect(byId.priya.column).toBe(3);
      expect(byId.hana.column).toBe(0);
      expect(byId.rosa.column).toBe(1);
      expect(byId.tomas.totalColumns).toBe(4);
      expect(byId.rosa.totalColumns).toBe(4);
    });

    it('clamps appointments crossing midnight at 1440 minutes while keeping displayEndMs', () => {
      const crossing = makeAppointment({
        uuid: 'midnight',
        startDateTime: new Date('2026-07-01T23:30:00').getTime(),
        endDateTime: new Date('2026-07-02T00:30:00').getTime(),
      });

      const [item] = layoutDayAppointments([crossing], selectedDate);
      expect(item.clampedEndMinutes).toBe(1440);
      expect(item.durationMinutes).toBe(30);
      expect(formatAppointmentTimeRange(item.appointment.startDateTime!, item.displayEndMs)).toBe(
        '11:30 PM – 12:30 AM',
      );
    });
  });

  describe('buildTimelineSections and computeCardGeometry', () => {
    it('returns one full-day empty section when there are no appointments', () => {
      const sections = buildTimelineSections([]);
      expect(sections).toHaveLength(1);
      expect(sections[0]).toMatchObject({
        type: 'empty',
        startHour: 0,
        endHour: 23,
        rangeLabel: '12 AM – 12 AM',
      });
    });

    it('keeps all hours spanned by a multi-hour appointment in one active segment', () => {
      const multiHour = makeAppointment({
        uuid: 'long',
        startDateTime: new Date('2026-07-01T09:15:00').getTime(),
        endDateTime: new Date('2026-07-01T11:15:00').getTime(),
      });
      const positioned = layoutDayAppointments([multiHour], selectedDate);
      const sections = buildTimelineSections(positioned);

      expect(sections.map((s) => s.id)).toEqual(['empty-0-8', 'active-9-11', 'empty-12-23']);
    });

    it('computes proportional geometry, compact threshold, and boundary clamping', () => {
      const shortLate = makeAppointment({
        uuid: 'late-short',
        startDateTime: new Date('2026-07-01T23:55:00').getTime(),
        endDateTime: new Date('2026-07-01T23:58:00').getTime(),
      });
      const [item] = layoutDayAppointments([shortLate], selectedDate);
      const geo = computeCardGeometry(item, 23, 1);

      expect(geo.heightPx).toBe(20);
      expect(geo.topPx).toBe(100);
      expect(geo.isCompact).toBe(true);
    });
  });
});
