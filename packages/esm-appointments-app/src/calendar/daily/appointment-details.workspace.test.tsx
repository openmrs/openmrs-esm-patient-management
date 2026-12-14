import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { launchWorkspace2, usePatient } from '@openmrs/esm-framework';
import { mockPatient } from 'tools';
import { appointmentsFormWorkspace } from '../../constants';
import { AppointmentKind, AppointmentStatus, type Appointment } from '../../types';
import AppointmentDetailsWorkspace, { type AppointmentDetailsWorkspaceProps } from './appointment-details.workspace';

const mockUsePatient = vi.mocked(usePatient);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);

function createMockAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
    appointmentNumber: 'APT-0001',
    appointmentKind: AppointmentKind.SCHEDULED,
    comments: 'Patient requires follow-up lab review.',
    endDateTime: new Date('2026-06-09T09:30:00').getTime(),
    location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', name: 'Inpatient Ward' },
    patient: {
      identifier: '100GEJ',
      name: 'John Wilson',
      uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
      gender: 'M',
      age: 35,
    },
    provider: null as unknown as Appointment['provider'],
    providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', name: 'Dr. James Cook', response: 'ACCEPTED' }],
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
    dateAppointmentScheduled: new Date('2026-06-01T00:00:00').getTime(),
    status: AppointmentStatus.SCHEDULED,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
    ...overrides,
  };
}

function renderAppointmentDetailsWorkspace(
  workspaceProps: AppointmentDetailsWorkspaceProps = { appointment: createMockAppointment() },
  closeWorkspace = vi.fn().mockResolvedValue(true),
) {
  render(
    <AppointmentDetailsWorkspace
      workspaceProps={workspaceProps}
      windowProps={{}}
      groupProps={{}}
      workspaceName="appointment-details-workspace"
      windowName="appointments-window"
      isRootWorkspace={true}
      showActionMenu={false}
      closeWorkspace={closeWorkspace}
      launchChildWorkspace={vi.fn()}
    />,
  );

  return { closeWorkspace };
}

function expectDetailValue(labelPattern: RegExp, expectedValue: string | RegExp) {
  const definition = screen.getByRole('definition', { name: labelPattern });
  expect(definition).toHaveTextContent(expectedValue);
}

describe('AppointmentDetailsWorkspace', () => {
  beforeEach(() => {
    mockLaunchWorkspace2.mockClear();
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patientUuid: mockPatient.id,
      patient: {
        ...mockPatient,
        birthDate: '1991-06-15',
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all patient and appointment details accurately', () => {
    const appointment = createMockAppointment();
    renderAppointmentDetailsWorkspace({ appointment });

    expect(screen.getByRole('heading', { name: 'Appointment details' })).toBeInTheDocument();

    // Patient section
    expect(screen.getByText('John Wilson')).toBeInTheDocument();
    expectDetailValue(/^Gender$/i, 'Male');
    expectDetailValue(/^Age$/i, '35');
    expectDetailValue(/^Date of birth$/i, '15-Jun-1991');
    expectDetailValue(/^OpenMRS ID$/i, '100GEJ');

    // Appointment section
    expectDetailValue(/^Date and time$/i, /09-Jun-2026 · 09:00 AM – 09:30 AM/i);
    expectDetailValue(/^Provider$/i, 'Dr. James Cook');
    expectDetailValue(/^Location$/i, 'Inpatient Ward');
    expectDetailValue(/^Service$/i, 'Outpatient');
    expectDetailValue(/^Appointment type$/i, 'Scheduled');
    expectDetailValue(/^Recurring Appointment$/i, 'No');
    expectDetailValue(/^Status$/i, 'Scheduled');
    expectDetailValue(/^Date issued$/i, '01-Jun-2026');
    expectDetailValue(/^Note$/i, 'Patient requires follow-up lab review.');
  });

  it('displays Yes for recurring appointments, WalkIn type, and non-cancelled provider names', () => {
    const appointment = createMockAppointment({
      appointmentKind: AppointmentKind.WALKIN,
      recurring: true,
      providers: [
        { uuid: 'prov-cancelled', name: 'Dr. Former One', response: 'CANCELLED' },
        { uuid: 'prov-1', name: 'Dr. Jane Roe' },
      ],
      status: AppointmentStatus.CHECKEDIN,
    });

    renderAppointmentDetailsWorkspace({ appointment });

    expectDetailValue(/^Provider$/i, 'Dr. Jane Roe');
    expectDetailValue(/^Appointment type$/i, 'WalkIn');
    expectDetailValue(/^Recurring Appointment$/i, 'Yes');
    expectDetailValue(/^Status$/i, 'CheckedIn');
  });

  it('renders -- for Provider when all providers have CANCELLED response', () => {
    const appointment = createMockAppointment({
      providers: [
        { uuid: 'prov-cancelled-1', name: 'Dr. Former One', response: 'CANCELLED' },
        { uuid: 'prov-cancelled-2', name: 'Dr. Former Two', response: 'CANCELLED' },
      ],
    });

    renderAppointmentDetailsWorkspace({ appointment });

    expectDetailValue(/^Provider$/i, '--');
  });

  it.each([
    { label: 'full ISO timestamp', birthDate: '1990-05-15T00:00:00.000+0000', expected: '15-May-1990' },
    { label: 'date-only string', birthDate: '1990-05-15', expected: '15-May-1990' },
    { label: 'year-month partial date', birthDate: '1990-05', expected: 'May 1990' },
    { label: 'year-only partial date', birthDate: '1990', expected: '1990' },
  ])('formats $label birth date via formatPartialDate', ({ birthDate, expected }) => {
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patientUuid: mockPatient.id,
      patient: {
        ...mockPatient,
        birthDate,
      },
    });

    renderAppointmentDetailsWorkspace({ appointment: createMockAppointment() });
    expectDetailValue(/^Date of birth$/i, expected);
  });

  it('handles UTC-boundary birth dates accurately', () => {
    const originalTz = process.env.TZ;
    process.env.TZ = 'America/New_York';

    try {
      mockUsePatient.mockReturnValue({
        error: null,
        isLoading: false,
        patientUuid: mockPatient.id,
        patient: {
          ...mockPatient,
          birthDate: '2020-03-22',
        },
      });

      renderAppointmentDetailsWorkspace({ appointment: createMockAppointment() });
      expectDetailValue(/^Date of birth$/i, '22-Mar-2020');
    } finally {
      process.env.TZ = originalTz;
    }
  });

  it('handles missing optional details cleanly without blank labels, undefined, or null', () => {
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patientUuid: null,
      patient: null,
    });

    const sparseAppointment = createMockAppointment({
      comments: '',
      provider: null as unknown as Appointment['provider'],
      providers: [],
      location: null as unknown as Appointment['location'],
      service: null as unknown as Appointment['service'],
      appointmentKind: undefined as unknown as AppointmentKind,
      recurring: undefined as unknown as boolean,
      status: undefined as unknown as AppointmentStatus,
      dateAppointmentScheduled: null,
      startDateTime: null,
      endDateTime: null,
      patient: {
        uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
        name: 'John Wilson',
        identifier: '',
        gender: undefined,
        age: undefined,
      },
    });

    renderAppointmentDetailsWorkspace({ appointment: sparseAppointment });

    expectDetailValue(/^Gender$/i, '--');
    expectDetailValue(/^Age$/i, '--');
    expectDetailValue(/^Date of birth$/i, '--');
    expectDetailValue(/^OpenMRS ID$/i, '--');
    expectDetailValue(/^Date and time$/i, '--');
    expectDetailValue(/^Provider$/i, '--');
    expectDetailValue(/^Location$/i, '--');
    expectDetailValue(/^Service$/i, '--');
    expectDetailValue(/^Appointment type$/i, '--');
    expectDetailValue(/^Recurring Appointment$/i, '--');
    expectDetailValue(/^Status$/i, '--');
    expectDetailValue(/^Date issued$/i, '--');
    expectDetailValue(/^Note$/i, '--');

    expect(screen.queryByText(/undefined|null|Invalid Date/i)).not.toBeInTheDocument();
  });

  it('closes the side panel when Close is clicked', async () => {
    const user = userEvent.setup();
    const { closeWorkspace } = renderAppointmentDetailsWorkspace();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(closeWorkspace).toHaveBeenCalledTimes(1);
    expect(closeWorkspace).toHaveBeenCalledWith({ closeWindow: true });
  });

  it('launches the edit appointment form workspace pre-filled with the appointment payload', async () => {
    const user = userEvent.setup();
    const appointment = createMockAppointment();
    renderAppointmentDetailsWorkspace({ appointment });

    await user.click(screen.getByRole('button', { name: 'Edit appointment' }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(1);
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(appointmentsFormWorkspace, {
      appointment,
      patientUuid: appointment.patient.uuid,
    });
  });

  it('renders an empty state and closes cleanly when appointment prop is missing', async () => {
    const user = userEvent.setup();
    const { closeWorkspace } = renderAppointmentDetailsWorkspace({});

    expect(screen.getByText('No appointment details available')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(closeWorkspace).toHaveBeenCalledWith({ closeWindow: true });
  });
});
