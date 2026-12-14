import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import dayjs from 'dayjs';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { getDefaultCalendar, navigate } from '@openmrs/esm-framework';
import { spaHomePage } from '../constants';
import AppointmentsCalendarView from './appointments-calendar-view.component';
import { useAppointmentsCalendar } from '../hooks/useAppointmentsCalendar';
import { useAppointmentsByDate } from '../hooks/useAppointmentsByDate';
import { useAppointmentServices } from '../hooks/useAppointmentService';
import { appointmentsStore, storeActions } from '../store';
import { type Appointment, AppointmentKind, AppointmentStatus, type AppointmentService } from '../types';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

vi.mock('../hooks/useAppointmentsCalendar', () => ({
  useAppointmentsCalendar: vi.fn().mockReturnValue({ calendarEvents: [], isLoading: false, error: null }),
}));

vi.mock('../hooks/useAppointmentsByDate', () => ({
  useAppointmentsByDate: vi.fn().mockReturnValue({ appointments: [], isLoading: false }),
}));

vi.mock('../hooks/useAppointmentService', () => ({
  useAppointmentServices: vi.fn().mockReturnValue({
    serviceTypes: [{ uuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1', name: 'HIV Clinic' }],
    isLoading: false,
    error: null,
  }),
}));

const mockGetDefaultCalendar = vi.mocked(getDefaultCalendar);
const mockUseAppointmentsCalendar = vi.mocked(useAppointmentsCalendar);
const mockUseAppointmentsByDate = vi.mocked(useAppointmentsByDate);
const mockUseAppointmentServices = vi.mocked(useAppointmentServices);

const defaultServiceTypes: Array<AppointmentService> = [
  {
    uuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1',
    name: 'HIV Clinic',
    color: '#4589ff',
  } as AppointmentService,
];

function makeDayAppointment(
  uuid: string,
  patientName: string,
  service: { uuid: string; name: string; color?: string },
  startHour = 9,
): Appointment {
  const today = dayjs().format('YYYY-MM-DD');
  const start = new Date(`${today}T${String(startHour).padStart(2, '0')}:00:00`).getTime();
  const end = new Date(`${today}T${String(startHour).padStart(2, '0')}:30:00`).getTime();

  return {
    uuid,
    appointmentNumber: `APT-${uuid}`,
    appointmentKind: AppointmentKind.SCHEDULED,
    comments: '',
    startDateTime: start,
    endDateTime: end,
    dateAppointmentScheduled: start,
    location: { uuid: 'loc-1', name: 'Outpatient Clinic' },
    patient: { identifier: `ID-${uuid}`, name: patientName, uuid: `pat-${uuid}` },
    provider: { uuid: 'prov-1', display: 'Dr. Cook' },
    providers: [{ uuid: 'prov-1' }],
    recurring: false,
    service: {
      appointmentServiceId: 1,
      creatorName: 'Test',
      description: service.name,
      durationMins: 30,
      endTime: '17:00',
      initialAppointmentStatus: 'Scheduled',
      maxAppointmentsLimit: null,
      startTime: '08:00',
      ...service,
    },
    status: AppointmentStatus.SCHEDULED,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
  };
}

function renderCalendar() {
  return render(
    <BrowserRouter>
      <AppointmentsCalendarView />
    </BrowserRouter>,
  );
}

function latestRequestedDate() {
  const lastCall = mockUseAppointmentsCalendar.mock.calls.at(-1);
  return dayjs(lastCall?.[0]);
}

describe('Appointment calendar view', () => {
  beforeEach(() => {
    appointmentsStore.setState({ calendarServiceUuids: [] });
    mockGetDefaultCalendar.mockReturnValue(undefined as unknown as string);
    mockUseAppointmentsCalendar.mockReturnValue({ calendarEvents: [], isLoading: false, error: null });
    mockUseAppointmentsByDate.mockReturnValue({ appointments: [], isLoading: false, error: undefined });
    mockUseAppointmentServices.mockReturnValue({
      serviceTypes: defaultServiceTypes,
      isLoading: false,
      error: undefined,
    });
  });
  it('renders the calendar view with Prev and Next controls', () => {
    renderCalendar();
    expect(screen.getByTestId('appointments-calendar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeInTheDocument();
  });

  it('advances the calendar by one month when Next is clicked', async () => {
    const user = userEvent.setup();
    renderCalendar();
    const initialDate = latestRequestedDate();

    await user.click(screen.getByRole('button', { name: /next/i }));

    expect(latestRequestedDate().diff(initialDate, 'month')).toBe(1);
  });

  it('rewinds the calendar by one month when Prev is clicked', async () => {
    const user = userEvent.setup();
    renderCalendar();
    const initialDate = latestRequestedDate();

    await user.click(screen.getByRole('button', { name: /previous/i }));

    expect(initialDate.diff(latestRequestedDate(), 'month')).toBe(1);
  });

  it('renders the Monthly and Daily view switcher', () => {
    renderCalendar();
    expect(screen.getByRole('tab', { name: /monthly/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /daily/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /weekly/i })).not.toBeInTheDocument();
  });

  it('defaults to monthly period on initial render', () => {
    renderCalendar();
    const lastCall = mockUseAppointmentsCalendar.mock.calls.at(-1);
    expect(lastCall?.[1]).toBe('monthly');
  });

  it('switches to daily period when Daily tab is clicked', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('tab', { name: /daily/i }));

    const lastCall = mockUseAppointmentsCalendar.mock.calls.at(-1);
    expect(lastCall?.[1]).toBe('daily');
  });

  it('advances by 1 day when Next is clicked in daily mode', async () => {
    const user = userEvent.setup();
    renderCalendar();

    const dateBeforeNav = latestRequestedDate();

    await user.click(screen.getByRole('tab', { name: /daily/i }));
    await user.click(screen.getByRole('button', { name: /next/i }));
    await user.click(screen.getByRole('tab', { name: /monthly/i }));

    expect(latestRequestedDate().diff(dateBeforeNav, 'day')).toBe(1);
  });

  it('rewinds by 1 day when Prev is clicked in daily mode', async () => {
    const user = userEvent.setup();
    renderCalendar();

    const dateBeforeNav = latestRequestedDate();

    await user.click(screen.getByRole('tab', { name: /daily/i }));
    await user.click(screen.getByRole('button', { name: /previous/i }));
    await user.click(screen.getByRole('tab', { name: /monthly/i }));

    expect(dateBeforeNav.diff(latestRequestedDate(), 'day')).toBe(1);
  });

  it('displays month and year title in monthly mode', () => {
    renderCalendar();
    expect(screen.getByText(/^[A-Z][a-z]+ \d{4}$/)).toBeInTheDocument();
  });

  it('opens popup when a day cell with appointments is clicked in monthly mode, then switches to daily view when Open day view is clicked', async () => {
    const user = userEvent.setup();
    const today = dayjs().format('YYYY-MM-DD');
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [
        {
          appointmentDate: today,
          services: [{ serviceName: 'Outpatient', serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90', count: 5 }],
        },
      ],
      isLoading: false,
      error: null,
    });

    renderCalendar();

    await user.click(screen.getAllByText('Outpatient')[0]);

    const openDayViewBtn = screen.getAllByRole('button', { name: /open day view/i })[0];
    expect(openDayViewBtn).toBeInTheDocument();
    await user.click(openDayViewBtn);

    const lastCall = mockUseAppointmentsCalendar.mock.calls.at(-1);
    expect(lastCall?.[1]).toBe('daily');
  });

  it('resets the calendar to the current month when Today is clicked', async () => {
    const user = userEvent.setup();
    renderCalendar();
    const today = dayjs();

    await user.click(screen.getByRole('button', { name: /next/i }));
    await user.click(screen.getByRole('button', { name: /next/i }));
    await user.click(screen.getByRole('button', { name: /^today$/i }));

    expect(latestRequestedDate().isSame(today, 'day')).toBe(true);
  });

  it('sums appointment counts across all events and days, and shows the monthly total', () => {
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [
        {
          appointmentDate: '2026-08-14',
          services: [
            { serviceName: 'HIV Clinic', serviceUuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1', count: 3 },
            { serviceName: 'Outpatient', serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90', count: 5 },
          ],
        },
        {
          appointmentDate: '2026-08-20',
          services: [{ serviceName: 'Outpatient', serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90', count: 2 }],
        },
      ],
      isLoading: false,
      error: null,
    });

    renderCalendar();

    expect(screen.getByText('10 appointments this month')).toBeInTheDocument();
  });

  it('uses the singular wording when there is exactly one appointment', () => {
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [
        {
          appointmentDate: '2026-08-14',
          services: [{ serviceName: 'HIV Clinic', serviceUuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1', count: 1 }],
        },
      ],
      isLoading: false,
      error: null,
    });

    renderCalendar();

    expect(screen.getByText('1 appointment this month')).toBeInTheDocument();
    expect(screen.queryByText('1 appointments this month')).not.toBeInTheDocument();
  });

  it('shows a zero total when there are no appointments', () => {
    mockUseAppointmentsCalendar.mockReturnValue({ calendarEvents: [], isLoading: false, error: null });

    renderCalendar();

    expect(screen.getByText('0 appointments this month')).toBeInTheDocument();
  });

  it('does not show a count while the request is loading', () => {
    mockUseAppointmentsCalendar.mockReturnValue({ calendarEvents: [], isLoading: true, error: null });

    renderCalendar();

    expect(screen.queryByText(/appointments this month/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 appointments/i)).not.toBeInTheDocument();
  });

  it('does not show a zero count when the request fails', () => {
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [],
      isLoading: false,
      error: new Error('request failed'),
    });

    renderCalendar();

    expect(screen.queryByText(/appointments this month/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 appointments/i)).not.toBeInTheDocument();
  });

  it('switches the count wording to the daily total when the Daily tab is selected', async () => {
    const user = userEvent.setup();
    mockUseAppointmentsByDate.mockReturnValue({
      appointments: Array.from({ length: 4 }, (_, i) => ({ uuid: `appointment-${i}` }) as Appointment),
      isLoading: false,
      error: undefined,
    });

    renderCalendar();

    await user.click(screen.getByRole('tab', { name: /daily/i }));

    expect(screen.getByText('4 appointments today')).toBeInTheDocument();
    expect(screen.queryByText(/appointments this month/i)).not.toBeInTheDocument();
  });

  it('renders the services legend when services are present', () => {
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [
        {
          appointmentDate: '2026-08-14',
          services: [{ serviceName: 'HIV Clinic', serviceUuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1', count: 3 }],
        },
      ],
      isLoading: false,
      error: null,
    });

    renderCalendar();

    expect(screen.getByText('Services')).toBeInTheDocument();
    expect(screen.getAllByText('HIV Clinic').length).toBeGreaterThanOrEqual(1);
  });

  it('shows the same color for a service in both legend and monthly views', () => {
    const today = dayjs().format('YYYY-MM-DD');
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [
        {
          appointmentDate: today,
          services: [{ serviceName: 'HIV Clinic', serviceUuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1', count: 3 }],
        },
      ],
      isLoading: false,
      error: null,
    });

    renderCalendar();

    const legendSwatch = screen.getByTestId('legend-swatch-53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1');
    const cellSwatch = screen.getByTestId('service-swatch-53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1');

    expect(legendSwatch).toBeInTheDocument();
    expect(cellSwatch).toBeInTheDocument();
    expect(legendSwatch.style.backgroundColor).toBeTruthy();
    expect(legendSwatch.style.backgroundColor).toBe(cellSwatch.style.backgroundColor);
  });

  describe('back button', () => {
    it('renders a Back button', () => {
      renderCalendar();
      expect(screen.getByRole('button', { name: /back/i })).toBeInTheDocument();
    });

    it('navigates to the appointments dashboard when Back is clicked', async () => {
      const user = userEvent.setup();
      renderCalendar();

      await user.click(screen.getByRole('button', { name: /back/i }));

      expect(vi.mocked(navigate)).toHaveBeenCalledWith({ to: `${spaHomePage}/appointments` });
    });
  });

  describe('when the locale uses the Ethiopic calendar', () => {
    beforeEach(() => {
      mockGetDefaultCalendar.mockReturnValue('ethiopic');
    });

    it('shows the Ethiopic month and its days, and moves by Ethiopic months', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/2026-06-15']}>
          <Routes>
            <Route path="/:date" element={<AppointmentsCalendarView />} />
          </Routes>
        </MemoryRouter>,
      );

      // 15 June 2026 is Sene 8, 2018 in the Ethiopic calendar. Sene 2018 runs from 8 June to 7 July 2026.
      expect(screen.getByText('Sene 2018')).toBeInTheDocument();
      expect(within(screen.getByTestId('workload-cell-2026-06-08')).getByTestId('current-month-day')).toHaveTextContent(
        '1',
      );
      expect(within(screen.getByTestId('workload-cell-2026-07-07')).getByTestId('current-month-day')).toHaveTextContent(
        '30',
      );
      expect(within(screen.getByTestId('workload-cell-2026-06-07')).getByTestId('other-month-day')).toHaveTextContent(
        '30',
      );

      await user.click(screen.getByRole('button', { name: /next/i }));

      // Hamle 8, 2018
      expect(latestRequestedDate().format('YYYY-MM-DD')).toBe('2026-07-15');
      expect(screen.getByText('Hamle 2018')).toBeInTheDocument();
    });
  });

  describe('day view service filter synchronization', () => {
    const generalMedService = { uuid: 'svc-general-med', name: 'General Medicine', color: '#73A947' };
    const laboratoryService = { uuid: 'svc-laboratory', name: 'Laboratory', color: '#1990DC' };

    beforeEach(() => {
      mockUseAppointmentServices.mockReturnValue({
        serviceTypes: [generalMedService, laboratoryService] as Array<AppointmentService>,
        isLoading: false,
        error: undefined,
      });
    });

    it('synchronizes summary card service chip selection with the "All services" dropdown and switches busy hour to individual cards', async () => {
      const user = userEvent.setup();
      const appointments = [
        ...[1, 2, 3].map((i) => makeDayAppointment(`gen-${i}`, `General Patient ${i}`, generalMedService, 9)),
        ...[1, 2, 3].map((i) => makeDayAppointment(`lab-${i}`, `Lab Patient ${i}`, laboratoryService, 9)),
      ];
      mockUseAppointmentsByDate.mockReturnValue({ appointments, isLoading: false, error: undefined });

      renderCalendar();
      await user.click(screen.getByRole('tab', { name: /daily/i }));

      const serviceDropdown = screen.getByRole('combobox', { name: /service/i });
      expect(serviceDropdown).toHaveTextContent('All services');
      expect(screen.getByText('6 appointments today')).toBeInTheDocument();

      const summaryCard = screen.getByTestId('hour-summary-card-9');
      await user.click(within(summaryCard).getByRole('button', { name: /Filter by Laboratory \(3 appointments\)/i }));

      expect(serviceDropdown).toHaveTextContent('Laboratory');
      expect(screen.getByText('3 appointments today')).toBeInTheDocument();
      expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
      expect(screen.getByText('Lab Patient 1')).toBeInTheDocument();
      expect(screen.getByText('Lab Patient 2')).toBeInTheDocument();
      expect(screen.getByText('Lab Patient 3')).toBeInTheDocument();
      expect(screen.queryByText('General Patient 1')).not.toBeInTheDocument();

      // Clearing back to "All services" via dropdown restores summary card and all 6 appointments
      await user.click(serviceDropdown);
      await user.click(screen.getByRole('option', { name: /All services/i }));

      expect(serviceDropdown).toHaveTextContent('All services');
      expect(screen.getByText('6 appointments today')).toBeInTheDocument();
      expect(screen.getByTestId('hour-summary-card-9')).toBeInTheDocument();
    });

    it('filters day view via the "All services" dropdown and keeps active chip synchronized for clearing', async () => {
      const user = userEvent.setup();
      const appointments = [
        ...[1, 2, 3, 4, 5].map((i) => makeDayAppointment(`lab-${i}`, `Lab Busy ${i}`, laboratoryService, 9)),
        ...[1, 2].map((i) => makeDayAppointment(`gen-${i}`, `General Patient ${i}`, generalMedService, 9)),
      ];
      mockUseAppointmentsByDate.mockReturnValue({ appointments, isLoading: false, error: undefined });

      renderCalendar();
      await user.click(screen.getByRole('tab', { name: /daily/i }));

      const serviceDropdown = screen.getByRole('combobox', { name: /service/i });
      await user.click(serviceDropdown);
      await user.click(screen.getByRole('option', { name: /Laboratory/i }));

      expect(serviceDropdown).toHaveTextContent('Laboratory');
      expect(screen.getByText('5 appointments today')).toBeInTheDocument();

      // Still > 4 overlapping appointments -> summary card stays visible with active chip
      const summaryCard = screen.getByTestId('hour-summary-card-9');
      expect(within(summaryCard).getByText('5 appointments')).toBeInTheDocument();
      const activeLabChip = within(summaryCard).getByRole('button', {
        name: /Filter by Laboratory \(5 appointments\)/i,
      });
      expect(activeLabChip).toHaveAttribute('aria-pressed', 'true');
      expect(within(summaryCard).queryByTestId('summary-service-chip-svc-general-med')).not.toBeInTheDocument();

      // Clicking active chip clears filter and resets dropdown to "All services"
      await user.click(activeLabChip);

      expect(serviceDropdown).toHaveTextContent('All services');
      expect(screen.getByText('7 appointments today')).toBeInTheDocument();
      expect(within(screen.getByTestId('hour-summary-card-9')).getByText('7 appointments')).toBeInTheDocument();
      expect(
        within(screen.getByTestId('hour-summary-card-9')).getByTestId('summary-service-chip-svc-general-med'),
      ).toBeInTheDocument();
    });

    it('switches a busy hour to individual cards when filtered via the "All services" dropdown and preserves selection across view switches', async () => {
      const user = userEvent.setup();
      const today = dayjs().format('YYYY-MM-DD');
      mockUseAppointmentsCalendar.mockReturnValue({
        calendarEvents: [
          {
            appointmentDate: today,
            services: [
              { serviceUuid: generalMedService.uuid, serviceName: generalMedService.name, count: 3 },
              { serviceUuid: laboratoryService.uuid, serviceName: laboratoryService.name, count: 3 },
            ],
          },
        ],
        isLoading: false,
        error: null,
      });
      const appointments = [
        ...[1, 2, 3].map((i) => makeDayAppointment(`gen-${i}`, `General Patient ${i}`, generalMedService, 9)),
        ...[1, 2, 3].map((i) => makeDayAppointment(`lab-${i}`, `Lab Patient ${i}`, laboratoryService, 9)),
      ];
      mockUseAppointmentsByDate.mockReturnValue({ appointments, isLoading: false, error: undefined });

      renderCalendar();
      await user.click(screen.getByRole('tab', { name: /daily/i }));

      const serviceDropdown = screen.getByRole('combobox', { name: /service/i });
      await user.click(serviceDropdown);
      await user.click(screen.getByRole('option', { name: /Laboratory/i }));

      expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
      expect(screen.getByText('Lab Patient 1')).toBeInTheDocument();
      expect(screen.queryByText('General Patient 1')).not.toBeInTheDocument();
      expect(screen.getByText('3 appointments today')).toBeInTheDocument();

      // Switch to Monthly and back to Daily: filter stays active and synchronized
      await user.click(screen.getByRole('tab', { name: /monthly/i }));
      expect(screen.getByText('3 appointments this month')).toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: /daily/i }));
      expect(screen.getByRole('combobox', { name: /service/i })).toHaveTextContent('Laboratory');
      expect(screen.getByText('Lab Patient 1')).toBeInTheDocument();
      expect(screen.getByText('3 appointments today')).toBeInTheDocument();
    });

    it('keeps store state reference unchanged when setting an identical service filter selection', () => {
      const initialState = appointmentsStore.getState();
      expect(storeActions.setCalendarServiceUuids(initialState, [])).toBe(initialState);

      const updated = storeActions.setCalendarServiceUuids(initialState, [laboratoryService.uuid]);
      expect(updated).toEqual({ calendarServiceUuids: [laboratoryService.uuid] });

      const fullUpdatedState = { ...initialState, ...updated };
      expect(storeActions.setCalendarServiceUuids(fullUpdatedState, [laboratoryService.uuid])).toBe(fullUpdatedState);
    });
  });
});
