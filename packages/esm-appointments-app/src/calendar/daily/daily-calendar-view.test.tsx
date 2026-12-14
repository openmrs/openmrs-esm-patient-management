import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type FetchResponse, launchWorkspace2, navigate, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { appointmentDetailsWorkspace, spaHomePage } from '../../constants';
import { appointmentsStore } from '../../store';
import { type Appointment, AppointmentStatus, AppointmentKind } from '../../types';
import DailyCalendarView, { layoutAppointments } from './daily-calendar-view.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockNavigate = vi.mocked(navigate);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);

const defaultProps = {
  calendarSelectedDate: dayjs('2026-06-09'),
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
    mockNavigate.mockClear();
    mockLaunchWorkspace2.mockClear();
    appointmentsStore.setState({ calendarServiceUuids: [] });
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
    expect(
      within(summaryCard).getByText(
        '8 overlap at once — over the legible limit. Narrow it down or open the full list.',
      ),
    ).toBeInTheDocument();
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

    const { rerender } = renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-09')} />);
    await screen.findByText('Day One Patient');
    await user.click(screen.getAllByRole('button', { name: 'Expand' })[0]);
    expect(screen.getByText('12 AM')).toBeInTheDocument();

    rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} />);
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

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-03-08')} />);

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

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-11-01')} />);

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

        renderWithSwr(<DailyCalendarView calendarSelectedDate={dayjs('2026-11-01')} />);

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
    expect(
      within(summaryCard).getByText(
        '5 overlap at once — over the legible limit. Narrow it down or open the full list.',
      ),
    ).toBeInTheDocument();
    expect(within(summaryCard).getByRole('link', { name: /open in table/i })).toBeInTheDocument();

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

    // 8 AM remains individual card
    await screen.findByText('Multi Hour Eight');
    expect(screen.queryByTestId('hour-summary-card-8')).not.toBeInTheDocument();

    // 9 AM and 10 AM render stacked summary cards with accurate total + peak overlap + service counts
    const nineSummary = await screen.findByTestId('hour-summary-card-9');
    const tenSummary = await screen.findByTestId('hour-summary-card-10');

    expect(within(nineSummary).getByText('6 appointments')).toBeInTheDocument();
    expect(
      within(nineSummary).getByText(
        '5 overlap at once — over the legible limit. Narrow it down or open the full list.',
      ),
    ).toBeInTheDocument();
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

  it('handles Open in table link click via callback or default navigation without errors', async () => {
    const user = userEvent.setup();
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `nav-${index}`,
        patient: { identifier: `N-${index}`, name: `Nav Patient ${index}`, uuid: `pat-n-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({ data: busyHourAppointments } as FetchResponse);

    const { rerender } = renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const link = await screen.findByRole('link', { name: /open in table/i });
    expect(link).toHaveAttribute('href', `${spaHomePage}/appointments/2026-06-09`);

    await user.click(link);
    expect(mockNavigate).toHaveBeenCalledWith({ to: `${spaHomePage}/appointments/2026-06-09` });

    const onOpenInTable = vi.fn();
    rerender(<DailyCalendarView {...defaultProps} onOpenInTable={onOpenInTable} />);

    await user.click(screen.getByRole('link', { name: /open in table/i }));
    expect(onOpenInTable).toHaveBeenCalledTimes(1);
    expect(onOpenInTable).toHaveBeenCalledWith(9, busyHourAppointments);
  });

  it('does not intercept modified or non-primary clicks on Open in table link', async () => {
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `mod-${index}`,
        patient: { identifier: `M-${index}`, name: `Mod Patient ${index}`, uuid: `pat-m-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    mockOpenmrsFetch.mockResolvedValue({ data: busyHourAppointments } as FetchResponse);

    const onOpenInTable = vi.fn();
    renderWithSwr(<DailyCalendarView {...defaultProps} onOpenInTable={onOpenInTable} />);

    const link = await screen.findByRole('link', { name: /open in table/i });

    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(fireEvent.click(link, { shiftKey: true })).toBe(true);
    expect(fireEvent.click(link, { altKey: true })).toBe(true);
    expect(fireEvent.click(link, { button: 1 })).toBe(true);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(onOpenInTable).not.toHaveBeenCalled();

    // Unmodified primary left-click still calls preventDefault and handles navigation
    expect(fireEvent.click(link, { button: 0 })).toBe(false);
    expect(onOpenInTable).toHaveBeenCalledTimes(1);
    expect(onOpenInTable).toHaveBeenCalledWith(9, busyHourAppointments);
  });

  it('filters busy hour via clickable service chip and switches back to individual cards when <= 4 remain', async () => {
    const user = userEvent.setup();
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general-med', name: 'General Medicine' };
    const laboratory = { ...mockAppointment().service, uuid: 'svc-lab', name: 'Laboratory' };

    const appointments = [
      ...[1, 2, 3].map((index) =>
        mockAppointment({
          uuid: `gen-${index}`,
          patient: { identifier: `G-${index}`, name: `General Patient ${index}`, uuid: `pat-g-${index}` },
          service: generalMed,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      ...[1, 2, 3].map((index) =>
        mockAppointment({
          uuid: `lab-${index}`,
          patient: { identifier: `L-${index}`, name: `Lab Patient ${index}`, uuid: `pat-l-${index}` },
          service: laboratory,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
    ];

    mockOpenmrsFetch.mockResolvedValue({ data: appointments } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    const labChip = within(summaryCard).getByRole('button', { name: /Filter by Laboratory \(3 appointments\)/i });
    expect(labChip).toHaveAttribute('aria-pressed', 'false');

    await user.click(labChip);

    expect(appointmentsStore.getState().calendarServiceUuids).toEqual(['svc-lab']);
    expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
    expect(screen.getByText('Lab Patient 1')).toBeInTheDocument();
    expect(screen.getByText('Lab Patient 2')).toBeInTheDocument();
    expect(screen.getByText('Lab Patient 3')).toBeInTheDocument();
    expect(screen.queryByText('General Patient 1')).not.toBeInTheDocument();
  });

  it('keeps summary card visible when > 4 overlapping appointments remain and clears filter on second chip click', async () => {
    const user = userEvent.setup();
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general-med', name: 'General Medicine' };
    const laboratory = { ...mockAppointment().service, uuid: 'svc-lab', name: 'Laboratory' };

    const appointments = [
      ...[1, 2, 3, 4, 5].map((index) =>
        mockAppointment({
          uuid: `lab-busy-${index}`,
          patient: { identifier: `LB-${index}`, name: `Lab Busy ${index}`, uuid: `pat-lb-${index}` },
          service: laboratory,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      ...[1, 2].map((index) =>
        mockAppointment({
          uuid: `gen-extra-${index}`,
          patient: { identifier: `GE-${index}`, name: `General Extra ${index}`, uuid: `pat-ge-${index}` },
          service: generalMed,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
    ];

    mockOpenmrsFetch.mockResolvedValue({ data: appointments } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    let summaryCard = await screen.findByTestId('hour-summary-card-9');
    expect(within(summaryCard).getByText('7 appointments')).toBeInTheDocument();

    await user.click(within(summaryCard).getByRole('button', { name: /Filter by Laboratory \(5 appointments\)/i }));

    summaryCard = screen.getByTestId('hour-summary-card-9');
    expect(within(summaryCard).getByText('5 appointments')).toBeInTheDocument();
    const activeLabChip = within(summaryCard).getByRole('button', {
      name: /Filter by Laboratory \(5 appointments\)/i,
    });
    expect(activeLabChip).toHaveAttribute('aria-pressed', 'true');
    expect(within(summaryCard).queryByTestId('summary-service-chip-svc-general-med')).not.toBeInTheDocument();

    // Clicking the active chip toggles/clears the filter back to all services
    await user.click(activeLabChip);

    expect(appointmentsStore.getState().calendarServiceUuids).toEqual([]);
    summaryCard = screen.getByTestId('hour-summary-card-9');
    expect(within(summaryCard).getByText('7 appointments')).toBeInTheDocument();
    expect(within(summaryCard).getByTestId('summary-service-chip-svc-general-med')).toBeInTheDocument();
  });

  it('disables service chips lacking a valid service UUID without mutating filter state', async () => {
    const user = userEvent.setup();
    const generalMed = { ...mockAppointment().service, uuid: 'svc-general-med', name: 'General Medicine' };
    const missingUuidService = { ...mockAppointment().service, uuid: '', name: '' };

    const appointments = [
      ...[1, 2, 3, 4].map((index) =>
        mockAppointment({
          uuid: `gen-valid-${index}`,
          patient: { identifier: `GV-${index}`, name: `Valid ${index}`, uuid: `pat-gv-${index}` },
          service: generalMed,
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ),
      mockAppointment({
        uuid: 'unknown-svc-1',
        patient: { identifier: 'UK-1', name: 'Unknown Patient', uuid: 'pat-uk-1' },
        service: missingUuidService,
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    ];

    mockOpenmrsFetch.mockResolvedValue({ data: appointments } as FetchResponse);

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const summaryCard = await screen.findByTestId('hour-summary-card-9');
    const unknownChip = within(summaryCard).getByTestId('summary-service-chip-Unknown service');
    expect(unknownChip).toBeDisabled();
    expect(unknownChip).not.toHaveAttribute('aria-pressed', 'true');

    await user.click(unknownChip);
    expect(appointmentsStore.getState().calendarServiceUuids).toEqual([]);
  });

  it('shows filtered empty-state copy when a selected service has no appointments on the day', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'only-gen',
          service: { ...mockAppointment().service, uuid: 'svc-general-med', name: 'General Medicine' },
        }),
      ],
    } as FetchResponse);
    appointmentsStore.setState({ calendarServiceUuids: ['svc-lab'] });

    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('No appointments scheduled for the selected service');
  });
});
