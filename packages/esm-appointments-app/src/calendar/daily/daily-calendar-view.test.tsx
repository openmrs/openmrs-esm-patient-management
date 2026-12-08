import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { useSWRConfig } from 'swr';
import { type FetchResponse, navigate, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { spaHomePage } from '../../constants';
import { type Appointment, AppointmentStatus, AppointmentKind } from '../../types';
import DailyCalendarView from './daily-calendar-view.component';
import DailyHourSummaryCard from './daily-hour-summary-card.component';

// The framework's test mock has no getDefaultCalendar; leaving it unset falls back to the Gregorian calendar
vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockNavigate = vi.mocked(navigate);

const defaultProps = {
  calendarSelectedDate: dayjs('2026-06-09'),
};

const mockAppointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
  appointmentNumber: 'APT-0001',
  appointmentKind: AppointmentKind.SCHEDULED,
  comments: '',
  endDateTime: new Date('2026-06-09T09:15:00').getTime(),
  location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', name: 'Inpatient Ward' },
  patient: {
    identifier: '100GEJ',
    name: 'John Wilson',
    uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
  },
  provider: { uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', display: 'doctor - James Cook' },
  providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
  recurring: false,
  service: {
    appointmentServiceId: 1,
    creatorName: 'Test Creator',
    description: 'Outpatient service',
    durationMins: 15,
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
  });

  it('shows loading spinner while fetching', () => {
    mockOpenmrsFetch.mockReturnValue(new Promise(() => {}));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);
    expect(screen.getByText(/Loading appointments/i)).toBeInTheDocument();
  });

  it('shows empty state when no appointments', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText(/No appointments scheduled/i)).toBeInTheDocument();
    });
  });

  it('renders hour labels only for hours with appointments', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        }),
        mockAppointment({
          uuid: '5c6e8f1b-9a2d-4c3f-8b7a-1d2e3f4a5b6c',
          startDateTime: new Date('2026-06-09T14:00:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('9 AM');
    await screen.findByText('2 PM');
    await waitFor(() => expect(screen.queryByText('10 AM')).not.toBeInTheDocument());
  });

  it('renders appointment card with patient name, service, time, and status', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          service: { ...mockAppointment().service, name: 'HIV Clinic' },
          startDateTime: new Date('2026-06-09T14:30:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('John Wilson');
    await screen.findByText('HIV Clinic');
    await screen.findByText('2:30 PM');
    await screen.findByText('Scheduled');
  });

  it('renders multiple appointments in the same hour slot', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: 'appt-1',
          patient: { identifier: '100GEJ', name: 'John Wilson', uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e' },
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
          endDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
        mockAppointment({
          uuid: 'appt-2',
          patient: { identifier: '100732HE', name: 'Jane Smith', uuid: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
          endDateTime: new Date('2026-06-09T10:00:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('John Wilson');
    await screen.findByText('Jane Smith');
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

  it('renders Open in table as a button without a link href and falls back to route navigation only when no handler is provided', async () => {
    const user = userEvent.setup();
    const busyHourAppointments = [1, 2, 3, 4, 5].map((index) =>
      mockAppointment({
        uuid: `nav-${index}`,
        patient: { identifier: `N-${index}`, name: `Nav Patient ${index}`, uuid: `pat-n-${index}` },
        startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        endDateTime: new Date('2026-06-09T09:30:00').getTime(),
      }),
    );

    const { unmount } = renderWithSwr(
      <DailyHourSummaryCard hour={9} appointments={busyHourAppointments} peakOverlapCount={5} isoDate="2026-06-09" />,
    );

    expect(screen.queryByRole('link', { name: /open in table/i })).not.toBeInTheDocument();
    const standaloneButton = screen.getByRole('button', { name: /open in table/i });
    expect(standaloneButton).not.toHaveAttribute('href');

    await user.click(standaloneButton);
    expect(mockNavigate).toHaveBeenCalledWith({ to: `${spaHomePage}/appointments/2026-06-09` });
    unmount();

    mockOpenmrsFetch.mockResolvedValue({ data: busyHourAppointments } as FetchResponse);
    const onOpenInTable = vi.fn();
    renderWithSwr(<DailyCalendarView {...defaultProps} onOpenInTable={onOpenInTable} />);

    const button = await screen.findByRole('button', { name: /open in table/i });
    expect(button).not.toHaveAttribute('href');
    await user.click(button);
    expect(onOpenInTable).toHaveBeenCalledTimes(1);
    expect(onOpenInTable).toHaveBeenCalledWith(9, busyHourAppointments);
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

    expect(mockNavigate).not.toHaveBeenCalled();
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

    // Back to day restores the timeline on the same day
    await user.click(screen.getByRole('button', { name: /back to day/i }));
    expect(await screen.findByTestId('hour-summary-card-9')).toBeInTheDocument();
    expect(screen.getByText('Eight Multi')).toBeInTheDocument();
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
    rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} />);

    await waitFor(() => {
      expect(screen.queryByTestId('busy-hour-table-view-9')).not.toBeInTheDocument();
      expect(screen.getByText(/No appointments scheduled/i)).toBeInTheDocument();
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
});
