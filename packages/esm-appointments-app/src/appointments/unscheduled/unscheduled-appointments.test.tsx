import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { type ConfigObject, configSchema } from '../../config-schema';
import { exportUnscheduledAppointmentsToSpreadsheet } from '../../helpers/excel';
import { getByTextWithMarkup } from 'tools';
import { useUnscheduledAppointments } from '../../hooks/useUnscheduledAppointments';
import UnscheduledAppointments from './unscheduled-appointments.component';

const mockExportUnscheduledAppointmentsToSpreadsheet = vi.mocked(exportUnscheduledAppointmentsToSpreadsheet);
const mockUseUnscheduledAppointments = vi.mocked(useUnscheduledAppointments);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);

vi.mock('../../helpers/excel', async () => {
  return {
    ...((await vi.importActual('../../helpers/excel')) as object),
    exportUnscheduledAppointmentsToSpreadsheet: vi.fn(),
  };
});

vi.mock('../../hooks/useUnscheduledAppointments', async () => {
  return {
    ...((await vi.importActual('../../hooks/useUnscheduledAppointments')) as object),
    useUnscheduledAppointments: vi.fn(),
  };
});

const mockUnscheduledAppointments = [
  {
    age: 20,
    dob: 1262304000,
    dateTime: new Date(),
    gender: 'M',
    identifier: '1234-56-78',
    name: 'Test Patient',
    phoneNumber: '123-456-7890',
    uuid: '1234',
  },
  {
    age: 30,
    dob: 1262304000,
    dateTime: new Date(),
    gender: 'F',
    identifier: '2345-67-89',
    name: 'Another Patient',
    phoneNumber: '',
    uuid: '5678',
  },
];

describe('UnscheduledAppointments', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      customPatientChartUrl: 'someUrl',
    });
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: mockUnscheduledAppointments,
      error: null,
    });
  });

  it('renders the component correctly', async () => {
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: mockUnscheduledAppointments,
      error: null,
    });

    render(<UnscheduledAppointments />);

    const header = screen.getByText('Unscheduled appointments 2');
    expect(header).toBeInTheDocument();

    const patientName = await screen.findByText('Test Patient');
    expect(patientName).toBeInTheDocument();
    expect(patientName).toHaveAttribute('href', 'someUrl');

    const identifier = screen.getByText('1234-56-78');
    expect(identifier).toBeInTheDocument();

    const gender = screen.getByText('Male');
    expect(gender).toBeInTheDocument();

    const phoneNumber = screen.getByText('123-456-7890');
    expect(phoneNumber).toBeInTheDocument();
  });

  it('allows the user to search for appointments', async () => {
    const user = userEvent.setup();

    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: mockUnscheduledAppointments,
      error: null,
    });

    render(<UnscheduledAppointments />);

    const searchInput = await screen.findByRole('searchbox');
    await user.type(searchInput, 'Another');

    const patientName = screen.getByText('Another Patient');
    expect(patientName).toBeInTheDocument();

    const identifier = screen.getByText('2345-67-89');
    expect(identifier).toBeInTheDocument();

    const gender = screen.getByText('Female');
    expect(gender).toBeInTheDocument();

    const phoneNumber = screen.getByText('--');
    expect(phoneNumber).toBeInTheDocument();
  });

  it('renders the translated gender for genders other than male and female', async () => {
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: [
        { ...mockUnscheduledAppointments[0], gender: 'O', name: 'Other Patient', uuid: 'other' },
        { ...mockUnscheduledAppointments[0], gender: 'U', name: 'Unknown Patient', uuid: 'unknown' },
      ],
      error: null,
    });

    render(<UnscheduledAppointments />);

    expect(await screen.findByText('Other')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.queryByText('Male')).not.toBeInTheDocument();
  });

  it('renders a placeholder when the patient has no identifier', async () => {
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: [{ ...mockUnscheduledAppointments[0], identifier: undefined }],
      error: null,
    });

    render(<UnscheduledAppointments />);

    expect(await screen.findByText('Test Patient')).toBeInTheDocument();
    expect(screen.getAllByText('--').length).toBeGreaterThan(0);
  });

  it('counts only the matching rows once the user searches', async () => {
    const user = userEvent.setup();

    render(<UnscheduledAppointments />);

    expect(await screen.findByText('Total 2')).toBeInTheDocument();

    await user.type(await screen.findByRole('searchbox'), 'Another');

    expect(await screen.findByText('Total 1')).toBeInTheDocument();
    expect(screen.getByText(/1–1 of 1 item/)).toBeInTheDocument();
  });

  it('does not strand the user on a page that the search has emptied', async () => {
    const user = userEvent.setup();

    // More than one page at the default page size of 25, so there is a page 2 to be stranded on.
    // usePagination clamps currentPage when the data shrinks; this guards the component against a
    // regression that reintroduces paginating over the unfiltered list.
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: Array.from({ length: 30 }, (_, i) => ({
        ...mockUnscheduledAppointments[0],
        name: `Patient ${i}`,
        identifier: `ID-${i}`,
        uuid: `uuid-${i}`,
      })),
      error: null,
    });

    render(<UnscheduledAppointments />);

    await user.click(await screen.findByRole('button', { name: /next page/i }));
    expect(await screen.findByText(/26–30 of 30 items/)).toBeInTheDocument();

    await user.type(await screen.findByRole('searchbox'), 'Patient 29');

    expect(await screen.findByText(/1–1 of 1 item/)).toBeInTheDocument();
    expect(screen.getByText('Patient 29')).toBeInTheDocument();
  });

  it('keeps the paginator usable when the search matches nothing', async () => {
    const user = userEvent.setup();

    render(<UnscheduledAppointments />);

    await user.type(await screen.findByRole('searchbox'), 'nobody-matches-this');

    expect(await screen.findByText('Total 0')).toBeInTheDocument();
    expect(screen.queryByText('Test Patient')).not.toBeInTheDocument();
  });

  it('allows the user to download a list of unscheduled appointments', async () => {
    const user = userEvent.setup();

    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: mockUnscheduledAppointments,
      error: null,
    });

    render(<UnscheduledAppointments />);
    const downloadButton = await screen.findByText('Download');
    expect(downloadButton).toBeInTheDocument();
    await user.click(downloadButton);
    expect(mockExportUnscheduledAppointmentsToSpreadsheet).toHaveBeenCalledWith(mockUnscheduledAppointments);
  });

  it('renders a message if there are no unscheduled appointments', async () => {
    mockUseUnscheduledAppointments.mockReturnValue({
      isLoading: false,
      data: [],
      error: null,
    });

    render(<UnscheduledAppointments />);
    expect(getByTextWithMarkup('There are no unscheduled appointments to display')).toBeInTheDocument();
  });
});
