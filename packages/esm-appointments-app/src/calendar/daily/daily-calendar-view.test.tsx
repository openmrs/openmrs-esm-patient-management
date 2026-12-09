import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { type Appointment, AppointmentStatus, AppointmentKind } from '../../types';
import DailyCalendarView from './daily-calendar-view.component';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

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
  });

  it('shows loading spinner while fetching', () => {
    mockOpenmrsFetch.mockReturnValue(new Promise(() => {}));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);
    expect(screen.getByText(/Loading appointments/i)).toBeInTheDocument();
  });

  it('shows an error notification when fetching fails', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Network failure'));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    expect(await screen.findByText('Error loading appointments')).toBeInTheDocument();
    expect(screen.getByText('Network failure')).toBeInTheDocument();
  });

  it('shows a single expandable empty interval when there are no appointments', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    expect(await screen.findByText('12 AM – 12 AM')).toBeInTheDocument();
    expect(screen.getByText('No appointments')).toBeInTheDocument();
    expect(screen.queryByTestId('expanded-empty-hour-0')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /expand/i }));
    expect(screen.getByTestId('expanded-empty-hour-0')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-empty-hour-23')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /collapse/i }));
    expect(screen.queryByTestId('expanded-empty-hour-0')).not.toBeInTheDocument();
  });

  it('folds empty hours before, between, and after appointments and expands on demand', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-9am',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
        mockAppointment({
          uuid: 'appt-2pm',
          startDateTime: new Date('2026-06-09T14:00:00').getTime(),
          endDateTime: new Date('2026-06-09T14:30:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('9 AM');
    expect(screen.getByText('2 PM')).toBeInTheDocument();
    expect(screen.getByText('12 AM – 9 AM')).toBeInTheDocument();
    expect(screen.getByText('10 AM – 2 PM')).toBeInTheDocument();
    expect(screen.getByText('3 PM – 12 AM')).toBeInTheDocument();
    expect(screen.queryByText('11 AM')).not.toBeInTheDocument();

    const expandButtons = screen.getAllByRole('button', { name: /expand/i });
    await user.click(expandButtons[1]);
    expect(screen.getByTestId('expanded-empty-hour-11')).toHaveTextContent('11 AM');
  });

  it('renders appointment card with patient name, start/end time, provider, and service color', async () => {
    const serviceColorMap = new Map([['svc-hiv', '#1990DC']]);
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-card',
          service: { ...mockAppointment().service, uuid: 'svc-hiv', name: 'HIV Clinic' },
          startDateTime: new Date('2026-06-09T14:30:00').getTime(),
          endDateTime: new Date('2026-06-09T15:00:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} serviceColorMap={serviceColorMap} />);

    const card = await screen.findByTestId('daily-appointment-card-appt-card');
    expect(card).toHaveTextContent('John Wilson');
    expect(card).toHaveTextContent('02:30 PM – 03:00 PM · Dr. James Cook');
    expect(card).toHaveStyle({ borderLeftColor: '#1990DC', height: '58px' });
  });

  it('renders up to four overlapping appointments side by side', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'overlap-1',
          patient: { identifier: '1', name: 'Patient One', uuid: 'p1' },
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:45:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-2',
          patient: { identifier: '2', name: 'Patient Two', uuid: 'p2' },
          startDateTime: new Date('2026-06-09T09:15:00').getTime(),
          endDateTime: new Date('2026-06-09T10:00:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-3',
          patient: { identifier: '3', name: 'Patient Three', uuid: 'p3' },
          startDateTime: new Date('2026-06-09T09:20:00').getTime(),
          endDateTime: new Date('2026-06-09T09:50:00').getTime(),
        }),
        mockAppointment({
          uuid: 'overlap-4',
          patient: { identifier: '4', name: 'Patient Four', uuid: 'p4' },
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
          endDateTime: new Date('2026-06-09T09:45:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card1 = await screen.findByTestId('daily-appointment-card-overlap-1');
    const card2 = screen.getByTestId('daily-appointment-card-overlap-2');
    const card3 = screen.getByTestId('daily-appointment-card-overlap-3');
    const card4 = screen.getByTestId('daily-appointment-card-overlap-4');

    const leftPositions = [card1.style.left, card2.style.left, card3.style.left, card4.style.left];
    expect(new Set(leftPositions).size).toBe(4);
    expect(card4).toHaveClass('appointmentCardCompact');
  });

  it('shows a hover tooltip with full appointment details and hides it on unhover or Escape', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'tooltip-appt',
          patient: { identifier: '100', name: 'Owen Fletcher', uuid: 'p-owen' },
          providers: [{ uuid: 'prov-1', name: 'Dr. Sarah Bianchi' }],
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
          endDateTime: new Date('2026-06-09T10:00:00').getTime(),
          status: AppointmentStatus.SCHEDULED,
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    const card = await screen.findByTestId('daily-appointment-card-tooltip-appt');
    await user.hover(card);

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(
      'Owen Fletcher — 09:30 AM – 10:00 AM · Outpatient · Dr. Sarah Bianchi · Scheduled',
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  it('omits missing service names from the tooltip', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({
      data: [mockAppointment({ uuid: 'no-service', service: undefined as unknown as Appointment['service'] })],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await user.hover(await screen.findByTestId('daily-appointment-card-no-service'));
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('John Wilson');
    expect(tooltip).toHaveTextContent('Dr. James Cook');
    expect(tooltip).not.toHaveTextContent(/undefined|null/);
  });

  it('resets expanded intervals when navigating to another date', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);

    const { rerender } = renderWithSwr(<DailyCalendarView {...defaultProps} />);
    await screen.findByText('12 AM – 12 AM');

    await user.click(screen.getByRole('button', { name: /expand/i }));
    expect(screen.getByTestId('expanded-empty-hour-0')).toBeInTheDocument();

    rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} />);
    await screen.findByText('12 AM – 12 AM');
    await waitFor(() => expect(screen.queryByTestId('expanded-empty-hour-0')).not.toBeInTheDocument());
  });
});
