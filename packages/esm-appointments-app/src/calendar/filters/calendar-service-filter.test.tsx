import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { useAppointmentServices } from '../../hooks/useAppointmentService';
import { type AppointmentService } from '../../types';
import CalendarServiceFilter from './calendar-service-filter.component';

vi.mock('../../hooks/useAppointmentService', () => ({
  useAppointmentServices: vi.fn(),
}));

const mockUseAppointmentServices = vi.mocked(useAppointmentServices);

const generalMedicine = {
  uuid: 'service-gen-med',
  name: 'General Medicine',
  color: '#73A947',
} as AppointmentService;
const laboratory = { uuid: 'service-lab', name: 'Laboratory', color: '#1990DC' } as AppointmentService;

describe('CalendarServiceFilter', () => {
  beforeEach(() => {
    mockUseAppointmentServices.mockReturnValue({
      serviceTypes: [generalMedicine, laboratory],
      isLoading: false,
      error: undefined,
    });
  });

  it('shows "All services" when no service filter is active', () => {
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /service/i })).toHaveTextContent('All services');
  });

  it('displays the selected service name when a service UUID is active', () => {
    render(<CalendarServiceFilter selectedServiceUuids={[laboratory.uuid]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /service/i })).toHaveTextContent('Laboratory');
    expect(screen.queryByText('All services')).not.toBeInTheDocument();
  });

  it('lists "All services" and every configured service with its swatch when opened', async () => {
    const user = userEvent.setup();
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /service/i }));

    expect(screen.getByRole('option', { name: /All services/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /General Medicine/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Laboratory/i })).toBeInTheDocument();
    expect(screen.getByTestId(`service-filter-swatch-${laboratory.uuid}`)).toHaveStyle({
      backgroundColor: '#1990DC',
    });
  });

  it('selects a service and clears back to empty list when "All services" is picked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /service/i }));
    await user.click(screen.getByRole('option', { name: /Laboratory/i }));

    expect(onChange).toHaveBeenLastCalledWith([laboratory.uuid]);

    rerender(<CalendarServiceFilter selectedServiceUuids={[laboratory.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /service/i }));
    await user.click(screen.getByRole('option', { name: /All services/i }));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('resolves a selected fallback service when it is missing from the service catalog', () => {
    mockUseAppointmentServices.mockReturnValue({
      serviceTypes: [generalMedicine],
      isLoading: false,
      error: undefined,
    });

    render(
      <CalendarServiceFilter
        selectedServiceUuids={['service-archived-lab']}
        onChange={vi.fn()}
        fallbackServices={[{ uuid: 'service-archived-lab', name: 'Archived Lab', color: '#925FA2' }]}
      />,
    );

    expect(screen.getByRole('combobox', { name: /service/i })).toHaveTextContent('Archived Lab');
  });

  it('keeps an explicit selected option instead of showing "All services" when a saved UUID is absent from catalog and fallback services', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    mockUseAppointmentServices.mockReturnValue({
      serviceTypes: [],
      isLoading: false,
      error: new Error('Network error'),
    });

    render(<CalendarServiceFilter selectedServiceUuids={['service-missing']} onChange={onChange} />);

    const dropdown = screen.getByRole('combobox', { name: /service/i });
    expect(dropdown).toHaveTextContent('Selected service');
    expect(screen.queryByText('All services')).not.toBeInTheDocument();

    await user.click(dropdown);
    await user.click(screen.getByRole('option', { name: /All services/i }));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('is disabled while services are loading with no options yet', () => {
    mockUseAppointmentServices.mockReturnValue({ serviceTypes: [], isLoading: true, error: undefined });

    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /service/i })).toBeDisabled();
  });
});
