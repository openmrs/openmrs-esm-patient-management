import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useDefineAppContext } from '@openmrs/esm-framework';
import { type Appointment } from '../../types';
import { useAppointmentsStore } from '../../store';
import { useSelectedDate } from '../../hooks/useSelectedDate';
import { useAppointmentList } from '../../hooks/useAppointmentList';
import ScheduledAppointments from './scheduled-appointments.component';

const mockUseAppointmentsStore = vi.mocked(useAppointmentsStore);
const mockUseSelectedDate = vi.mocked(useSelectedDate);
const mockUseAppointmentList = vi.mocked(useAppointmentList);
const mockUseDefineAppContext = vi.mocked(useDefineAppContext);

vi.mock('../../store', () => ({
  useAppointmentsStore: vi.fn(),
}));

vi.mock('../../hooks/useSelectedDate', () => ({
  useSelectedDate: vi.fn(),
}));

vi.mock('../../hooks/useAppointmentList', () => ({
  useAppointmentList: vi.fn(),
}));

vi.mock('../common-components/appointments-table.component', () => ({
  default: ({ appointments }: { appointments: Array<{ uuid: string }> }) => (
    <div data-testid="appointments-table">{appointments.map((a) => a.uuid).join(',')}</div>
  ),
}));

const allServiceAppointments = [
  { uuid: 'appt-1', service: { uuid: 'service-a' } },
  { uuid: 'appt-2', service: { uuid: 'service-b' } },
  { uuid: 'appt-3', service: { uuid: 'service-c' } },
] as unknown as Array<Appointment>;

describe('ScheduledAppointments server-side service filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSelectedDate.mockReturnValue('2026-06-09');
  });

  it('displays all returned appointments when no services are selected', () => {
    mockUseAppointmentsStore.mockReturnValue({
      appointmentServiceTypes: [],
    } as ReturnType<typeof useAppointmentsStore>);

    mockUseAppointmentList.mockReturnValue({
      appointmentList: allServiceAppointments,
      isLoading: false,
      error: undefined,
    } as ReturnType<typeof useAppointmentList>);

    render(<ScheduledAppointments />);

    expect(mockUseAppointmentList).toHaveBeenCalledWith('2026-06-09', {
      serviceUuids: [],
    });
    expect(screen.getByTestId('appointments-table')).toHaveTextContent('appt-1,appt-2,appt-3');
    expect(mockUseDefineAppContext).toHaveBeenCalledWith('appointments', {
      appointmentForSelectedDateFilteredByServiceTypes: allServiceAppointments,
      isLoading: false,
      error: undefined,
    });
  });

  it('passes the selected serviceUuids to useAppointmentList and forwards its result unchanged', () => {
    const serverAppointments = [allServiceAppointments[0], allServiceAppointments[1]] as unknown as Array<Appointment>;

    mockUseAppointmentsStore.mockReturnValue({
      appointmentServiceTypes: ['service-a', 'service-c'],
    } as ReturnType<typeof useAppointmentsStore>);

    mockUseAppointmentList.mockReturnValue({
      appointmentList: serverAppointments,
      isLoading: false,
      error: undefined,
    } as ReturnType<typeof useAppointmentList>);

    render(<ScheduledAppointments />);

    expect(mockUseAppointmentList).toHaveBeenCalledWith('2026-06-09', {
      serviceUuids: ['service-a', 'service-c'],
    });
    // The component must not filter again; this guards against the client filter coming back.
    expect(screen.getByTestId('appointments-table')).toHaveTextContent('appt-1,appt-2');
    expect(mockUseDefineAppContext).toHaveBeenCalledWith('appointments', {
      appointmentForSelectedDateFilteredByServiceTypes: serverAppointments,
      isLoading: false,
      error: undefined,
    });
  });

  it('restores all appointments when service selections are cleared', () => {
    mockUseAppointmentsStore.mockReturnValue({
      appointmentServiceTypes: ['service-a'],
    } as ReturnType<typeof useAppointmentsStore>);

    mockUseAppointmentList.mockImplementation(
      (_date, filters) =>
        ({
          appointmentList: filters?.serviceUuids?.length ? [allServiceAppointments[0]] : allServiceAppointments,
          isLoading: false,
          error: undefined,
        }) as ReturnType<typeof useAppointmentList>,
    );

    const { rerender } = render(<ScheduledAppointments />);
    expect(screen.getByTestId('appointments-table')).toHaveTextContent(/^appt-1$/);

    mockUseAppointmentsStore.mockReturnValue({
      appointmentServiceTypes: [],
    } as ReturnType<typeof useAppointmentsStore>);

    rerender(<ScheduledAppointments />);
    expect(screen.getByTestId('appointments-table')).toHaveTextContent('appt-1,appt-2,appt-3');
    expect(mockUseDefineAppContext).toHaveBeenLastCalledWith('appointments', {
      appointmentForSelectedDateFilteredByServiceTypes: allServiceAppointments,
      isLoading: false,
      error: undefined,
    });
  });
});
