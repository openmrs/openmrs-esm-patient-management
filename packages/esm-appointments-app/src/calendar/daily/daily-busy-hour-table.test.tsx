import React from 'react';
import { vi, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import DailyBusyHourTable from './daily-busy-hour-table.component';

// The framework's test mock has no getDefaultCalendar; leaving it unset falls back to the Gregorian calendar
vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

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
  uuid: 'svc-general-med',
};

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    uuid: 'appt-default',
    appointmentNumber: 'APT-0001',
    appointmentKind: AppointmentKind.SCHEDULED,
    comments: '',
    startDateTime: new Date('2026-06-30T08:00:00').getTime(),
    endDateTime: new Date('2026-06-30T08:30:00').getTime(),
    location: { uuid: 'loc-1', name: 'Outpatient Clinic' },
    patient: {
      identifier: '100GEJ',
      name: 'Alice Patient',
      uuid: 'pat-1',
    },
    provider: { uuid: 'prov-1', display: 'Dr. Default' },
    providers: [{ uuid: 'prov-1', name: 'Dr. Default', response: 'ACCEPTED' }],
    recurring: false,
    service: BASE_SERVICE,
    dateAppointmentScheduled: new Date('2026-06-30T00:00:00.000Z').getTime(),
    status: AppointmentStatus.SCHEDULED,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
    ...overrides,
  };
}

describe('DailyBusyHourTable', () => {
  it('renders the Back to day button, formatted header summary, and singular/plural counts', async () => {
    const user = userEvent.setup();
    const onBackToDay = vi.fn();
    const appointments = [
      makeAppointment({ uuid: 'a-1' }),
      makeAppointment({ uuid: 'a-2' }),
      makeAppointment({ uuid: 'a-3' }),
      makeAppointment({ uuid: 'a-4' }),
      makeAppointment({ uuid: 'a-5' }),
    ];

    const { rerender } = render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={8}
        appointments={appointments}
        onSelectAppointment={vi.fn()}
        onBackToDay={onBackToDay}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 8 AM – 9 AM · 5 appointments' })).toBeInTheDocument();

    const backButton = screen.getByRole('button', { name: /back to day/i });
    expect(backButton).toBeInTheDocument();
    await user.click(backButton);
    expect(onBackToDay).toHaveBeenCalledTimes(1);

    rerender(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={23}
        appointments={[appointments[0]]}
        onSelectAppointment={vi.fn()}
        onBackToDay={onBackToDay}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 11 PM – 12 AM · 1 appointment' }),
    ).toBeInTheDocument();
  });

  it('renders all 5 columns with patient names, times without leading zero, filtered providers, colored service swatches, and status tags', () => {
    const serviceColorMap = new Map([
      ['svc-general-med', '#73A947'],
      ['svc-hiv', '#1990DC'],
    ]);

    const appointments: Array<Appointment> = [
      makeAppointment({
        uuid: 'appt-1',
        patient: { identifier: 'ID-1', name: 'Alice One', uuid: 'pat-1' },
        startDateTime: new Date('2026-06-30T08:05:00').getTime(),
        endDateTime: new Date('2026-06-30T08:25:00').getTime(),
        providers: [
          { uuid: 'prov-c', name: 'Dr. Cancelled', response: 'CANCELLED' },
          { uuid: 'prov-a', name: 'Dr. Active', response: 'ACCEPTED' },
        ],
        service: { ...BASE_SERVICE, uuid: 'svc-general-med', name: 'General Medicine' },
        status: AppointmentStatus.CHECKEDIN,
      }),
      makeAppointment({
        uuid: 'appt-2',
        patient: { identifier: 'ID-2', name: '', uuid: 'pat-2' },
        startDateTime: new Date('2026-06-30T08:15:00').getTime(),
        endDateTime: null,
        providers: [{ uuid: 'prov-only-cancelled', name: 'Dr. Removed', response: 'CANCELLED' }],
        service: { ...BASE_SERVICE, uuid: 'svc-tb', name: 'TB Clinic', color: '#925FA2' },
        status: AppointmentStatus.MISSED,
      }),
      makeAppointment({
        uuid: 'appt-3',
        patient: { identifier: 'ID-3', name: 'Carol Three', uuid: 'pat-3' },
        startDateTime: new Date('2026-06-30T08:30:00').getTime(),
        endDateTime: new Date('2026-06-30T09:00:00').getTime(),
        providers: [],
        service: { ...BASE_SERVICE, uuid: 'svc-hiv', name: 'HIV Clinic' },
        status: AppointmentStatus.COMPLETED,
      }),
      makeAppointment({
        uuid: 'appt-4',
        patient: { identifier: 'ID-4', name: 'Dan Four', uuid: 'pat-4' },
        startDateTime: new Date('2026-06-30T08:40:00').getTime(),
        endDateTime: new Date('2026-06-30T09:10:00').getTime(),
        providers: [{ uuid: 'prov-4', name: 'Dr. Four', response: 'AWAITING' }],
        service: { ...BASE_SERVICE, uuid: 'svc-general-med', name: 'General Medicine' },
        status: AppointmentStatus.CANCELLED,
      }),
      makeAppointment({
        uuid: 'appt-5',
        patient: { identifier: 'ID-5', name: 'Eve Five', uuid: 'pat-5' },
        startDateTime: new Date('2026-06-30T08:50:00').getTime(),
        endDateTime: new Date('2026-06-30T09:20:00').getTime(),
        providers: [{ uuid: 'prov-5', name: 'Dr. Five', response: 'ACCEPTED' }],
        service: { ...BASE_SERVICE, uuid: 'svc-hiv', name: 'HIV Clinic' },
        status: AppointmentStatus.SCHEDULED,
      }),
    ];

    render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={8}
        appointments={appointments}
        serviceColorMap={serviceColorMap}
        onSelectAppointment={vi.fn()}
        onBackToDay={vi.fn()}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Patient' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /time/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Provider' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Service' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    // 1 header row + 5 data rows
    expect(rows).toHaveLength(6);

    const row1 = rows[1];
    const row1Cells = within(row1).getAllByRole('cell');
    expect(row1Cells[0]).toHaveTextContent('Alice One');
    expect(within(row1).queryByRole('link')).not.toBeInTheDocument();
    expect(row1Cells[1]).toHaveTextContent('8:05 AM – 8:25 AM');
    expect(row1).toHaveTextContent('Dr. Active');
    expect(row1).not.toHaveTextContent('Dr. Cancelled');
    expect(row1).toHaveTextContent('General Medicine');
    expect(within(row1).getByTestId('busy-hour-service-swatch-appt-1')).toHaveStyle({ backgroundColor: '#73A947' });
    const row1StatusTag = within(row1).getByTestId('busy-hour-status-tag-appt-1');
    expect(row1StatusTag).toHaveTextContent('Checked in');
    expect(row1StatusTag).toHaveClass('cds--tag--teal');

    const row2 = rows[2];
    const row2Cells = within(row2).getAllByRole('cell');
    expect(row2Cells[0]).toHaveTextContent('--');
    expect(row2Cells[1]).toHaveTextContent('8:15 AM');
    expect(row2Cells[2]).toHaveTextContent('--');
    expect(row2).not.toHaveTextContent('Dr. Removed');
    expect(within(row2).getByTestId('busy-hour-service-swatch-appt-2')).toHaveStyle({ backgroundColor: '#925FA2' });
    const row2StatusTag = within(row2).getByTestId('busy-hour-status-tag-appt-2');
    expect(row2StatusTag).toHaveTextContent('Missed');
    expect(row2StatusTag).toHaveClass('cds--tag--red');

    expect(within(rows[3]).getByTestId('busy-hour-status-tag-appt-3')).toHaveClass('cds--tag--green');
    expect(within(rows[4]).getByTestId('busy-hour-status-tag-appt-4')).toHaveClass('cds--tag--warm-gray');
    expect(within(rows[5]).getByTestId('busy-hour-status-tag-appt-5')).toHaveClass('cds--tag--blue');
  });

  it('formats afternoon appointment times without leading zeros to match the day view', () => {
    const afternoonAppointment = makeAppointment({
      uuid: 'appt-pm',
      startDateTime: new Date('2026-06-30T13:00:00').getTime(),
      endDateTime: new Date('2026-06-30T13:30:00').getTime(),
    });

    render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={13}
        appointments={[afternoonAppointment]}
        onSelectAppointment={vi.fn()}
        onBackToDay={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 1 PM – 2 PM · 1 appointment' })).toBeInTheDocument();
    const dataRow = screen.getAllByRole('row')[1];
    expect(within(dataRow).getAllByRole('cell')[1]).toHaveTextContent('1:00 PM – 1:30 PM');
    expect(dataRow).not.toHaveTextContent('01:00 PM');
  });

  it('defaults to ascending chronological order and toggles Time sorting between descending and ascending', async () => {
    const user = userEvent.setup();
    const appointments: Array<Appointment> = [
      makeAppointment({
        uuid: 'late',
        patient: { identifier: 'ID-3', name: 'Late Patient', uuid: 'pat-3' },
        startDateTime: new Date('2026-06-30T08:45:00').getTime(),
        endDateTime: new Date('2026-06-30T09:15:00').getTime(),
      }),
      makeAppointment({
        uuid: 'early',
        patient: { identifier: 'ID-1', name: 'Early Patient', uuid: 'pat-1' },
        startDateTime: new Date('2026-06-30T08:05:00').getTime(),
        endDateTime: new Date('2026-06-30T08:35:00').getTime(),
      }),
      makeAppointment({
        uuid: 'middle',
        patient: { identifier: 'ID-2', name: 'Middle Patient', uuid: 'pat-2' },
        startDateTime: new Date('2026-06-30T08:20:00').getTime(),
        endDateTime: new Date('2026-06-30T08:50:00').getTime(),
      }),
    ];

    render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={8}
        appointments={appointments}
        onSelectAppointment={vi.fn()}
        onBackToDay={vi.fn()}
      />,
    );

    const getOrderedPatientNames = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0].textContent);

    const timeHeader = screen.getByRole('columnheader', { name: /time/i });
    expect(timeHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(getOrderedPatientNames()).toEqual(['Early Patient', 'Middle Patient', 'Late Patient']);

    // Non-time headers are not sortable
    expect(screen.getByRole('columnheader', { name: 'Patient' })).not.toHaveAttribute('aria-sort');

    const sortButton = within(timeHeader).getByRole('button');
    await user.click(sortButton);

    expect(timeHeader).toHaveAttribute('aria-sort', 'descending');
    expect(getOrderedPatientNames()).toEqual(['Late Patient', 'Middle Patient', 'Early Patient']);

    await user.click(sortButton);

    expect(timeHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(getOrderedPatientNames()).toEqual(['Early Patient', 'Middle Patient', 'Late Patient']);
  });

  it('calls onSelectAppointment when a row is clicked or activated with Enter or Space', async () => {
    const user = userEvent.setup();
    const onSelectAppointment = vi.fn();
    const first = makeAppointment({
      uuid: 'row-1',
      patient: { identifier: 'ID-1', name: 'Alice One', uuid: 'pat-1' },
      startDateTime: new Date('2026-06-30T08:05:00').getTime(),
      endDateTime: new Date('2026-06-30T08:25:00').getTime(),
    });
    const second = makeAppointment({
      uuid: 'row-2',
      patient: { identifier: 'ID-2', name: 'Bob Two', uuid: 'pat-2' },
      startDateTime: new Date('2026-06-30T08:15:00').getTime(),
      endDateTime: new Date('2026-06-30T08:35:00').getTime(),
    });

    render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={8}
        appointments={[first, second]}
        onSelectAppointment={onSelectAppointment}
        onBackToDay={vi.fn()}
      />,
    );

    const rows = screen.getAllByRole('row');
    await user.click(rows[1]);
    expect(onSelectAppointment).toHaveBeenNthCalledWith(1, first);

    rows[2].focus();
    await user.keyboard('{Enter}');
    expect(onSelectAppointment).toHaveBeenNthCalledWith(2, second);

    await user.keyboard(' ');
    expect(onSelectAppointment).toHaveBeenNthCalledWith(3, second);
  });

  it('shows an empty-state message instead of an empty table header when there are no appointments', () => {
    render(
      <DailyBusyHourTable
        calendarSelectedDate={dayjs('2026-06-30')}
        hour={8}
        appointments={[]}
        onSelectAppointment={vi.fn()}
        onBackToDay={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 8 AM – 9 AM · 0 appointments' })).toBeInTheDocument();
    expect(screen.getByText('No appointments to display')).toBeInTheDocument();
    expect(screen.getByText('Check the filters above')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
