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

describe('ScheduledAppointments server-side service filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSelectedDate.mockReturnValue('2026-06-09');
  });

  it('passes selected serviceUuids to useAppointmentList and forwards server-returned appointments directly to table and app context', () => {
    const serverAppointments = [
      { uuid: 'appt-1', service: { uuid: 'service-a' } },
      { uuid: 'appt-2', service: { uuid: 'service-b' } },
    ] as unknown as Array<Appointment>;

    mockUseAppointmentsStore.mockReturnValue({
      appointmentServiceTypes: ['service-a'],
    } as ReturnType<typeof useAppointmentsStore>);

    mockUseAppointmentList.mockReturnValue({
      appointmentList: serverAppointments,
      isLoading: false,
      error: undefined,
    } as ReturnType<typeof useAppointmentList>);

    render(<ScheduledAppointments />);

    expect(mockUseAppointmentList).toHaveBeenCalledWith('2026-06-09', {
      serviceUuids: ['service-a'],
    });
    expect(screen.getByTestId('appointments-table')).toHaveTextContent('appt-1,appt-2');
    expect(mockUseDefineAppContext).toHaveBeenCalledWith('appointments', {
      appointmentForSelectedDateFilteredByServiceTypes: serverAppointments,
      isLoading: false,
      error: undefined,
    });
  });
});
