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

const hivClinic = { uuid: 'service-hiv', name: 'HIV Clinic', color: '#4589ff' } as AppointmentService;
const outpatient = { uuid: 'service-outpatient', name: 'Outpatient' } as AppointmentService;

describe('CalendarServiceFilter', () => {
  beforeEach(() => {
    mockUseAppointmentServices.mockReturnValue({
      serviceTypes: [hivClinic, outpatient],
      isLoading: false,
      error: undefined,
    });
  });

  it('shows "All services" when nothing is selected', () => {
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /^service$/i })).toBeInTheDocument();
    expect(screen.getByText('All services')).toBeInTheDocument();
  });

  it('lists every service by name when opened', async () => {
    const user = userEvent.setup();
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /^service$/i }));

    expect(screen.getByRole('option', { name: /HIV Clinic/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Outpatient/i })).toBeInTheDocument();
  });

  it('shows each service with its calendar colour swatch', async () => {
    const user = userEvent.setup();
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /^service$/i }));

    expect(screen.getByTestId('service-filter-swatch-service-hiv')).toHaveStyle({ backgroundColor: '#4589ff' });
    expect(screen.getByTestId('service-filter-swatch-service-outpatient')).toHaveStyle({ backgroundColor: '#73A947' });
  });

  it('calls onChange with the selected service uuids', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^service$/i }));
    await user.click(screen.getByRole('option', { name: /HIV Clinic/i }));

    expect(onChange).toHaveBeenLastCalledWith([hivClinic.uuid]);
  });

  it('shows the number of selected services in the trigger label', () => {
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid, outpatient.uuid]} onChange={vi.fn()} />);

    expect(screen.getByText('2 services')).toBeInTheDocument();
    expect(screen.queryByText('All services')).not.toBeInTheDocument();
  });

  it('calls onChange with an empty list when the selection is cleared', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: /clear (all )?selected items?/i }));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('is disabled while the services are loading', () => {
    mockUseAppointmentServices.mockReturnValue({ serviceTypes: [], isLoading: true, error: undefined });

    render(<CalendarServiceFilter selectedServiceUuids={[]} onChange={vi.fn()} />);

    expect(screen.getByRole('combobox', { name: /^service$/i })).toBeDisabled();
  });

  it('shows pre-selected services as checked when the dropdown opens', async () => {
    const user = userEvent.setup();
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid]} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: /^service/i }));

    expect(screen.getByRole('option', { name: /HIV Clinic/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: /Outpatient/i })).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps the existing selection when a second service is added', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^service/i }));
    await user.click(screen.getByRole('option', { name: /Outpatient/i }));

    expect(onChange).toHaveBeenLastCalledWith([hivClinic.uuid, outpatient.uuid]);
  });

  it('leaves the other service selected when one of two is unticked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid, outpatient.uuid]} onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: /^service/i }));
    await user.click(screen.getByRole('option', { name: /HIV Clinic/i }));

    expect(onChange).toHaveBeenLastCalledWith([outpatient.uuid]);
  });

  it('drops selected uuids that are no longer in the service list once services have loaded', () => {
    const onChange = vi.fn();
    render(
      <CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid, 'retired-service-uuid']} onChange={onChange} />,
    );

    expect(onChange).toHaveBeenCalledWith([hivClinic.uuid]);
  });

  it('keeps the selection untouched when the service list fails to load', () => {
    mockUseAppointmentServices.mockReturnValue({ serviceTypes: [], isLoading: false, error: new Error('boom') });
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={[hivClinic.uuid]} onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears the selection when every saved uuid is stale', () => {
    const onChange = vi.fn();
    render(<CalendarServiceFilter selectedServiceUuids={['retired-service-uuid']} onChange={onChange} />);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
