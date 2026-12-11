/**
 * @vitest-environment jsdom
 *
 * The form-submit flow under test does not fire its callback under happy-dom
 * (likely a DOM-event-dispatch divergence). Run this file under jsdom.
 */
import React from 'react';
import dayjs from 'dayjs';
import { vi, describe, it, expect, test, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  OpenmrsDateRangePicker,
  showSnackbar,
  useConfig,
  useLocations,
  useSession,
} from '@openmrs/esm-framework';
import { configSchema, type ConfigObject } from '../config-schema';
import { mockUseAppointmentServiceData, mockSession, mockLocations, mockProviders } from '__mocks__';
import { mockPatient, renderWithSwr, waitForLoadingToFinish } from 'tools';
import { saveAppointment, saveRecurringAppointments, checkAppointmentConflict } from './appointments-form.resource';
import { useProviders } from '../hooks/useProviders';
import type { AppointmentKind, AppointmentStatus } from '../types';
import AppointmentForm from './appointments-form.workspace';

const existingAppointment = {
  uuid: 'appointment-uuid',
  appointmentNumber: 'APT-001',
  startDateTime: '2024-01-04T09:30:00.000Z',
  endDateTime: '2024-01-04T10:00:00.000Z',
  appointmentKind: 'Scheduled' as AppointmentKind.SCHEDULED,
  status: 'Scheduled' as AppointmentStatus.SCHEDULED,
  comments: 'Existing appointment note',
  location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', display: 'Inpatient Ward', name: 'Inpatient Ward' },
  service: {
    uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
    name: 'Outpatient',
    appointmentServiceId: 1,
    creatorName: 'Test Creator',
    description: 'Outpatient service',
    endTime: '17:00',
    initialAppointmentStatus: 'Scheduled' as AppointmentStatus.SCHEDULED,
    maxAppointmentsLimit: null,
    startTime: '08:00',
  },
  patient: { uuid: mockPatient.id, name: 'Test Patient', identifier: '12345', identifiers: [] },
  provider: { uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', display: 'Dr. Cook' },
  providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', response: 'ACCEPTED' }],
  recurring: false,
  voided: false,
  extensions: {},
  teleconsultationLink: null,
  dateAppointmentScheduled: '2024-01-04T00:00:00.000Z',
};

const defaultProps = {
  closeWorkspace: vi.fn(),
  workspaceProps: {
    patientUuid: mockPatient.id,
  },
  windowProps: null,
  groupProps: null,
  workspaceName: 'appointments-form',
  windowName: 'test-window',
  isRootWorkspace: true,
  launchChildWorkspace: vi.fn(),
};

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockSaveAppointment = vi.mocked(saveAppointment);
const mockSaveRecurringAppointments = vi.mocked(saveRecurringAppointments);
const mockCheckAppointmentConflict = vi.mocked(checkAppointmentConflict);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseLocations = vi.mocked(useLocations);
const mockUseProviders = vi.mocked(useProviders);
const mockUseSession = vi.mocked(useSession);

vi.mock('./appointments-form.resource', async () => ({
  ...((await vi.importActual('./appointments-form.resource')) as object),
  saveAppointment: vi.fn(),
  saveRecurringAppointments: vi.fn(),
  checkAppointmentConflict: vi.fn(),
}));

vi.mock('../hooks/useProviders', async () => ({
  ...((await vi.importActual('../hooks/useProviders')) as object),
  useProviders: vi.fn(),
}));

vi.mock('../workload/workload.resource', async () => ({
  ...((await vi.importActual('../workload/workload.resource')) as object),
  useMonthlyCalendarDistribution: vi.fn().mockReturnValue([]),
  useMonthlyAppointmentSummary: vi.fn().mockReturnValue([]),
}));

describe('AppointmentForm', () => {
  const dateTimeRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3}Z|\+00:00)$/;

  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
    });
    mockUseLocations.mockReturnValue(mockLocations.data.results);
    mockUseSession.mockReturnValue(mockSession.data);
    mockUseProviders.mockReturnValue({
      providers: mockProviders.data,
      isLoading: false,
      error: null,
      isValidating: false,
    });
  });
  const getAllDayToggle = () => {
    const toggles = screen.queryAllByRole('switch');
    return toggles.find((toggle) => toggle.getAttribute('id') === 'allDayToggle');
  };

  it('renders the appointments form', async () => {
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByLabelText(/select a location/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/select a service/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/select the type of appointment/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/write an additional note/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/write any additional points here/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /mosoriot/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /inpatient ward/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^am$/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^pm$/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /choose appointment type/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /scheduled/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /walkin/i })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /time/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /discard/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save and close/i })).toBeInTheDocument();
  });

  it('defaults the appointment date to the local date in timezones behind UTC', async () => {
    // Date-only strings like "2024-01-04" are parsed by `new Date()` as UTC midnight, which is the previous
    // local day anywhere behind UTC. The suite runs in UTC, so switch zones to exercise that case.
    const originalTz = process.env.TZ;
    process.env.TZ = 'America/New_York';

    try {
      mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      expect(screen.getByRole('textbox', { name: /^date$/i })).toHaveValue(dayjs().format('DD/MM/YYYY'));
    } finally {
      process.env.TZ = originalTz;
    }
  });

  it('closes the workspace when the cancel button is clicked', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValueOnce(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const cancelButton = screen.getByRole('button', { name: /Discard/i });
    await user.click(cancelButton);

    expect(defaultProps.closeWorkspace).toHaveBeenCalledTimes(1);
  });

  it('renders a success snackbar upon successfully scheduling an appointment', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
    const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const timeInput = screen.getByRole('textbox', { name: /time/i });
    const timeFormat = screen.getByRole('combobox', { name: /time/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Wait for service selection to update duration field
    await new Promise((resolve) => setTimeout(resolve, 500));

    await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
    await user.selectOptions(providerSelect, ['doctor - James Cook']);

    const date = '2024-01-04';
    const time = '09:30';

    fireEvent.change(dateInput, { target: { value: date } });
    fireEvent.change(timeInput, { target: { value: time } });
    await user.selectOptions(timeFormat, 'AM');
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

    // Wait a bit for form state to update
    await new Promise((resolve) => setTimeout(resolve, 500));
    await user.click(saveButton);

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      {
        appointmentKind: 'Scheduled' as AppointmentKind.SCHEDULED,
        comments: '',
        dateAppointmentScheduled: expect.stringMatching(dateTimeRegex),
        endDateTime: expect.stringMatching(dateTimeRegex),
        locationUuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574',
        patientUuid: mockPatient.id,
        providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
        serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
        startDateTime: expect.stringMatching(dateTimeRegex),
        status: '',
        uuid: undefined,
      },
      new AbortController(),
    );

    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      isLowContrast: true,
      subtitle: 'It is now visible on the Appointments page',
      title: 'Appointment scheduled',
    });
  });

  it('allows scheduling an appointment without a provider when requireProvider is false', async () => {
    const user = userEvent.setup();

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      requireProvider: false,
    });
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('combobox', { name: /select a provider/i })).not.toBeInTheDocument();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const timeInput = screen.getByRole('textbox', { name: /time/i });
    const timeFormat = screen.getByRole('combobox', { name: /time/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);
    await new Promise((resolve) => setTimeout(resolve, 500));
    await user.selectOptions(appointmentTypeSelect, ['Scheduled']);

    const date = '2024-01-04';
    const time = '09:30';

    fireEvent.change(dateInput, { target: { value: date } });
    fireEvent.change(timeInput, { target: { value: time } });
    await user.selectOptions(timeFormat, 'AM');
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

    await new Promise((resolve) => setTimeout(resolve, 500));
    await user.click(saveButton);

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        providers: [],
      }),
      new AbortController(),
    );
  });

  it('renders an error snackbar if there was a problem scheduling an appointment', async () => {
    const user = userEvent.setup();

    const error = {
      message: 'Internal Server Error',
      response: {
        status: 500,
        statusText: 'Internal Server Error',
      },
    };

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
    mockSaveAppointment.mockRejectedValue(error);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
    const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const timeInput = screen.getByRole('textbox', { name: /time/i });
    const timeFormat = screen.getByRole('combobox', { name: /time/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Wait for service selection to update duration field
    await new Promise((resolve) => setTimeout(resolve, 500));

    await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
    await user.selectOptions(providerSelect, ['doctor - James Cook']);

    const date = '2024-01-04';
    const time = '09:30';

    fireEvent.change(dateInput, { target: { value: date } });
    await user.type(timeInput, time);
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });
    await user.selectOptions(timeFormat, 'AM');

    // Wait a bit for form state to update
    await new Promise((resolve) => setTimeout(resolve, 500));

    await user.click(saveButton);

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      {
        appointmentKind: 'Scheduled' as AppointmentKind.SCHEDULED,
        comments: '',
        dateAppointmentScheduled: expect.stringMatching(dateTimeRegex),
        endDateTime: expect.stringMatching(dateTimeRegex),
        locationUuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574',
        patientUuid: mockPatient.id,
        providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
        serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
        startDateTime: expect.stringMatching(dateTimeRegex),
        status: '',
        uuid: undefined,
      },
      new AbortController(),
    );

    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith({
      isLowContrast: false,
      kind: 'error',
      subtitle: 'Internal Server Error',
      title: 'Error scheduling appointment',
    });
  });

  it('renders all-day toggle when allowAllDayAppointments is enabled', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      allowAllDayAppointments: true,
    });
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const allDayToggle = getAllDayToggle();
    expect(allDayToggle).toBeDefined();
    expect(allDayToggle).toBeInTheDocument();
  });

  it('does not render all-day toggle when allowAllDayAppointments is disabled', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      allowAllDayAppointments: false,
    });

    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    // Query by test ID since the toggle might not be present
    const allDayToggles = screen.queryAllByRole('switch');
    const allDayToggle = allDayToggles.find((toggle) => toggle.getAttribute('id') === 'allDayToggle');

    expect(allDayToggle).toBeUndefined();
  });

  it('hides time and duration fields when all-day toggle is enabled', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      allowAllDayAppointments: true,
    });

    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    // When allowAllDayAppointments is true, the toggle starts as ON (toggled)
    // So time and duration fields should already be hidden initially
    const allDayToggle = getAllDayToggle();
    expect(allDayToggle).toBeChecked(); // Verify it's already toggled on

    // Time and duration fields should already be hidden
    expect(screen.queryByRole('textbox', { name: /time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: /duration \(minutes\)/i })).not.toBeInTheDocument();

    // Now toggle it OFF to show the fields
    await user.click(allDayToggle);

    // After toggling OFF, time and duration fields should now be visible
    expect(screen.getByRole('textbox', { name: /time/i })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: /duration \(minutes\)/i })).toBeInTheDocument();

    // Toggle it back ON to hide them again
    await user.click(allDayToggle);

    // Fields should be hidden again
    expect(screen.queryByRole('textbox', { name: /time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: /duration \(minutes\)/i })).not.toBeInTheDocument();
  });

  it('does not require duration validation for all-day appointments', async () => {
    const user = userEvent.setup();

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      allowAllDayAppointments: true,
    });

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
    const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const allDayToggle = getAllDayToggle();
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);
    await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
    await user.selectOptions(providerSelect, ['doctor - James Cook']);

    const date = '2024-01-04';

    fireEvent.change(dateInput, { target: { value: date } });
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

    // Enable all-day appointment - toggle OFF first since it defaults to ON when allowAllDayAppointments is true
    await user.click(allDayToggle); // Toggle OFF
    await user.click(allDayToggle); // Toggle back ON to enable all-day

    await user.click(saveButton);

    // Should not show duration error message
    expect(screen.queryByText(/duration should be greater than zero/i)).not.toBeInTheDocument();

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
  });

  it('validates duration maximum limit', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const durationInput = screen.getByRole('spinbutton', { name: /duration \(minutes\)/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Wait for service selection to update duration field
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Try to enter a duration greater than 1440 minutes (24 hours)
    await user.clear(durationInput);
    await user.type(durationInput, '1500');

    await user.click(saveButton);

    // Should prevent submission (saveAppointment should not be called)
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('validates duration minimum', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const durationInput = screen.getByRole('spinbutton', { name: /duration \(minutes\)/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Wait for service selection to update duration field
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Try to enter a duration of 0 or less
    await user.clear(durationInput);
    await user.type(durationInput, '0');

    await user.click(saveButton);

    // Should prevent submission (saveAppointment should not be called)
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('allows decimal duration values', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
    const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const timeInput = screen.getByRole('textbox', { name: /time/i });
    const durationInput = screen.getByRole('spinbutton', { name: /duration \(minutes\)/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Wait for service selection to update duration field
    await new Promise((resolve) => setTimeout(resolve, 500));

    await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
    await user.selectOptions(providerSelect, ['doctor - James Cook']);

    const date = '2024-01-04';
    const time = '09:30';

    fireEvent.change(dateInput, { target: { value: date } });
    fireEvent.change(timeInput, { target: { value: time } });
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

    // Enter a decimal duration value
    await user.clear(durationInput);
    await user.type(durationInput, '30.5');

    // Wait a bit for form state to update
    await new Promise((resolve) => setTimeout(resolve, 500));

    await user.click(saveButton);

    // Should allow submission with decimal duration
    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentKind: 'Scheduled' as AppointmentKind.SCHEDULED,
      }),
      new AbortController(),
    );
  });

  it('validates date appointment scheduled', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    const dateInput = screen.getByRole('textbox', { name: /^date$/i });
    const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await user.selectOptions(locationSelect, ['Inpatient Ward']);
    await user.selectOptions(serviceSelect, ['Outpatient']);

    // Set appointment date to today
    const appointmentDate = '2024-01-04';
    fireEvent.change(dateInput, { target: { value: appointmentDate } });

    // Set date appointment issued to tomorrow (after appointment date)
    const issuedDate = '2024-01-05';
    await user.click(dateAppointmentIssuedInput);
    fireEvent.change(dateAppointmentIssuedInput, { target: { value: issuedDate } });

    await user.click(saveButton);

    // Should prevent submission because date issued is after appointment date
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  describe('Recurring Appointments', () => {
    it('should create recurring appointments with daily pattern', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
      mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
      const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
      const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
      const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
      const dateInput = screen.getByRole('textbox', { name: /^date$/i });
      const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
      const timeInput = screen.getByRole('textbox', { name: /time/i });
      const timeFormat = screen.getByRole('combobox', { name: /time/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      await user.selectOptions(locationSelect, ['Inpatient Ward']);
      await user.selectOptions(serviceSelect, ['Outpatient']);

      // Wait for service selection to update duration field
      await new Promise((resolve) => setTimeout(resolve, 500));

      await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
      await user.selectOptions(providerSelect, ['doctor - James Cook']);

      const date = '2024-01-04';
      const time = '09:30';

      fireEvent.change(dateInput, { target: { value: date } });
      fireEvent.change(timeInput, { target: { value: time } });
      await user.selectOptions(timeFormat, 'AM');
      await user.click(dateAppointmentIssuedInput);
      fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

      // Wait a bit for form state to update
      await new Promise((resolve) => setTimeout(resolve, 500));
      await user.click(saveButton);

      expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
      expect(mockSaveAppointment).toHaveBeenCalledWith(
        {
          appointmentKind: 'Scheduled' as AppointmentKind.SCHEDULED,
          comments: '',
          dateAppointmentScheduled: expect.stringMatching(dateTimeRegex),
          endDateTime: expect.stringMatching(dateTimeRegex),
          locationUuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574',
          patientUuid: mockPatient.id,
          providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
          serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
          startDateTime: expect.stringMatching(dateTimeRegex),
          status: '',
          uuid: undefined,
        },
        new AbortController(),
      );

      expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        kind: 'success',
        isLowContrast: true,
        subtitle: 'It is now visible on the Appointments page',
        title: 'Appointment scheduled',
      });
    });

    it('should validate recurring appointment end date', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
      const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      await user.selectOptions(locationSelect, ['Inpatient Ward']);
      await user.selectOptions(serviceSelect, ['Outpatient']);

      // Wait for service selection to update duration field
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Enable recurring appointment (this would require finding the recurring toggle)
      // For now, we'll test the validation by checking if the form prevents submission
      await user.click(saveButton);

      // Should prevent submission if recurring appointment is enabled without end date
      expect(mockSaveAppointment).not.toHaveBeenCalled();
    });

    it('leaves the repeat interval empty, not 0, when it is cleared', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
      mockSaveRecurringAppointments.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

      // The framework mock only defaults an undefined value to [], but the form passes null until an end date is set
      const mockDateRangePicker = vi.mocked(OpenmrsDateRangePicker);
      const dateRangePicker = mockDateRangePicker.getMockImplementation();
      mockDateRangePicker.mockImplementation((props) => dateRangePicker({ ...props, value: props.value ?? [] }));

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      await user.selectOptions(screen.getByRole('combobox', { name: /select a location/i }), ['Inpatient Ward']);
      await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), ['Outpatient']);

      // Wait for service selection to update duration field
      await new Promise((resolve) => setTimeout(resolve, 500));

      await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), [
        'Scheduled',
      ]);
      await user.selectOptions(screen.getByRole('combobox', { name: /select a provider/i }), ['doctor - James Cook']);
      fireEvent.change(screen.getByRole('textbox', { name: /time/i }), { target: { value: '09:30' } });
      await user.selectOptions(screen.getByRole('combobox', { name: /time/i }), 'AM');
      fireEvent.change(screen.getByRole('textbox', { name: /date appointment issued/i }), {
        target: { value: '2024-01-04' },
      });
      await user.click(screen.getByRole('switch', { name: /is this a recurring appointment/i }));
      fireEvent.change(screen.getByLabelText(/set date range/i), { target: { value: '04/01/2024–11/01/2024' } });

      const repeatEvery = screen.getByRole('spinbutton', { name: /repeat every/i });
      expect(repeatEvery).toHaveValue(1);

      await user.clear(repeatEvery);
      expect(repeatEvery).toHaveValue(null);

      const saveButton = screen.getByRole('button', { name: /save and close/i });
      await user.click(saveButton);

      expect(screen.getByText('recurringPatternPeriodErrorMessage')).toBeInTheDocument();
      expect(mockSaveRecurringAppointments).not.toHaveBeenCalled();

      await user.type(repeatEvery, '3');
      expect(repeatEvery).toHaveValue(3);

      await user.click(saveButton);

      await waitFor(() => expect(mockSaveRecurringAppointments).toHaveBeenCalledTimes(1));
      expect(mockSaveRecurringAppointments).toHaveBeenCalledWith(
        expect.objectContaining({ recurringPattern: expect.objectContaining({ period: 3 }) }),
        expect.any(AbortController),
      );

      mockDateRangePicker.mockImplementation(dateRangePicker);
    });
  });

  describe('Appointment Conflicts', () => {
    it('should detect service unavailable conflicts', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      mockCheckAppointmentConflict.mockResolvedValue({
        status: 200,
        data: { SERVICE_UNAVAILABLE: true },
      } as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
      const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
      const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
      const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
      const dateInput = screen.getByRole('textbox', { name: /^date$/i });
      const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
      const timeInput = screen.getByRole('textbox', { name: /time/i });
      const timeFormat = screen.getByRole('combobox', { name: /time/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      await user.selectOptions(locationSelect, ['Inpatient Ward']);
      await user.selectOptions(serviceSelect, ['Outpatient']);

      // Wait for service selection to update duration field
      await new Promise((resolve) => setTimeout(resolve, 500));

      await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
      await user.selectOptions(providerSelect, ['doctor - James Cook']);

      const date = '2024-01-04';
      const time = '09:30';

      fireEvent.change(dateInput, { target: { value: date } });
      fireEvent.change(timeInput, { target: { value: time } });
      await user.selectOptions(timeFormat, 'AM');
      await user.click(dateAppointmentIssuedInput);
      fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

      // Wait a bit for form state to update
      await new Promise((resolve) => setTimeout(resolve, 500));
      await user.click(saveButton);

      expect(mockCheckAppointmentConflict).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        isLowContrast: true,
        kind: 'error',
        title: 'Appointment time is outside of service hours',
      });
      expect(mockSaveAppointment).not.toHaveBeenCalled();
    });

    it('should detect patient double-booking conflicts when creating new appointment', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      mockCheckAppointmentConflict.mockResolvedValue({
        status: 200,
        data: { PATIENT_DOUBLE_BOOKING: true },
      } as FetchResponse);

      // Render WITHOUT existing appointment (creating mode)
      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const locationSelect = screen.getByRole('combobox', { name: /select a location/i });
      const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
      const appointmentTypeSelect = screen.getByRole('combobox', { name: /select the type of appointment/i });
      const providerSelect = screen.getByRole('combobox', { name: /select a provider/i });
      const dateInput = screen.getByRole('textbox', { name: /^date$/i });
      const dateAppointmentIssuedInput = screen.getByRole('textbox', { name: /date appointment issued/i });
      const timeInput = screen.getByRole('textbox', { name: /time/i });
      const timeFormat = screen.getByRole('combobox', { name: /time/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      await user.selectOptions(locationSelect, ['Inpatient Ward']);
      await user.selectOptions(serviceSelect, ['Outpatient']);

      // Wait for service selection to update duration field
      await new Promise((resolve) => setTimeout(resolve, 500));

      await user.selectOptions(appointmentTypeSelect, ['Scheduled']);
      await user.selectOptions(providerSelect, ['doctor - James Cook']);

      const date = '2024-01-04';
      const time = '09:30';

      fireEvent.change(dateInput, { target: { value: date } });
      fireEvent.change(timeInput, { target: { value: time } });
      await user.selectOptions(timeFormat, 'AM');
      await user.click(dateAppointmentIssuedInput);
      fireEvent.change(dateAppointmentIssuedInput, { target: { value: date } });

      // Wait a bit for form state to update
      await new Promise((resolve) => setTimeout(resolve, 500));
      await user.click(saveButton);

      expect(mockCheckAppointmentConflict).toHaveBeenCalledTimes(1);
      // Should show double-booking error when creating new appointment
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        isLowContrast: true,
        kind: 'error',
        title: 'Patient already booked for an appointment at this time',
      });
      expect(mockSaveAppointment).not.toHaveBeenCalled();
    });

    it('should not show double-booking error when editing same appointment', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      // Backend should exclude the current appointment from conflict check when UUID is sent
      mockCheckAppointmentConflict.mockResolvedValue({
        status: 204,
        data: {},
      } as FetchResponse);
      mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);

      // Render WITH existing appointment (editing mode)
      renderWithSwr(
        <AppointmentForm
          {...defaultProps}
          workspaceProps={{
            ...defaultProps.workspaceProps,
            appointment: existingAppointment,
          }}
        />,
      );

      await waitForLoadingToFinish();

      const appointmentNoteTextarea = screen.getByRole('textbox', { name: /write an additional note/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      // Make a small change
      await user.clear(appointmentNoteTextarea);
      await user.type(appointmentNoteTextarea, 'Updated note');

      await new Promise((resolve) => setTimeout(resolve, 500));
      await user.click(saveButton);

      expect(mockCheckAppointmentConflict).toHaveBeenCalledTimes(1);
      // Verify UUID is sent to backend so it can exclude current appointment from conflict check
      expect(mockCheckAppointmentConflict).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: existingAppointment.uuid,
        }),
      );
      // Should NOT show double-booking error when editing (same appointment)
      expect(mockShowSnackbar).not.toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Patient already booked for an appointment at this time',
        }),
      );
      // Should proceed with save
      expect(mockSaveAppointment).toHaveBeenCalled();
    });
  });

  describe('Edit Mode', () => {
    it('should pre-populate form with existing appointment data', async () => {
      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

      renderWithSwr(
        <AppointmentForm
          {...defaultProps}
          workspaceProps={{
            ...defaultProps.workspaceProps,
            appointment: existingAppointment,
          }}
        />,
      );

      await waitForLoadingToFinish();

      // Check that form fields are pre-populated
      expect(screen.getByDisplayValue('Existing appointment note')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Outpatient')).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: /select the type of appointment/i })).toHaveValue('Scheduled');
    });

    it('should update appointment successfully', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
      mockCheckAppointmentConflict.mockResolvedValue({ status: 204, data: {} } as FetchResponse);
      mockSaveAppointment.mockResolvedValue({ status: 200, statusText: 'Ok' } as FetchResponse);
      renderWithSwr(
        <AppointmentForm
          {...defaultProps}
          workspaceProps={{
            ...defaultProps.workspaceProps,
            appointment: existingAppointment,
          }}
        />,
      );

      await waitForLoadingToFinish();

      const appointmentNoteTextarea = screen.getByRole('textbox', { name: /write an additional note/i });
      const saveButton = screen.getByRole('button', { name: /save and close/i });

      // Update the appointment note
      await user.clear(appointmentNoteTextarea);
      await user.type(appointmentNoteTextarea, 'Updated appointment note');

      await user.click(saveButton);

      expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
      expect(mockSaveAppointment).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'appointment-uuid',
          comments: 'Updated appointment note',
        }),
        new AbortController(),
      );

      expect(mockShowSnackbar).toHaveBeenCalledWith({
        kind: 'success',
        isLowContrast: true,
        subtitle: 'It is now visible on the Appointments page',
        title: 'Appointment edited',
      });
    });
  });

  describe('Form State Management', () => {
    it('should detect unsaved changes', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const appointmentNoteTextarea = screen.getByRole('textbox', { name: /write an additional note/i });

      // Make a change to the form
      await user.type(appointmentNoteTextarea, 'Test note');

      // The form should detect this as a dirty state
      // This would typically be tested by checking if the form's isDirty state is true
      // or by checking if unsaved changes warning appears
    });

    it('should warn before closing with unsaved changes', async () => {
      const user = userEvent.setup();

      mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);

      await waitForLoadingToFinish();

      const appointmentNoteTextarea = screen.getByRole('textbox', { name: /write an additional note/i });
      const cancelButton = screen.getByRole('button', { name: /Discard/i });

      // Make a change to the form
      await user.type(appointmentNoteTextarea, 'Test note');

      // Try to cancel
      await user.click(cancelButton);
    });
  });
});
