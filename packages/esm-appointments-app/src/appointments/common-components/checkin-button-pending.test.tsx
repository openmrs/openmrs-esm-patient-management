import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig } from '@openmrs/esm-framework';
import { changeAppointmentStatus } from '../../patient-appointments/patient-appointments.resource';
import { type Appointment } from '../../types';
import CheckInButton from './checkin-button.component';

vi.mock('../../patient-appointments/patient-appointments.resource', () => ({
  changeAppointmentStatus: vi.fn(),
  getAppointmentStatus: vi.fn(),
}));

vi.mock('../../hooks/useMutateAppointments', () => ({
  useMutateAppointments: () => ({ mutateAppointments: vi.fn() }),
}));

const mockChangeStatus = vi.mocked(changeAppointmentStatus);
const appointment = { uuid: 'appointment-uuid', patient: { uuid: 'patient-uuid' } } as Appointment;

function setup() {
  render(<CheckInButton appointment={appointment} patientUuid="patient-uuid" hasActiveVisit mutateVisits={vi.fn()} />);
  return screen.getByRole('button', { name: /check in/i });
}

describe('CheckInButton while a check-in is running', () => {
  beforeEach(() => {
    mockChangeStatus.mockReset();
    vi.mocked(useConfig).mockReturnValue({ checkInButton: {} });
  });

  it('sends one request on a double click while the check-in is pending', async () => {
    let finishRequest: () => void;
    mockChangeStatus.mockReturnValue(
      new Promise((resolve) => {
        finishRequest = () => resolve({} as Awaited<ReturnType<typeof changeAppointmentStatus>>);
      }),
    );
    const button = setup();

    await userEvent.dblClick(button);

    expect(mockChangeStatus).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();

    await act(async () => finishRequest());

    expect(button).toBeDisabled();
  });

  it('can be clicked again after a failed check-in', async () => {
    mockChangeStatus.mockRejectedValue(new Error('Server error'));
    const button = setup();

    await userEvent.click(button);

    await waitFor(() => expect(button).toBeEnabled());
  });
});
