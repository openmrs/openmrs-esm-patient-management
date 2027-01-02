import React from 'react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import dayjs from 'dayjs';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { SWRConfig } from 'swr';
import {
  type FetchResponse,
  getDefaultCalendar,
  type Location,
  navigate,
  openmrsFetch,
  useLocations,
} from '@openmrs/esm-framework';
import { spaHomePage } from '../constants';
import AppointmentsCalendarView from './appointments-calendar-view.component';
import { useAppointmentsCalendar } from '../hooks/useAppointmentsCalendar';
import { useAppointmentsByDate } from '../hooks/useAppointmentsByDate';
import { appointmentsStore } from '../store';
import { AppointmentKind, AppointmentStatus, type Appointment } from '../types';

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

vi.mock('../hooks/useProviders', () => ({
  useProviders: vi.fn().mockReturnValue({
    providers: [
      {
        uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66',
        person: { uuid: '24252571-dd5a-11e6-9d9c-0242ac150002', display: 'Dr James Cook' },
        display: 'doctor - James Cook',
      },
    ],
    isLoading: false,
    error: undefined,
    isValidating: false,
  }),
}));

const mockGetDefaultCalendar = vi.mocked(getDefaultCalendar);
const mockUseLocations = vi.mocked(useLocations);
const mockUseAppointmentsCalendar = vi.mocked(useAppointmentsCalendar);
const mockUseAppointmentsByDate = vi.mocked(useAppointmentsByDate);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);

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
    appointmentsStore.setState({ calendarProviderUuids: [], calendarServiceUuids: [], calendarLocationUuids: [] });
    mockUseLocations.mockReturnValue([
      { uuid: '44c3efb0-2583-4c80-a79e-1f756a03c0a1', display: 'Outpatient Clinic' } as Location,
    ]);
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

  it('transitions from daily summary card to busy-hour table view while keeping the calendar header visible, and handles header navigation cleanly', async () => {
    const user = userEvent.setup();
    mockGetDefaultCalendar.mockReturnValue('gregory');
    const makeBusyAppointments = (date: string): Array<Appointment> =>
      [1, 2, 3, 4, 5].map((index) => ({
        uuid: `busy-${date}-${index}`,
        appointmentNumber: `APT-${index}`,
        appointmentKind: AppointmentKind.SCHEDULED,
        comments: '',
        startDateTime: new Date(`${date}T08:0${index}:00`).getTime(),
        endDateTime: new Date(`${date}T08:3${index}:00`).getTime(),
        location: { uuid: 'loc-1', name: 'Outpatient Clinic' },
        patient: { identifier: `ID-${index}`, name: `Patient ${index}`, uuid: `pat-${index}` },
        provider: { uuid: 'prov-1', display: 'Dr. James Cook' },
        providers: [{ uuid: 'prov-1', name: 'Dr. James Cook', response: 'ACCEPTED' }],
        recurring: false,
        service: {
          appointmentServiceId: 1,
          creatorName: 'Test',
          description: 'HIV Clinic',
          durationMins: 30,
          endTime: '17:00',
          initialAppointmentStatus: 'Scheduled',
          maxAppointmentsLimit: null,
          name: 'HIV Clinic',
          startTime: '08:00',
          uuid: '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1',
        },
        dateAppointmentScheduled: new Date(`${date}T00:00:00.000Z`).getTime(),
        status: AppointmentStatus.SCHEDULED,
        voided: false,
        extensions: {},
        teleconsultationLink: null,
      }));

    mockUseAppointmentsByDate.mockImplementation((date) => ({
      appointments: date ? makeBusyAppointments(date) : [],
      isLoading: false,
      error: undefined,
    }));

    render(
      <MemoryRouter initialEntries={['/2026-06-30']}>
        <Routes>
          <Route path="/:date" element={<AppointmentsCalendarView />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: /daily/i }));
    const summaryCard = await screen.findByTestId('hour-summary-card-8');

    await user.click(within(summaryCard).getByRole('button', { name: /open in table/i }));

    expect(screen.getByTestId('busy-hour-table-view-8')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 8 AM – 9 AM · 5 appointments' })).toBeInTheDocument();
    // Calendar header stays visible above the busy-hour table
    expect(screen.getByRole('button', { name: /^today$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeInTheDocument();
    expect(screen.getByText('June 30, 2026')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /monthly/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /daily/i })).toBeInTheDocument();
    expect(screen.getByText('Patient 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back to day/i }));

    expect(await screen.findByTestId('hour-summary-card-8')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /daily/i })).toBeInTheDocument();
    expect(screen.getByText('June 30, 2026')).toBeInTheDocument();

    // Navigating dates in the calendar header while the table is open resets back to the new day's timeline
    await user.click(within(screen.getByTestId('hour-summary-card-8')).getByRole('button', { name: /open in table/i }));
    expect(screen.getByTestId('busy-hour-table-view-8')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next/i }));

    expect(screen.queryByTestId('busy-hour-table-view-8')).not.toBeInTheDocument();
    expect(screen.getByText('July 1, 2026')).toBeInTheDocument();
    expect(await screen.findByTestId('hour-summary-card-8')).toBeInTheDocument();

    // Switching to Monthly view while the table is open exits cleanly to the monthly grid
    await user.click(within(screen.getByTestId('hour-summary-card-8')).getByRole('button', { name: /open in table/i }));
    expect(screen.getByTestId('busy-hour-table-view-8')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /monthly/i }));
    expect(screen.queryByTestId('busy-hour-table-view-8')).not.toBeInTheDocument();
    expect(screen.getByText('July 2026')).toBeInTheDocument();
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

  it('shows a loading indicator instead of an empty month while the monthly counts are loading', () => {
    mockUseAppointmentsCalendar.mockReturnValue({ calendarEvents: [], isLoading: true, error: null });

    renderCalendar();

    expect(screen.getByText(/loading appointments/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 appointment\(s\)/i)).not.toBeInTheDocument();
  });

  it('shows an error state instead of an empty month when the monthly counts fail to load', () => {
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [],
      isLoading: false,
      error: new Error('Internal Server Error'),
    });

    renderCalendar();

    expect(screen.getByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 appointment\(s\)/i)).not.toBeInTheDocument();
  });

  it('keeps the daily view available when the monthly counts fail to load', async () => {
    const user = userEvent.setup();
    mockUseAppointmentsCalendar.mockReturnValue({
      calendarEvents: [],
      isLoading: false,
      error: new Error('Internal Server Error'),
    });
    mockUseAppointmentsByDate.mockReturnValue({ appointments: [], isLoading: false, error: undefined });

    renderCalendar();
    await user.click(screen.getByRole('tab', { name: /daily/i }));

    expect(screen.queryByText(/error state/i)).not.toBeInTheDocument();
    expect(screen.getByText(/· No appointments$/)).toBeInTheDocument();
  });

  // These run the real useAppointmentsCalendar hook, because whether a failed request is an error to show
  // depends on what SWR already holds for the month
  describe('when the monthly counts are requested', () => {
    const today = dayjs().format('YYYY-MM-DD');
    const outpatientUuid = 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90';
    const outpatientSummary = {
      appointmentService: { name: 'Outpatient', uuid: outpatientUuid },
      appointmentCountMap: { [today]: { allAppointmentsCount: 5 } },
    };
    const onError = vi.fn();

    function renderCalendarWithRealHook() {
      return render(
        <SWRConfig value={{ dedupingInterval: 0, provider: () => new Map(), shouldRetryOnError: false, onError }}>
          <BrowserRouter>
            <AppointmentsCalendarView />
          </BrowserRouter>
        </SWRConfig>,
      );
    }

    beforeEach(async () => {
      const actual = await vi.importActual<{ useAppointmentsCalendar: typeof useAppointmentsCalendar }>(
        '../hooks/useAppointmentsCalendar',
      );
      mockUseAppointmentsCalendar.mockImplementation(actual.useAppointmentsCalendar);
      mockOpenmrsFetch.mockReset();
    });

    afterEach(() => {
      mockUseAppointmentsCalendar.mockReturnValue({ calendarEvents: [], isLoading: false, error: null });
    });

    it('shows the error state when the first request for a month fails', async () => {
      mockOpenmrsFetch.mockRejectedValueOnce(new Error('Internal Server Error'));

      renderCalendarWithRealHook();

      expect(await screen.findByText(/error state/i)).toBeInTheDocument();
    });

    it.each([
      ['a month with appointments', [outpatientSummary], `service-area-${outpatientUuid}`],
      ['a month with no appointments', [], `workload-cell-${today}`],
    ])('keeps showing %s that has already loaded when a later refresh fails', async (_, summary, dayCellTestId) => {
      const user = userEvent.setup();
      mockOpenmrsFetch
        .mockResolvedValueOnce({ data: summary } as unknown as FetchResponse)
        .mockResolvedValueOnce({ data: [] } as unknown as FetchResponse)
        .mockRejectedValueOnce(new Error('Internal Server Error'));

      renderCalendarWithRealHook();
      expect(await screen.findByTestId(dayCellTestId)).toBeInTheDocument();

      // Leave the month and come back to it, which refreshes its counts. That request fails.
      await user.click(screen.getByRole('button', { name: /next/i }));
      await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2));
      await user.click(screen.getByRole('button', { name: /previous/i }));
      await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));

      expect(screen.getByTestId(dayCellTestId)).toBeInTheDocument();
      expect(screen.queryByText(/error state/i)).not.toBeInTheDocument();
    });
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

  it('requests unfiltered appointments when no provider is selected', () => {
    renderCalendar();

    expect(screen.getByText('All providers')).toBeInTheDocument();
    expect(screen.getByText('All services')).toBeInTheDocument();
    expect(screen.getByText('All locations')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: [],
      locationUuids: [],
    });
  });

  it('passes the selected provider to the monthly and daily requests', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('combobox', { name: /^provider$/i }));
    await user.click(screen.getByRole('option', { name: /doctor - James Cook/i }));

    expect(screen.getByText('1 provider')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: ['f9badd80-ab76-11e2-9e96-0800200c9a66'],
      serviceUuids: [],
      locationUuids: [],
    });

    await user.click(screen.getByRole('tab', { name: /daily/i }));

    expect(mockUseAppointmentsByDate.mock.calls.at(-1)?.[1]).toEqual({
      providerUuids: ['f9badd80-ab76-11e2-9e96-0800200c9a66'],
      serviceUuids: [],
      locationUuids: [],
    });
  });

  it('keeps the provider selection from the store on first render', () => {
    appointmentsStore.setState({ calendarProviderUuids: ['f9badd80-ab76-11e2-9e96-0800200c9a66'] });

    renderCalendar();

    expect(screen.getByText('1 provider')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: ['f9badd80-ab76-11e2-9e96-0800200c9a66'],
      serviceUuids: [],
      locationUuids: [],
    });
  });

  it('passes the selected service to the monthly and daily requests', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('combobox', { name: /^service$/i }));
    await user.click(screen.getByRole('option', { name: /HIV Clinic/i }));

    expect(screen.getByText('1 service')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'],
      locationUuids: [],
    });

    await user.click(screen.getByRole('tab', { name: /daily/i }));

    expect(mockUseAppointmentsByDate.mock.calls.at(-1)?.[1]).toEqual({
      providerUuids: [],
      serviceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'],
      locationUuids: [],
    });
  });

  it('combines the service and provider selections in one request', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('combobox', { name: /^service$/i }));
    await user.click(screen.getByRole('option', { name: /HIV Clinic/i }));
    await user.click(screen.getByRole('combobox', { name: /^provider$/i }));
    await user.click(screen.getByRole('option', { name: /doctor - James Cook/i }));

    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: ['f9badd80-ab76-11e2-9e96-0800200c9a66'],
      serviceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'],
      locationUuids: [],
    });
  });

  it('keeps the service selection from the store on first render', () => {
    appointmentsStore.setState({ calendarServiceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'] });

    renderCalendar();

    expect(screen.getByText('1 service')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'],
      locationUuids: [],
    });
  });

  it('passes the selected location to the monthly and daily requests', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('combobox', { name: /^location$/i }));
    await user.click(screen.getByRole('option', { name: /Outpatient Clinic/i }));

    expect(screen.getByText('1 location')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: [],
      locationUuids: ['44c3efb0-2583-4c80-a79e-1f756a03c0a1'],
    });

    await user.click(screen.getByRole('tab', { name: /daily/i }));

    expect(mockUseAppointmentsByDate.mock.calls.at(-1)?.[1]).toEqual({
      providerUuids: [],
      serviceUuids: [],
      locationUuids: ['44c3efb0-2583-4c80-a79e-1f756a03c0a1'],
    });
  });

  it('combines the location with the service and provider selections', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await user.click(screen.getByRole('combobox', { name: /^location$/i }));
    await user.click(screen.getByRole('option', { name: /Outpatient Clinic/i }));
    await user.click(screen.getByRole('combobox', { name: /^service$/i }));
    await user.click(screen.getByRole('option', { name: /HIV Clinic/i }));

    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: ['53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1'],
      locationUuids: ['44c3efb0-2583-4c80-a79e-1f756a03c0a1'],
    });
  });

  it('keeps the location selection from the store on first render', () => {
    appointmentsStore.setState({ calendarLocationUuids: ['44c3efb0-2583-4c80-a79e-1f756a03c0a1'] });

    renderCalendar();

    expect(screen.getByText('1 location')).toBeInTheDocument();
    expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
      providerUuids: [],
      serviceUuids: [],
      locationUuids: ['44c3efb0-2583-4c80-a79e-1f756a03c0a1'],
    });
  });

  it('syncs the header service filter when clicking a busy-hour summary card service chip and keeps it across views', async () => {
    const user = userEvent.setup();
    const hivUuid = '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1';
    const labUuid = 'lab-service-uuid';
    const startMs = dayjs('2026-06-09T09:00:00').valueOf();
    const endMs = dayjs('2026-06-09T09:30:00').valueOf();

    const makeAppt = (id: string, uuid: string, name: string): Appointment =>
      ({
        uuid: id,
        patient: { identifier: `ID-${id}`, name: `Patient ${id}`, uuid: `pat-${id}` },
        providers: [{ uuid: 'prov-1', name: 'Dr James Cook' }],
        service: { uuid, name },
        startDateTime: startMs,
        endDateTime: endMs,
      }) as Appointment;

    const allAppointments = [
      makeAppt('hiv-1', hivUuid, 'HIV Clinic'),
      makeAppt('hiv-2', hivUuid, 'HIV Clinic'),
      makeAppt('hiv-3', hivUuid, 'HIV Clinic'),
      makeAppt('lab-1', labUuid, 'Laboratory'),
      makeAppt('lab-2', labUuid, 'Laboratory'),
    ];

    mockUseAppointmentsByDate.mockImplementation((_isoDate, filters) => ({
      appointments:
        filters?.serviceUuids && filters.serviceUuids.length > 0
          ? allAppointments.filter((appt) => filters.serviceUuids!.includes(appt.service.uuid))
          : allAppointments,
      isLoading: false,
      error: undefined,
    }));

    try {
      render(
        <MemoryRouter initialEntries={['/2026-06-09']}>
          <Routes>
            <Route path="/:date" element={<AppointmentsCalendarView />} />
          </Routes>
        </MemoryRouter>,
      );

      await user.click(screen.getByRole('tab', { name: /daily/i }));

      const hivChip = await screen.findByTestId(`summary-service-chip-${hivUuid}`);
      await user.click(hivChip);

      expect(screen.getByText('1 service')).toBeInTheDocument();
      expect(mockUseAppointmentsByDate.mock.calls.at(-1)?.[1]).toEqual({
        providerUuids: [],
        serviceUuids: [hivUuid],
        locationUuids: [],
      });
      expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
        providerUuids: [],
        serviceUuids: [hivUuid],
        locationUuids: [],
      });
      expect(screen.queryByTestId('hour-summary-card-9')).not.toBeInTheDocument();
      expect(screen.getByTestId('appointment-card-hiv-1')).toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: /monthly/i }));
      expect(screen.getByText('1 service')).toBeInTheDocument();
      expect(mockUseAppointmentsCalendar.mock.calls.at(-1)?.[2]).toEqual({
        providerUuids: [],
        serviceUuids: [hivUuid],
        locationUuids: [],
      });
    } finally {
      mockUseAppointmentsByDate.mockReturnValue({ appointments: [], isLoading: false, error: undefined });
    }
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
});
