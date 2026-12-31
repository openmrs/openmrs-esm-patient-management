import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { useSWRConfig } from 'swr';
import { type FetchResponse, launchWorkspace2, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { appointmentDetailsWorkspace } from '../../constants';
import { type Appointment, type AppointmentsCalendarFilters, AppointmentKind, AppointmentStatus } from '../../types';
import DailyCalendarView, { layoutAppointments } from './daily-calendar-view.component';
import DailyHourSummaryCard from './daily-hour-summary-card.component';

// The framework's test mock has no getDefaultCalendar; leaving it unset falls back to the Gregorian calendar
vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);

const defaultProps = {
  calendarSelectedDate: dayjs('2026-06-09'),
  onServiceFilterChange: vi.fn(),
};

const mockAppointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
  appointmentNumber: 'APT-0001',
  appointmentKind: AppointmentKind.SCHEDULED,
  comments: '',
  endDateTime: new Date('2026-06-09T09:30:00').getTime(),
  location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', name: 'Inpatient Ward' },
  patient: {
    identifier: '100GEJ',
    name: 'John Wilson',
    uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
  },
  provider: { uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', display: 'Dr. James Cook' },
  providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', name: 'Dr. James Cook' }],
  recurring: false,
  service: {
    appointmentServiceId: 1,
    creatorName: 'Test Creator',
    description: 'Outpatient service',
    durationMins: 30,
    endTime: '17:00',
    initialAppointmentStatus: 'Scheduled',
    maxAppointmentsLimit: null,
    name: 'Outpatient',
    startTime: '08:00',
    uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
  },
  startDateTime: new Date('2026-06-09T09:00:00').getTime(),
  dateAppointmentScheduled: new Date('2026-06-09T00:00:00.000Z').getTime(),
  status: AppointmentStatus.SCHEDULED,
  voided: false,
  extensions: {},
  teleconsultationLink: null,
  ...overrides,
});

describe('DailyCalendarView', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockLaunchWorkspace2.mockClear();
  });

  it('shows loading spinner while fetching', () => {
    mockOpenmrsFetch.mockReturnValue(new Promise(() => {}));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);
    expect(screen.getByText(/Loading appointments/i)).toBeInTheDocument();
  });

  it('folds the entire day into one empty row when there are no appointments, and expands/collapses it', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('12 AM – 12 AM · No appointments');
    expect(screen.queryByText('9 AM')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getByText('9 AM')).toBeInTheDocument();
    expect(screen.getByText('11 PM')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.queryByText('9 AM')).not.toBeInTheDocument();
  });

  it('places appointment at its start time with height matching duration, showing patient, time range, provider, and service color', async () => {
    const serviceColorMap = new Map([['e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90', '#1990DC']]);
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-1',
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
          endDateTime: new Date('2026-06-09T11:00:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} serviceColorMap={serviceColorMap} />);

    const card = await screen.findByTestId('appointment-card-appt-1');
    expect(card).toHaveStyle({
      top: '30px',
      height: '90px',
      borderLeftColor: '#1990DC',
    });
    expect(card.style.getPropertyValue('--service-color')).toBe('#1990DC');
    expect(card).toHaveAttribute('data-compact', 'false');
    expect(screen.getByText('John Wilson')).toBeInTheDocument();
    expect(screen.getByText('9:30 AM – 11:00 AM · Dr. James Cook')).toBeInTheDocument();
  });

  it('renders very short appointments on a single compact line so they stay readable', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-short',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:10:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card = await screen.findByTestId('appointment-card-appt-short');
    expect(card).toHaveAttribute('data-compact', 'true');
    expect(card).toHaveStyle({ height: '24px' });
    expect(screen.getByText('John Wilson')).toBeInTheDocument();
    expect(screen.getByText('9:00 AM – 9:10 AM')).toBeInTheDocument();
  });

  it('keeps all hours covered by a multi-hour appointment unfolded', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'multi-hour',
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
          endDateTime: new Date('2026-06-09T11:30:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByTestId('appointment-card-multi-hour');
    expect(screen.getByText('9 AM')).toBeInTheDocument();
    expect(screen.getByText('10 AM')).toBeInTheDocument();
    expect(screen.getByText('11 AM')).toBeInTheDocument();
    expect(screen.getByText('12 AM – 9 AM · No appointments')).toBeInTheDocument();
    expect(screen.getByText('12 PM – 12 AM · No appointments')).toBeInTheDocument();
  });

  it('places up to four overlapping appointments side by side without hiding any', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'overlap-1',
          patient: { identifier: '1', name: 'Patient One', uuid: 'p1' },
          startDateTime: new Date('2026-06-09T10:00:00').getTime(),
          endDateTime: new Date('2026-06-09T11:00:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-2',
          patient: { identifier: '2', name: 'Patient Two', uuid: 'p2' },
          startDateTime: new Date('2026-06-09T10:00:00').getTime(),
          endDateTime: new Date('2026-06-09T10:45:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-3',
          patient: { identifier: '3', name: 'Patient Three', uuid: 'p3' },
          startDateTime: new Date('2026-06-09T10:15:00').getTime(),
          endDateTime: new Date('2026-06-09T11:00:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-4',
          patient: { identifier: '4', name: 'Patient Four', uuid: 'p4' },
          startDateTime: new Date('2026-06-09T10:30:00').getTime(),
          endDateTime: new Date('2026-06-09T11:00:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const cards = await Promise.all([
      screen.findByTestId('appointment-card-overlap-1'),
      screen.findByTestId('appointment-card-overlap-2'),
      screen.findByTestId('appointment-card-overlap-3'),
      screen.findByTestId('appointment-card-overlap-4'),
    ]);

    expect(new Set(cards.map((c) => c.style.left))).toEqual(
      new Set(['calc(0% + 2px)', 'calc(25% + 2px)', 'calc(50% + 2px)', 'calc(75% + 2px)']),
    );
    cards.forEach((c) => {
      expect(c).toHaveStyle({ width: 'calc(25% - 4px)' });
    });
  });

  it('computes equal-width columns for 5 and 8 simultaneous appointments in layoutAppointments and collapses them into a summary card in day view', async () => {
    const fiveAppointments = Array.from({ length: 5 }, (_, idx) =>
      mockAppointment({
        uuid: `five-${idx}`,
        patient: { identifier: `${idx}`, name: `Patient ${idx + 1}`, uuid: `p-${idx}` },
        startDateTime: new Date('2026-06-09T10:00:00').getTime(),
        endDateTime: new Date('2026-06-09T11:00:00').getTime(),
      }),
    );
    const dayStartMs = dayjs('2026-06-09').startOf('day').valueOf();
    const dayEndMs = dayjs('2026-06-09').add(1, 'day').startOf('day').valueOf();

    const placedFive = layoutAppointments(fiveAppointments, dayStartMs, dayEndMs);
    expect(placedFive).toHaveLength(5);
    expect(new Set(placedFive.map((item) => item.col))).toEqual(new Set([0, 1, 2, 3, 4]));
    placedFive.forEach((item) => expect(item.totalCols).toBe(5));

    const eightAppointments = Array.from({ length: 8 }, (_, idx) =>
      mockAppointment({
        uuid: `eight-${idx}`,
        patient: { identifier: `${idx}`, name: `Patient ${idx + 1}`, uuid: `p-${idx}` },
        startDateTime: new Date('2026-06-09T10:00:00').getTime(),
        endDateTime: new Date('2026-06-09T11:00:00').getTime(),
      }),
    );
    const placedEight = layoutAppointments(eightAppointments, dayStartMs, dayEndMs);
    expect(placedEight).toHaveLength(8);
    expect(new Set(placedEight.map((item) => item.col))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    placedEight.forEach((item) => expect(item.totalCols).toBe(8));

    mockOpenmrsFetch.mockResolvedValue({ data: eightAppointments } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const summaryCard = await screen.findByTestId('hour-summary-card-10');
    expect(within(summaryCard).getByText('8 appointments')).toBeInTheDocument();
    expect(within(summaryCard).getByText('8 overlap at once — over the legible limit.')).toBeInTheDocument();
    expect(screen.queryByTestId('appointment-card-eight-0')).not.toBeInTheDocument();
  });

  it('folds stretches of empty hours around appointments and supports Expand/Collapse', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'morning',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T10:00:00').getTime(),
        }),
        mockAppointment({
          uuid: 'afternoon',
          startDateTime: new Date('2026-06-09T14:00:00').getTime(),
          endDateTime: new Date('2026-06-09T15:00:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('12 AM – 9 AM · No appointments');
    expect(screen.getByText('10 AM – 2 PM · No appointments')).toBeInTheDocument();
    expect(screen.getByText('3 PM – 12 AM · No appointments')).toBeInTheDocument();
    expect(screen.getByText('9 AM')).toBeInTheDocument();
    expect(screen.getByText('2 PM')).toBeInTheDocument();
    expect(screen.queryByText('11 AM')).not.toBeInTheDocument();

    const expandButtons = screen.getAllByRole('button', { name: 'Expand' });
    await user.click(expandButtons[1]);

    expect(screen.getByText('11 AM')).toBeInTheDocument();
    expect(screen.getByText('1 PM')).toBeInTheDocument();
    expect(screen.getByTestId('empty-hour-11')).toHaveStyle({ height: '60px' });
    // Other stretches remain collapsed
    expect(screen.queryByText('12 AM')).not.toBeInTheDocument();
    expect(screen.queryByText('3 PM')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.queryByText('11 AM')).not.toBeInTheDocument();
  });

  it('handles appointments near midnight (12:00 AM start and crossing midnight)', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'midnight-start',
          patient: { identifier: '1', name: 'Midnight Patient', uuid: 'p1' },
          startDateTime: new Date('2026-06-09T00:00:00').getTime(),
          endDateTime: new Date('2026-06-09T00:30:00').getTime(),
        }),
        mockAppointment({
          uuid: 'late-midnight',
          patient: { identifier: '2', name: 'Late Patient', uuid: 'p2' },
          startDateTime: new Date('2026-06-09T23:30:00').getTime(),
          endDateTime: new Date('2026-06-10T00:30:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const midnightCard = await screen.findByTestId('appointment-card-midnight-start');
    const lateCard = await screen.findByTestId('appointment-card-late-midnight');

    expect(midnightCard).toHaveStyle({ top: '0px', height: '30px' });
    expect(lateCard).toHaveStyle({ top: '30px', height: '30px' });
    expect(screen.getByText('12 AM')).toBeInTheDocument();
    expect(screen.getByText('11 PM')).toBeInTheDocument();
    expect(screen.getByText('1 AM – 11 PM · No appointments')).toBeInTheDocument();
  });

  it('updates the timeline and resets expanded stretches when moving to the next day', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockImplementation((url) => {
      if (String(url).includes('2026-06-09')) {
        return Promise.resolve({
          data: [
            mockAppointment({
              uuid: 'day-1',
              patient: { identifier: '1', name: 'Day One Patient', uuid: 'p1' },
              startDateTime: new Date('2026-06-09T09:00:00').getTime(),
              endDateTime: new Date('2026-06-09T10:00:00').getTime(),
            }),
          ],
        } as FetchResponse);
      }
      return Promise.resolve({
        data: [
          mockAppointment({
            uuid: 'day-2',
            patient: { identifier: '2', name: 'Day Two Patient', uuid: 'p2' },
            startDateTime: new Date('2026-06-10T15:00:00').getTime(),
            endDateTime: new Date('2026-06-10T16:00:00').getTime(),
          }),
        ],
      } as FetchResponse);
    });

    const { rerender } = renderWithSwr(
      <DailyCalendarView calendarSelectedDate={dayjs('2026-06-09')} onServiceFilterChange={vi.fn()} />,
    );
    await screen.findByText('Day One Patient');
    await user.click(screen.getAllByRole('button', { name: 'Expand' })[0]);
    expect(screen.getByText('12 AM')).toBeInTheDocument();

    rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} onServiceFilterChange={vi.fn()} />);
    await screen.findByText('Day Two Patient');
    await waitFor(() => expect(screen.queryByText('Day One Patient')).not.toBeInTheDocument());
    expect(screen.queryByText('12 AM')).not.toBeInTheDocument();
    expect(screen.getByText('3 PM')).toBeInTheDocument();
  });

  it('shows an error notification instead of an empty day when fetching fails', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Network failure'));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('Error loading appointments');
    expect(screen.queryByText('12 AM – 12 AM · No appointments')).not.toBeInTheDocument();
  });

  it('places back-to-back short appointments side by side so min-height boxes do not overlap', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'short-1',
          patient: { identifier: '1', name: 'Patient A', uuid: 'p1' },
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:10:00').getTime(),
        }),
        mockAppointment({
          uuid: 'short-2',
          patient: { identifier: '2', name: 'Patient B', uuid: 'p2' },
          startDateTime: new Date('2026-06-09T09:10:00').getTime(),
          endDateTime: new Date('2026-06-09T09:20:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card1 = await screen.findByTestId('appointment-card-short-1');
    const card2 = await screen.findByTestId('appointment-card-short-2');
    expect(card1).toHaveStyle({ width: 'calc(50% - 4px)', left: 'calc(0% + 2px)' });
    expect(card2).toHaveStyle({ width: 'calc(50% - 4px)', left: 'calc(50% + 2px)' });
  });

  it('falls back to service duration when endDateTime is null', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'no-end',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: null,
          service: { ...mockAppointment().service, durationMins: 60 },
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card = await screen.findByTestId('appointment-card-no-end');
    expect(card).toHaveStyle({ top: '0px', height: '60px' });
    expect(screen.getByText('9:00 AM · Dr. James Cook')).toBeInTheDocument();
  });

  describe('Daylight Saving Time (America/New_York)', () => {
    it('places 3:00–3:30 AM and 11:30 PM appointments accurately on spring-forward day (2026-03-08)', async () => {
      const originalTz = process.env.TZ;
      process.env.TZ = 'America/New_York';
      try {
        expect(new Date('2026-03-08T12:00:00').getTimezoneOffset()).toBe(240);
        mockOpenmrsFetch.mockResolvedValue({
          data: [
            mockAppointment({
              uuid: 'dst-spring-3am',
              patient: { identifier: '1', name: 'Spring Patient', uuid: 'p1' },
              startDateTime: new Date('2026-03-08T03:00:00').getTime(),
              endDateTime: new Date('2026-03-08T03:30:00').getTime(),
            }),
            mockAppointment({
              uuid: 'dst-spring-1130pm',
              patient: { identifier: '2', name: 'Late Spring Patient', uuid: 'p2' },
              startDateTime: new Date('2026-03-08T23:30:00').getTime(),
              endDateTime: new Date('2026-03-09T00:30:00').getTime(),
            }),
          ],
        } as FetchResponse);

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-03-08')} onServiceFilterChange={vi.fn()} />);

        const springCard = await screen.findByTestId('appointment-card-dst-spring-3am');
        const lateCard = await screen.findByTestId('appointment-card-dst-spring-1130pm');
        expect(springCard).toHaveStyle({ top: '0px', height: '30px' });
        expect(lateCard).toHaveStyle({ top: '30px', height: '30px' });
        expect(screen.getByText('3 AM')).toBeInTheDocument();
        expect(screen.getByText('11 PM')).toBeInTheDocument();
        expect(springCard).toHaveTextContent('Spring Patient · 3:00 AM – 3:30 AM · Dr. James Cook');
      } finally {
        process.env.TZ = originalTz;
      }
    });

    it('renders 1:30 AM once in 1 AM row, clamps 11:30 PM, and keeps 24 unique hours on fall-back day (2026-11-01)', async () => {
      const originalTz = process.env.TZ;
      process.env.TZ = 'America/New_York';
      try {
        expect(new Date('2026-11-01T12:00:00').getTimezoneOffset()).toBe(300);
        const user = userEvent.setup();
        mockOpenmrsFetch.mockResolvedValue({
          data: [
            mockAppointment({
              uuid: 'dst-fall-130am',
              patient: { identifier: '1', name: 'Fall Patient', uuid: 'p1' },
              startDateTime: new Date('2026-11-01T06:30:00.000Z').getTime(), // 1:30 AM EST
              endDateTime: new Date('2026-11-01T07:00:00.000Z').getTime(), // 2:00 AM EST
            }),
            mockAppointment({
              uuid: 'dst-fall-1130pm',
              patient: { identifier: '2', name: 'Late Fall Patient', uuid: 'p2' },
              startDateTime: new Date('2026-11-01T23:30:00').getTime(),
              endDateTime: new Date('2026-11-02T00:30:00').getTime(),
            }),
          ],
        } as FetchResponse);

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-11-01')} onServiceFilterChange={vi.fn()} />);

        const fallCard = await screen.findByTestId('appointment-card-dst-fall-130am');
        const lateCard = await screen.findByTestId('appointment-card-dst-fall-1130pm');
        expect(fallCard).toHaveStyle({ top: '30px', height: '30px' });
        expect(lateCard).toHaveStyle({ top: '30px', height: '30px' });
        expect(screen.getAllByTestId('appointment-card-dst-fall-130am')).toHaveLength(1);
        expect(screen.getByText('Fall Patient')).toBeInTheDocument();
        expect(screen.getByText('1 AM')).toBeInTheDocument();
        expect(screen.getByText('11 PM')).toBeInTheDocument();

        // Expand empty stretches and verify all 24 hours (12 AM..11 PM) appear once each
        await user.click(screen.getAllByRole('button', { name: 'Expand' })[0]);
        await user.click(screen.getAllByRole('button', { name: 'Expand' })[0]);
        expect(screen.getAllByText('1 AM')).toHaveLength(1);
        expect(screen.getByText('12 AM')).toBeInTheDocument();
        expect(screen.getByText('2 AM')).toBeInTheDocument();
        expect(screen.getByText('10 PM')).toBeInTheDocument();
      } finally {
        process.env.TZ = originalTz;
      }
    });

    it('preserves duration and overlap for an appointment spanning the fall-back repeated hour (1:10 AM EDT–1:10 AM EST)', async () => {
      const originalTz = process.env.TZ;
      process.env.TZ = 'America/New_York';
      try {
        expect(new Date('2026-11-01T12:00:00').getTimezoneOffset()).toBe(300);
        const startEdt = new Date('2026-11-01T05:10:00.000Z').getTime(); // 1:10 AM EDT
        const endEst = startEdt + 60 * 60_000; // 1:10 AM EST (60 mins later)
        const overlapStartEst = new Date('2026-11-01T06:30:00.000Z').getTime(); // 1:30 AM EST

        mockOpenmrsFetch.mockResolvedValue({
          data: [
            mockAppointment({
              uuid: 'dst-span',
              patient: { identifier: '1', name: 'Span Patient', uuid: 'p1' },
              startDateTime: startEdt,
              endDateTime: endEst,
            }),
            mockAppointment({
              uuid: 'dst-overlap',
              patient: { identifier: '2', name: 'Overlap Patient', uuid: 'p2' },
              startDateTime: overlapStartEst,
              endDateTime: overlapStartEst + 30 * 60_000,
            }),
          ],
        } as FetchResponse);

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-11-01')} onServiceFilterChange={vi.fn()} />);

        const spanCard = await screen.findByTestId('appointment-card-dst-span');
        const overlapCard = await screen.findByTestId('appointment-card-dst-overlap');
        expect(spanCard).toHaveStyle({ top: '10px', height: '60px', width: 'calc(50% - 4px)' });
        expect(overlapCard).toHaveStyle({ width: 'calc(50% - 4px)' });
      } finally {
        process.env.TZ = originalTz;
      }
    });
  });

  it('opens appointment details workspace when an appointment card is clicked', async () => {
    const user = userEvent.setup();
    const firstAppointment = mockAppointment({
      uuid: 'appt-1',
      patient: { identifier: '100GEJ', name: 'John Wilson', uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e' },
      startDateTime: new Date('2026-06-09T09:00:00').getTime(),
    });
    const secondAppointment = mockAppointment({
      uuid: 'appt-2',
      patient: { identifier: '100732HE', name: 'Jane Smith', uuid: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
      startDateTime: new Date('2026-06-09T09:30:00').getTime(),
    });

    mockOpenmrsFetch.mockResolvedValue({
      data: [firstAppointment, secondAppointment],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const janeCard = await screen.findByTestId('appointment-card-appt-2');
    const janeButton = within(janeCard).getByRole('button');
    expect(janeButton).toHaveAttribute('aria-labelledby');
    expect(within(janeCard).getByText(/Jane Smith, 9:30 AM/)).toBeInTheDocument();
    await user.click(janeButton);

    expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(1);
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(appointmentDetailsWorkspace, {
      appointment: secondAppointment,
    });
  });

  it('supports keyboard activation with Enter to open appointment details', async () => {
    const user = userEvent.setup();
    const appointment = mockAppointment({
      uuid: 'appt-keyboard',
      patient: { identifier: '100GEJ', name: 'John Wilson', uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e' },
    });

    mockOpenmrsFetch.mockResolvedValue({
      data: [appointment],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card = await screen.findByTestId('appointment-card-appt-keyboard');
    const cardButton = within(card).getByRole('button');
    cardButton.focus();
    await user.keyboard('{Enter}');

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(appointmentDetailsWorkspace, {
      appointment,
    });
  });

  it('handles appointments with missing optional service or status on day cards', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-missing-fields',
          service: undefined as unknown as Appointment['service'],
          status: undefined as unknown as AppointmentStatus,
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('John Wilson');
    const card = screen.getByTestId('appointment-card-appt-missing-fields');
    expect(within(card).getByRole('button')).toBeInTheDocument();
  });

  it('renders individual cards when 4 appointments overlap within an hour', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [1, 2, 3, 4].map((index) =>
        mockAppointment({
          uuid: `9am-overlap-${index}`,
          patient: { identifier: `ID-${index}`, name: `Patient ${index}`, uuid: `pat-${index}` },
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('Patient 1');
    expect(screen.getByText('Patient 2')).toBeInTheDocument();
    expect(screen.getByText('Patient 3')).toBeInTheDocument();
    expect(screen.getByText('Patient 4')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
  });

  it('replaces individual cards with a summary card when 5 appointments overlap within an hour', async () => {
    const generalMedService = {
      ...mockAppointment().service,
      uuid: 'svc-general-med',
      name: 'General Medicine',
    };
    const hivClinicService = {
      ...mockAppointment().service,
      uuid: 'svc-hiv-clinic',
      name: 'HIV Clinic',
    };
    const tbClinicService = {
      ...mockAppointment().service,
      uuid: 'svc-tb-clinic',
      name: 'TB Clinic',
    };
    const serviceColorMap = new Map([
      ['svc-general-med', '#73A947'],
      ['svc-hiv-clinic', '#1990DC'],
      ['svc-tb-clinic', '#925FA2'],
    ]);

    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'busy-1',
          patient: { identifier: 'ID-1', name: 'Alice One', uuid: 'pat-1' },
          service: generalMedService,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
        mockAppointment({
          uuid: 'busy-2',
          patient: { identifier: 'ID-2', name: 'Bob Two', uuid: 'pat-2' },
          service: generalMedService,
          startDateTime: new Date('2026-06-09T09:05:00').getTime(),
          endDateTime: new Date('2026-06-09T09:35:00').getTime(),
        }),
        mockAppointment({
          uuid: 'busy-3',
          patient: { identifier: 'ID-3', name: 'Carol Three', uuid: 'pat-3' },
          service: hivClinicService,
          startDateTime: new Date('2026-06-09T09:10:00').getTime(),
          endDateTime: new Date('2026-06-09T09:40:00').getTime(),
        }),
        mockAppointment({
          uuid: 'busy-4',
          patient: { identifier: 'ID-4', name: 'Dan Four', uuid: 'pat-4' },
          service: hivClinicService,
          startDateTime: new Date('2026-06-09T09:15:00').getTime(),
          endDateTime: new Date('2026-06-09T09:45:00').getTime(),
        }),
        mockAppointment({
          uuid: 'busy-5',
          patient: { identifier: 'ID-5', name: 'Eve Five', uuid: 'pat-5' },
          service: tbClinicService,
          startDateTime: new Date('2026-06-09T09:20:00').getTime(),
          endDateTime: new Date('2026-06-09T09:50:00').getTime(),
        }),
      ],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} serviceColorMap={serviceColorMap} />);

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    expect(within(summaryCard).getByText('5 appointments')).toBeInTheDocument();
    expect(within(summaryCard).getByText('5 overlap at once — over the legible limit.')).toBeInTheDocument();
    expect(within(summaryCard).queryByRole('link', { name: /open in table/i })).not.toBeInTheDocument();
    expect(within(summaryCard).getByRole('button', { name: /open in table/i })).toBeInTheDocument();

    expect(within(summaryCard).getByTestId('summary-service-chip-svc-general-med')).toHaveTextContent(
      'General Medicine 2',
    );
    expect(within(summaryCard).getByTestId('summary-service-chip-svc-hiv-clinic')).toHaveTextContent('HIV Clinic 2');
    expect(within(summaryCard).getByTestId('summary-service-chip-svc-tb-clinic')).toHaveTextContent('TB Clinic 1');
    expect(within(summaryCard).getByTestId('summary-service-swatch-svc-general-med')).toHaveStyle({
      backgroundColor: '#73A947',
    });

    // Individual patient cards for that hour are replaced
    expect(screen.queryByText('Alice One')).not.toBeInTheDocument();
    expect(screen.queryByText('Eve Five')).not.toBeInTheDocument();
  });

  it('does not treat back-to-back appointments touching at boundaries as overlapping', async () => {
    const waveOne = [1, 2, 3, 4].map((index) =>
      mockAppointment({
        uuid: `wave1-${index}`,
        patient: { identifier: `W1-${index}`, name: `Wave One ${index}`, uuid: `w1-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );
    const waveTwo = [1, 2, 3, 4].map((index) =>
      mockAppointment({
        uuid: `wave2-${index}`,
        patient: { identifier: `W2-${index}`, name: `Wave Two ${index}`, uuid: `w2-${index}` },
        startDateTime: new Date('2026-06-09T09:30:00').getTime(),
        endDateTime: new Date('2026-06-09T10:00:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({
      data: [...waveOne, ...waveTwo],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('Wave One 1');
    expect(screen.getByText('Wave Two 4')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
  });

  it('renders separate stacked summary cards for consecutive busy hours and counts multi-hour appointments only in start hour', async () => {
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general', name: 'General Medicine' };
    const hivClinic = { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' };

    // 8 AM: 1 multi-hour appointment running 08:30 -> 10:30 (must only be counted in 8 AM)
    const multiHourAtEight = mockAppointment({
      uuid: 'multi-8am',
      patient: { identifier: 'M-8', name: 'Multi Hour Eight', uuid: 'pat-m8' },
      service: generalMed,
      startDateTime: new Date('2026-06-09T08:30:00').getTime(),
      endDateTime: new Date('2026-06-09T10:30:00').getTime(),
    });

    // 9 AM: 5 overlapping + 1 non-overlapping later in 9 AM = 6 total, peak 5 overlap
    const nineAmBusy = [
      ...[1, 2, 3, 4, 5].map((index) =>
        mockAppointment({
          uuid: `9am-${index}`,
          patient: { identifier: `9-${index}`, name: `Nine ${index}`, uuid: `pat-9-${index}` },
          service: index <= 3 ? generalMed : hivClinic,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      mockAppointment({
        uuid: '9am-6',
        patient: { identifier: '9-6', name: 'Nine Six', uuid: 'pat-9-6' },
        service: hivClinic,
        startDateTime: new Date('2026-06-09T09:30:00').getTime(),
        endDateTime: new Date('2026-06-09T10:00:00').getTime(),
      }),
    ];

    // 10 AM: 5 overlapping appointments (including a multi-hour 10:00 -> 12:00)
    const tenAmBusy = [
      mockAppointment({
        uuid: '10am-multi',
        patient: { identifier: '10-1', name: 'Ten Multi', uuid: 'pat-10-1' },
        service: hivClinic,
        startDateTime: new Date('2026-06-09T10:00:00').getTime(),
        endDateTime: new Date('2026-06-09T12:00:00').getTime(),
      }),
      ...[2, 3, 4, 5].map((index) =>
        mockAppointment({
          uuid: `10am-${index}`,
          patient: { identifier: `10-${index}`, name: `Ten ${index}`, uuid: `pat-10-${index}` },
          service: generalMed,
          startDateTime: new Date('2026-06-09T10:00:00').getTime(),
          endDateTime: new Date('2026-06-09T10:45:00').getTime(),
        }),
      ),
    ];

    // 11 AM: only 2 appointments (10am-multi must NOT be counted in 11 AM)
    const elevenAmLight = [1, 2].map((index) =>
      mockAppointment({
        uuid: `11am-${index}`,
        patient: { identifier: `11-${index}`, name: `Eleven ${index}`, uuid: `pat-11-${index}` },
        service: generalMed,
        startDateTime: new Date('2026-06-09T11:00:00').getTime(),
        endDateTime: new Date('2026-06-09T11:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({
      data: [multiHourAtEight, ...nineAmBusy, ...tenAmBusy, ...elevenAmLight],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    // 8 AM remains individual card, clamped cleanly before the 9 AM summary row
    const multiEightCard = await screen.findByTestId('appointment-card-multi-8am');
    expect(multiEightCard).toHaveTextContent('Multi Hour Eight');
    expect(multiEightCard).toHaveAttribute('data-compact', 'true');
    expect(multiEightCard).toHaveStyle({ top: '30px', height: '30px' });
    expect(screen.getByTestId('timeline-track-8')).toHaveStyle({ height: '60px' });
    expect(screen.queryByTestId('hour-summary-card-8')).not.toBeInTheDocument();

    // 9 AM and 10 AM render stacked summary cards with accurate total + peak overlap + service counts
    const nineSummary = await screen.findByTestId('hour-summary-card-9');
    const tenSummary = await screen.findByTestId('hour-summary-card-10');

    expect(within(nineSummary).getByText('6 appointments')).toBeInTheDocument();
    expect(within(nineSummary).getByText('5 overlap at once — over the legible limit.')).toBeInTheDocument();
    expect(within(nineSummary).getByTestId('summary-service-chip-svc-general')).toHaveTextContent('General Medicine 3');
    expect(within(nineSummary).getByTestId('summary-service-chip-svc-hiv')).toHaveTextContent('HIV Clinic 3');

    expect(within(tenSummary).getByText('5 appointments')).toBeInTheDocument();
    expect(within(tenSummary).getByTestId('summary-service-chip-svc-general')).toHaveTextContent('General Medicine 4');
    expect(within(tenSummary).getByTestId('summary-service-chip-svc-hiv')).toHaveTextContent('HIV Clinic 1');

    // 11 AM renders individual cards
    expect(screen.getByText('Eleven 1')).toBeInTheDocument();
    expect(screen.getByText('Eleven 2')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-11')).not.toBeInTheDocument();

    // Summary cards appear in hour order (9 AM before 10 AM)
    expect(nineSummary.compareDocumentPosition(tenSummary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('passes active calendar filters to the appointments request and switches from summary card to individual cards when filtered down', async () => {
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general', name: 'General Medicine' };
    const hivClinic = { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' };
    const allAppointments = [
      ...[1, 2, 3].map((index) =>
        mockAppointment({
          uuid: `gen-${index}`,
          patient: { identifier: `G-${index}`, name: `General Patient ${index}`, uuid: `pat-g-${index}` },
          service: generalMed,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      ...[1, 2].map((index) =>
        mockAppointment({
          uuid: `hiv-${index}`,
          patient: { identifier: `H-${index}`, name: `HIV Patient ${index}`, uuid: `pat-h-${index}` },
          service: hivClinic,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
    ];

    mockOpenmrsFetch.mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl.includes('serviceUuids=svc-hiv')) {
        return Promise.resolve({ data: allAppointments.slice(3) } as FetchResponse);
      }
      return Promise.resolve({ data: allAppointments } as FetchResponse);
    });

    const { rerender } = renderWithSwr(
      <DailyCalendarView {...defaultProps} filters={{ providerUuids: [], serviceUuids: [], locationUuids: [] }} />,
    );

    await screen.findByTestId('hour-summary-card-9');

    const activeFilters: AppointmentsCalendarFilters = {
      providerUuids: ['prov-1'],
      serviceUuids: ['svc-hiv'],
      locationUuids: ['loc-1'],
    };
    rerender(<DailyCalendarView {...defaultProps} filters={activeFilters} />);

    await screen.findByText('HIV Patient 1');
    expect(screen.getByText('HIV Patient 2')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();

    const filteredUrl = String(mockOpenmrsFetch.mock.calls.at(-1)?.[0]);
    expect(filteredUrl).toContain('providerUuids=prov-1');
    expect(filteredUrl).toContain('serviceUuids=svc-hiv');
    expect(filteredUrl).toContain('locationUuids=loc-1');
  });

  it('expands the timeline track height to fit a clamped min-height card before a summary row', async () => {
    const clampedShortCard = mockAppointment({
      uuid: 'late-8am',
      patient: { identifier: 'L-8', name: 'Late Eight', uuid: 'pat-l8' },
      startDateTime: new Date('2026-06-09T08:50:00').getTime(),
      endDateTime: new Date('2026-06-09T09:30:00').getTime(),
    });
    const busyNine = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `busy-9-${index}`,
        patient: { identifier: `B-${index}`, name: `Busy ${index}`, uuid: `pat-b-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({
      data: [clampedShortCard, ...busyNine],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card = await screen.findByTestId('appointment-card-late-8am');
    expect(card).toHaveAttribute('data-compact', 'true');
    expect(card).toHaveStyle({ top: '50px', height: '24px' });
    expect(screen.getByTestId('timeline-track-8')).toHaveStyle({ height: '74px' });
    expect(await screen.findByTestId('hour-summary-card-9')).toBeInTheDocument();
  });

  it('renders Open in table as a button without a link href and triggers onOpenInTable with the hour', async () => {
    const user = userEvent.setup();
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `btn-${index}`,
        patient: { identifier: `B-${index}`, name: `Button Patient ${index}`, uuid: `pat-b-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    const onOpenInTable = vi.fn();
    renderWithSwr(
      <DailyHourSummaryCard
        hour={9}
        appointments={busyHourAppointments}
        peakConcurrentCount={5}
        onOpenInTable={onOpenInTable}
        openInTableRef={React.createRef<HTMLButtonElement>()}
      />,
    );

    expect(screen.queryByRole('link', { name: /open in table/i })).not.toBeInTheDocument();
    const openButton = screen.getByRole('button', { name: /open in table/i });
    expect(openButton).not.toHaveAttribute('href');

    await user.click(openButton);
    expect(onOpenInTable).toHaveBeenCalledTimes(1);
    expect(onOpenInTable).toHaveBeenCalledWith(9);
  });

  it('opens busy-hour table view with exact hour appointments, sorts by time, and returns to day view', async () => {
    const user = userEvent.setup();
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general', name: 'General Medicine' };
    const hivClinic = { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' };
    const serviceColorMap = new Map([
      ['svc-general', '#73A947'],
      ['svc-hiv', '#1990DC'],
    ]);

    const eightAmMultiHour = mockAppointment({
      uuid: '8am-multi',
      patient: { identifier: '8-1', name: 'Eight Multi', uuid: 'pat-8-1' },
      service: generalMed,
      startDateTime: new Date('2026-06-09T08:30:00').getTime(),
      endDateTime: new Date('2026-06-09T10:30:00').getTime(),
    });

    const nineAmAppointments = [
      mockAppointment({
        uuid: '9am-late',
        patient: { identifier: '9-6', name: 'Nine Late', uuid: 'pat-9-6' },
        providers: [{ uuid: 'prov-6', name: 'Dr. Late', response: 'ACCEPTED' }],
        service: hivClinic,
        status: AppointmentStatus.COMPLETED,
        startDateTime: new Date('2026-06-09T09:40:00').getTime(),
        endDateTime: new Date('2026-06-09T10:00:00').getTime(),
      }),
      ...[1, 2, 3, 4, 5].map((index) =>
        mockAppointment({
          uuid: `9am-${index}`,
          patient: { identifier: `9-${index}`, name: `Nine ${index}`, uuid: `pat-9-${index}` },
          providers:
            index === 1
              ? [
                  { uuid: 'prov-c', name: 'Dr. Cancelled', response: 'CANCELLED' },
                  { uuid: 'prov-1', name: 'Dr. Active', response: 'ACCEPTED' },
                ]
              : [{ uuid: 'prov-c-only', name: 'Dr. Cancelled Only', response: 'CANCELLED' }],
          service: index <= 3 ? generalMed : hivClinic,
          status: index === 1 ? AppointmentStatus.CHECKEDIN : AppointmentStatus.SCHEDULED,
          startDateTime: new Date(`2026-06-09T09:0${index}:00`).getTime(),
          endDateTime: new Date(`2026-06-09T09:3${index}:00`).getTime(),
        }),
      ),
    ];

    const tenAmOther = mockAppointment({
      uuid: '10am-other',
      patient: { identifier: '10-1', name: 'Ten Other', uuid: 'pat-10-1' },
      service: hivClinic,
      startDateTime: new Date('2026-06-09T10:00:00').getTime(),
      endDateTime: new Date('2026-06-09T10:30:00').getTime(),
    });

    mockOpenmrsFetch.mockResolvedValue({
      data: [eightAmMultiHour, ...nineAmAppointments, tenAmOther],
    } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} serviceColorMap={serviceColorMap} />);

    const nineSummary = await screen.findByTestId('hour-summary-card-9');
    await user.click(within(nineSummary).getByRole('button', { name: /open in table/i }));

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 9 · 9 AM – 10 AM · 6 appointments' })).toBeInTheDocument();

    // Lists only the 6 appointments from 9 AM
    const getOrderedPatients = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0].textContent);

    expect(getOrderedPatients()).toEqual(['Nine 1', 'Nine 2', 'Nine 3', 'Nine 4', 'Nine 5', 'Nine Late']);
    expect(screen.queryByText('Eight Multi')).not.toBeInTheDocument();
    expect(screen.queryByText('Ten Other')).not.toBeInTheDocument();

    // Cancelled provider filtered out, active provider shown, status tag rendered, service swatch colored
    const firstDataRow = screen.getAllByRole('row')[1];
    expect(firstDataRow).toHaveTextContent('Dr. Active');
    expect(firstDataRow).not.toHaveTextContent('Dr. Cancelled');
    const firstRowStatusTag = within(firstDataRow).getByTestId('busy-hour-status-tag-9am-1');
    expect(firstRowStatusTag).toHaveTextContent('Checked in');
    expect(firstRowStatusTag).toHaveClass('cds--tag--teal');
    expect(within(firstDataRow).getByTestId('busy-hour-service-swatch-9am-1')).toHaveStyle({
      backgroundColor: '#73A947',
    });

    // Time sorting: toggle DESC then back to ASC
    const timeSortButton = within(screen.getByRole('columnheader', { name: /time/i })).getByRole('button');
    await user.click(timeSortButton);
    expect(getOrderedPatients()).toEqual(['Nine Late', 'Nine 5', 'Nine 4', 'Nine 3', 'Nine 2', 'Nine 1']);

    await user.click(timeSortButton);
    expect(getOrderedPatients()).toEqual(['Nine 1', 'Nine 2', 'Nine 3', 'Nine 4', 'Nine 5', 'Nine Late']);

    // Clicking a row opens the appointment details workspace for that appointment
    await user.click(screen.getAllByRole('row')[1]);
    expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(1);
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(appointmentDetailsWorkspace, {
      appointment: nineAmAppointments[1],
    });

    // Back to day restores the timeline on the same day
    await user.click(screen.getByRole('button', { name: /back to day/i }));
    expect(await screen.findByTestId('hour-summary-card-9')).toBeInTheDocument();
    expect(screen.getAllByText('Eight Multi')).toHaveLength(2);
    expect(screen.getByText('Ten Other')).toBeInTheDocument();
  });

  it('scrolls the Open in table button back to its previous viewport position on window scroll when returning via Back to day', async () => {
    const user = userEvent.setup();
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `scroll-${index}`,
        patient: { identifier: `S-${index}`, name: `Scroll Patient ${index}`, uuid: `pat-s-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({ data: busyHourAppointments } as FetchResponse);

    let currentScrollY = 420;
    const originalScrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => currentScrollY,
    });
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation((_x: number | ScrollToOptions, y?: number) => {
      if (typeof y === 'number') {
        currentScrollY = y;
      }
    });
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.tagName === 'BUTTON' && /open in table/i.test(this.textContent ?? '')) {
        const top = 640 - currentScrollY;
        return {
          top,
          bottom: top + 32,
          left: 0,
          right: 120,
          width: 120,
          height: 32,
          x: 0,
          y: top,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });

    try {
      renderWithSwr(<DailyCalendarView {...defaultProps} />);

      const summaryCard = await screen.findByTestId('hour-summary-card-9');
      const openButton = within(summaryCard).getByRole('button', { name: /open in table/i });
      // Button starts at viewport top = 640 - 420 = 220px
      expect(openButton.getBoundingClientRect().top).toBe(220);

      await user.click(openButton);
      expect(await screen.findByTestId('busy-hour-table-view-9')).toBeInTheDocument();

      // Simulate scroll resetting while viewing the table
      currentScrollY = 0;

      await user.click(screen.getByRole('button', { name: /back to day/i }));

      const restoredSummaryCard = await screen.findByTestId('hour-summary-card-9');
      const restoredButton = within(restoredSummaryCard).getByRole('button', { name: /open in table/i });
      expect(scrollToSpy).toHaveBeenCalledWith(0, 420);
      expect(restoredButton.getBoundingClientRect().top).toBe(220);
    } finally {
      rectSpy.mockRestore();
      scrollToSpy.mockRestore();
      if (originalScrollYDescriptor) {
        Object.defineProperty(window, 'scrollY', originalScrollYDescriptor);
      } else {
        delete (window as unknown as { scrollY?: number }).scrollY;
      }
    }
  });

  it('restores the Open in table button to the same visual spot in a scrollable container even if earlier hours shift', async () => {
    const user = userEvent.setup();
    const initialEightAm = [
      mockAppointment({
        uuid: '8am-1',
        patient: { identifier: '8-1', name: 'Eight One', uuid: 'pat-8-1' },
        startDateTime: new Date('2026-06-09T08:00:00').getTime(),
        endDateTime: new Date('2026-06-09T08:30:00').getTime(),
      }),
    ];
    const extraEightAm = [2, 3, 4].map((index) =>
      mockAppointment({
        uuid: `8am-${index}`,
        patient: { identifier: `8-${index}`, name: `Eight ${index}`, uuid: `pat-8-${index}` },
        startDateTime: new Date('2026-06-09T08:10:00').getTime(),
        endDateTime: new Date('2026-06-09T08:40:00').getTime(),
      }),
    );
    const nineAmBusy = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `9am-scroll-${index}`,
        patient: { identifier: `9S-${index}`, name: `Nine Scroll ${index}`, uuid: `pat-9s-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    let triggerMutate: (() => Promise<unknown>) | undefined;
    const MutateProbe: React.FC = () => {
      const { mutate } = useSWRConfig();
      triggerMutate = () => mutate(() => true);
      return null;
    };

    mockOpenmrsFetch.mockResolvedValue({ data: [...initialEightAm, ...nineAmBusy] } as FetchResponse);

    const { container } = renderWithSwr(
      <div data-testid="scroll-wrapper" style={{ height: '300px', overflowY: 'auto' }}>
        <MutateProbe />
        <DailyCalendarView {...defaultProps} />
      </div>,
    );

    const scrollWrapper = within(container).getByTestId('scroll-wrapper');
    Object.defineProperty(scrollWrapper, 'clientHeight', { configurable: true, value: 300 });
    Object.defineProperty(scrollWrapper, 'scrollHeight', { configurable: true, value: 1000 });
    scrollWrapper.scrollTop = 185;

    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.tagName === 'BUTTON' && /open in table/i.test(this.textContent ?? '')) {
        // Each 8 AM card shifts the 9 AM summary card down by 40px
        const eightAmCardCount = scrollWrapper.textContent?.includes('Eight 2') ? 4 : 1;
        const docTop = 400 + (eightAmCardCount - 1) * 40;
        const top = docTop - scrollWrapper.scrollTop;
        return {
          top,
          bottom: top + 32,
          left: 0,
          right: 120,
          width: 120,
          height: 32,
          x: 0,
          y: top,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });

    try {
      const summaryCard = await screen.findByTestId('hour-summary-card-9');
      const openButton = within(summaryCard).getByRole('button', { name: /open in table/i });
      // Button starts at viewport top = 400 - 185 = 215px
      expect(openButton.getBoundingClientRect().top).toBe(215);

      await user.click(openButton);
      expect(await screen.findByTestId('busy-hour-table-view-9')).toBeInTheDocument();

      // While table is open, scroll resets and 3 new appointments are added to 8 AM (+120px shift)
      scrollWrapper.scrollTop = 0;
      mockOpenmrsFetch.mockResolvedValue({
        data: [...initialEightAm, ...extraEightAm, ...nineAmBusy],
      } as FetchResponse);
      await act(async () => {
        await triggerMutate?.();
      });

      await user.click(screen.getByRole('button', { name: /back to day/i }));

      const restoredSummaryCard = await screen.findByTestId('hour-summary-card-9');
      const restoredButton = within(restoredSummaryCard).getByRole('button', { name: /open in table/i });
      // scrollTop adjusts to 305 (not stale 185) so the button lands back at 215px on screen
      expect(scrollWrapper.scrollTop).toBe(305);
      expect(restoredButton.getBoundingClientRect().top).toBe(215);
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('exits busy-hour table view when calendarSelectedDate changes', async () => {
    const user = userEvent.setup();
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `date-${index}`,
        patient: { identifier: `D-${index}`, name: `Date Patient ${index}`, uuid: `pat-d-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({ data: busyHourAppointments } as FetchResponse);

    const { rerender } = renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    await user.click(within(summaryCard).getByRole('button', { name: /open in table/i }));
    expect(screen.getByTestId('busy-hour-table-view-9')).toBeInTheDocument();

    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} onServiceFilterChange={vi.fn()} />);

    await waitFor(() => {
      expect(screen.queryByTestId('busy-hour-table-view-9')).not.toBeInTheDocument();
      expect(screen.getByText('12 AM – 12 AM · No appointments')).toBeInTheDocument();
    });
  });

  it('refreshes the open busy-hour table immediately when appointment data updates via SWR', async () => {
    const user = userEvent.setup();
    const initialAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `live-${index}`,
        patient: { identifier: `L-${index}`, name: `Live Patient ${index}`, uuid: `pat-l-${index}` },
        startDateTime: new Date(`2026-06-09T09:0${index}:00`).getTime(),
        endDateTime: new Date(`2026-06-09T09:3${index}:00`).getTime(),
      }),
    );
    const newlySavedAppointment = mockAppointment({
      uuid: 'live-6',
      patient: { identifier: 'L-6', name: 'Newly Saved Patient', uuid: 'pat-l-6' },
      startDateTime: new Date('2026-06-09T09:25:00').getTime(),
      endDateTime: new Date('2026-06-09T09:55:00').getTime(),
    });

    let triggerMutate: (() => Promise<unknown>) | undefined;
    const MutateProbe: React.FC = () => {
      const { mutate } = useSWRConfig();
      triggerMutate = () => mutate(() => true);
      return null;
    };

    mockOpenmrsFetch.mockResolvedValue({ data: initialAppointments } as FetchResponse);

    renderWithSwr(
      <>
        <MutateProbe />
        <DailyCalendarView {...defaultProps} />
      </>,
    );

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    await user.click(within(summaryCard).getByRole('button', { name: /open in table/i }));

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 9 · 9 AM – 10 AM · 5 appointments' })).toBeInTheDocument();
    expect(screen.queryByText('Newly Saved Patient')).not.toBeInTheDocument();

    mockOpenmrsFetch.mockResolvedValue({ data: [...initialAppointments, newlySavedAppointment] } as FetchResponse);
    await act(async () => {
      await triggerMutate?.();
    });

    expect(
      await screen.findByRole('heading', { name: 'Tuesday, Jun 9 · 9 AM – 10 AM · 6 appointments' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Newly Saved Patient')).toBeInTheDocument();
  });

  it('moves focus to Back to day on entry and restores focus to the originating Open in table button on return', async () => {
    const user = userEvent.setup();
    const nineAmAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `focus-9-${index}`,
        patient: { identifier: `F9-${index}`, name: `Focus Nine ${index}`, uuid: `pat-f9-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );
    const tenAmAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `focus-10-${index}`,
        patient: { identifier: `F10-${index}`, name: `Focus Ten ${index}`, uuid: `pat-f10-${index}` },
        startDateTime: new Date('2026-06-09T10:00:00').getTime(),
        endDateTime: new Date('2026-06-09T10:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({ data: [...nineAmAppointments, ...tenAmAppointments] } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const tenSummary = await screen.findByTestId('hour-summary-card-10');
    const tenOpenButton = within(tenSummary).getByRole('button', { name: /open in table/i });

    await user.click(tenOpenButton);

    const backToDayButton = await screen.findByRole('button', { name: /back to day/i });
    expect(backToDayButton).toHaveFocus();

    await user.click(backToDayButton);

    const restoredTenSummary = await screen.findByTestId('hour-summary-card-10');
    expect(within(restoredTenSummary).getByRole('button', { name: /open in table/i })).toHaveFocus();
  });

  it('gracefully focuses the day view container if the originating summary card is gone upon Back to day', async () => {
    const user = userEvent.setup();
    const initialAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `gone-${index}`,
        patient: { identifier: `G-${index}`, name: `Gone Patient ${index}`, uuid: `pat-g-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    let triggerMutate: (() => Promise<unknown>) | undefined;
    const MutateProbe: React.FC = () => {
      const { mutate } = useSWRConfig();
      triggerMutate = () => mutate(() => true);
      return null;
    };

    mockOpenmrsFetch.mockResolvedValue({ data: initialAppointments } as FetchResponse);

    renderWithSwr(
      <>
        <MutateProbe />
        <DailyCalendarView {...defaultProps} />
      </>,
    );

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    await user.click(within(summaryCard).getByRole('button', { name: /open in table/i }));

    const backToDayButton = await screen.findByRole('button', { name: /back to day/i });
    expect(backToDayButton).toHaveFocus();

    // Reduce appointments below summary threshold while table is open
    mockOpenmrsFetch.mockResolvedValue({ data: initialAppointments.slice(0, 2) } as FetchResponse);
    await act(async () => {
      await triggerMutate?.();
    });

    await user.click(backToDayButton);

    expect(await screen.findByText('Gone Patient 1')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
    expect(screen.getByTestId('daily-calendar-root')).toHaveFocus();
  });

  it('renders busy-hour summary service chips as accessible toggle buttons with whole-day tooltips and disables chips without a UUID', async () => {
    const user = userEvent.setup();
    const onServiceFilterChange = vi.fn();
    const labService = { ...mockAppointment().service, uuid: 'svc-lab', name: 'Laboratory' };
    const tbService = { ...mockAppointment().service, uuid: 'svc-tb', name: 'TB Clinic' };
    const missingUuidService = { ...mockAppointment().service, uuid: '', name: 'Walk-in' };
    const busyAppointments = [
      ...[1, 2, 3, 4].map((index) =>
        mockAppointment({
          uuid: `lab-${index}`,
          patient: { identifier: `L-${index}`, name: `Lab Patient ${index}`, uuid: `pat-l-${index}` },
          service: labService,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      mockAppointment({
        uuid: 'tb-1',
        patient: { identifier: 'T-1', name: 'TB Patient 1', uuid: 'pat-t-1' },
        service: tbService,
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
      mockAppointment({
        uuid: 'walk-1',
        patient: { identifier: 'W-1', name: 'Walk-in Patient 1', uuid: 'pat-w-1' },
        service: missingUuidService,
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    ];

    mockOpenmrsFetch.mockResolvedValue({ data: busyAppointments } as FetchResponse);

    renderWithSwr(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: [], locationUuids: [] }}
        onServiceFilterChange={onServiceFilterChange}
      />,
    );

    const labChip = await screen.findByTestId('summary-service-chip-svc-lab');
    expect(labChip.tagName).toBe('BUTTON');
    expect(labChip).toHaveAttribute('aria-pressed', 'false');
    expect(labChip).not.toHaveAttribute('aria-label');
    expect(labChip).not.toHaveAttribute('aria-describedby');
    expect(labChip).toHaveAccessibleName('Show all Laboratory appointments on this day (4 appointments in this hour)');
    expect(
      screen.getByRole('button', {
        name: 'Show all Laboratory appointments on this day (4 appointments in this hour)',
      }),
    ).toBe(labChip);

    const getTooltipByText = (text: string) =>
      screen.getAllByRole('tooltip', { hidden: true }).find((el) => el.textContent === text);

    const labTooltip = getTooltipByText('Show all Laboratory appointments on this day (4 appointments in this hour)');
    expect(labTooltip).toHaveAttribute('aria-hidden', 'true');
    await user.hover(labChip);
    await waitFor(() => expect(labTooltip).toHaveAttribute('aria-hidden', 'false'));
    expect(labTooltip).toHaveTextContent('Show all Laboratory appointments on this day (4 appointments in this hour)');
    await user.unhover(labChip);
    await waitFor(() => expect(labTooltip).toHaveAttribute('aria-hidden', 'true'));

    const tbChip = screen.getByTestId('summary-service-chip-svc-tb');
    expect(tbChip).toHaveAttribute('aria-pressed', 'false');
    expect(tbChip).not.toHaveAttribute('aria-describedby');
    expect(tbChip).toHaveAccessibleName('Show all TB Clinic appointments on this day (1 appointment in this hour)');
    const tbTooltip = getTooltipByText('Show all TB Clinic appointments on this day (1 appointment in this hour)');
    await user.tab();
    await user.tab();
    await user.tab();
    expect(tbChip).toHaveFocus();
    await waitFor(() => expect(tbTooltip).toHaveAttribute('aria-hidden', 'false'));
    expect(tbTooltip).toHaveTextContent('Show all TB Clinic appointments on this day (1 appointment in this hour)');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(tbTooltip).toHaveAttribute('aria-hidden', 'true'));

    const missingUuidChip = screen.getByTestId('summary-service-chip-Walk-in');
    expect(missingUuidChip.tagName).toBe('BUTTON');
    expect(missingUuidChip).toBeDisabled();
    expect(missingUuidChip).not.toHaveAttribute('aria-pressed');
    expect(missingUuidChip).not.toHaveAttribute('aria-labelledby');
    expect(missingUuidChip).toHaveAccessibleName('Walk-in 1');

    await user.click(labChip);
    expect(onServiceFilterChange).toHaveBeenCalledWith(['svc-lab']);
  });

  it('filters the whole day when clicking a service chip even when appointments exist in another hour', async () => {
    const user = userEvent.setup();
    const onServiceFilterChange = vi.fn();
    const labService = { ...mockAppointment().service, uuid: 'svc-lab', name: 'Laboratory' };
    const hivService = { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' };
    const labAppointments = [
      ...[1, 2, 3].map((index) =>
        mockAppointment({
          uuid: `lab-9am-${index}`,
          patient: { identifier: `L9-${index}`, name: `Lab Morning ${index}`, uuid: `pat-l9-${index}` },
          service: labService,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      mockAppointment({
        uuid: 'lab-2pm',
        patient: { identifier: 'L14-1', name: 'Lab Afternoon', uuid: 'pat-l14-1' },
        service: labService,
        startDateTime: new Date('2026-06-09T14:00:00').getTime(),
        endDateTime: new Date('2026-06-09T14:30:00').getTime(),
      }),
    ];
    const hivAppointments = [1, 2].map((index) =>
      mockAppointment({
        uuid: `hiv-9am-${index}`,
        patient: { identifier: `H9-${index}`, name: `HIV Morning ${index}`, uuid: `pat-h9-${index}` },
        service: hivService,
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );
    const allAppointments = [...labAppointments, ...hivAppointments];

    mockOpenmrsFetch.mockImplementation((url) => {
      const requestUrl = String(url);
      if (requestUrl.includes('serviceUuids=svc-lab')) {
        return Promise.resolve({ data: labAppointments } as FetchResponse);
      }
      return Promise.resolve({ data: allAppointments } as FetchResponse);
    });

    const { rerender } = renderWithSwr(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: [], locationUuids: [] }}
        onServiceFilterChange={onServiceFilterChange}
      />,
    );

    const labChip = await screen.findByTestId('summary-service-chip-svc-lab');
    expect(labChip).toHaveTextContent('Laboratory 3');
    expect(labChip).toHaveAccessibleName('Show all Laboratory appointments on this day (3 appointments in this hour)');

    await user.click(labChip);
    expect(onServiceFilterChange).toHaveBeenCalledWith(['svc-lab']);

    rerender(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: ['svc-lab'], locationUuids: [] }}
        onServiceFilterChange={onServiceFilterChange}
      />,
    );

    expect(await screen.findByText('Lab Morning 1')).toBeInTheDocument();
    expect(screen.getByText('Lab Morning 2')).toBeInTheDocument();
    expect(screen.getByText('Lab Morning 3')).toBeInTheDocument();
    expect(screen.getByText('Lab Afternoon')).toBeInTheDocument();
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
  });

  it('toggles an active service chip off while keeping any other selected services and updates tooltip copy when selected', async () => {
    const user = userEvent.setup();
    const onServiceFilterChange = vi.fn();
    const labService = { ...mockAppointment().service, uuid: 'svc-lab', name: 'Laboratory' };
    const hivService = { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' };
    const busyAppointments = [
      ...[1, 2, 3].map((index) =>
        mockAppointment({
          uuid: `lab-t-${index}`,
          service: labService,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      ...[1, 2].map((index) =>
        mockAppointment({
          uuid: `hiv-t-${index}`,
          service: hivService,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
    ];

    mockOpenmrsFetch.mockResolvedValue({ data: busyAppointments } as FetchResponse);

    const { rerender } = renderWithSwr(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: ['svc-lab', 'svc-hiv'], locationUuids: [] }}
        onServiceFilterChange={onServiceFilterChange}
      />,
    );

    const labChip = await screen.findByTestId('summary-service-chip-svc-lab');
    const hivChip = screen.getByTestId('summary-service-chip-svc-hiv');
    expect(labChip).toHaveAttribute('aria-pressed', 'true');
    expect(hivChip).toHaveAttribute('aria-pressed', 'true');
    expect(labChip).toHaveAccessibleName('Stop filtering by Laboratory');
    expect(hivChip).toHaveAccessibleName('Stop filtering by HIV Clinic');

    const labTooltip = screen
      .getAllByRole('tooltip', { hidden: true })
      .find((el) => el.textContent === 'Stop filtering by Laboratory');
    await user.hover(labChip);
    await waitFor(() => expect(labTooltip).toHaveAttribute('aria-hidden', 'false'));
    expect(labTooltip).toHaveTextContent('Stop filtering by Laboratory');

    await user.click(labChip);
    expect(onServiceFilterChange).toHaveBeenLastCalledWith(['svc-hiv']);

    rerender(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: ['svc-hiv'], locationUuids: [] }}
        onServiceFilterChange={onServiceFilterChange}
      />,
    );

    const updatedLabChip = await screen.findByTestId('summary-service-chip-svc-lab');
    expect(updatedLabChip).toHaveAccessibleName(
      'Show all Laboratory appointments on this day (3 appointments in this hour)',
    );
    await user.click(screen.getByTestId('summary-service-chip-svc-hiv'));
    expect(onServiceFilterChange).toHaveBeenLastCalledWith([]);
  });

  it('shows a filtered empty message when a service filter returns no appointments', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);

    renderWithSwr(
      <DailyCalendarView
        {...defaultProps}
        filters={{ providerUuids: [], serviceUuids: ['svc-lab'], locationUuids: [] }}
      />,
    );

    expect(await screen.findByText('No appointments scheduled for the selected service')).toBeInTheDocument();
  });
});
