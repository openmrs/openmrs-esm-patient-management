import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type FetchResponse, navigate, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { spaHomePage } from '../../constants';
import { appointmentsStore } from '../../store';
import { type Appointment, AppointmentStatus, AppointmentKind } from '../../types';
import DailyCalendarView from './daily-calendar-view.component';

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
    appointmentsStore.setState({ calendarServiceUuids: [] });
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
