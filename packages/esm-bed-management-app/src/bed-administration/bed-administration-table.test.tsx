import React from 'react';
import { vi, describe, it, expect, test, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { launchWorkspace2, showModal } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { useBedsGroupedByLocation } from '../summary/summary.resource';
import BedAdministrationTable from './bed-administration-table.component';

vi.mock('../summary/summary.resource', () => ({
  useBedsGroupedByLocation: vi.fn(),
}));

const mockUseBedsGroupedByLocation = vi.mocked(useBedsGroupedByLocation);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);

const mockMutateBeds = vi.fn();

const mockBeds = [
  [
    {
      id: 1,
      uuid: 'bed-uuid-1',
      bedNumber: 'BED-001',
      status: 'AVAILABLE' as const,
      row: 1,
      column: 1,
      location: { uuid: 'location-uuid-1', display: 'Ward A', name: 'Ward A' },
    },
    {
      id: 2,
      uuid: 'bed-uuid-2',
      bedNumber: 'BED-002',
      status: 'OCCUPIED' as const,
      row: 1,
      column: 2,
      location: { uuid: 'location-uuid-1', display: 'Ward A', name: 'Ward A' },
    },
  ],
  [
    {
      id: 3,
      uuid: 'bed-uuid-3',
      bedNumber: 'BED-003',
      status: 'AVAILABLE' as const,
      row: 2,
      column: 1,
      location: { uuid: 'location-uuid-2', display: 'Ward B', name: 'Ward B' },
    },
  ],
];

const defaultHookReturn = {
  bedsGroupedByLocation: mockBeds,
  isLoadingBedsGroupedByLocation: false,
  isValidatingBedsGroupedByLocation: false,
  mutateBedsGroupedByLocation: mockMutateBeds,
  errorFetchingBedsGroupedByLocation: null,
};

const wardProps = { locationUuid: 'location-uuid-1', locationName: 'Ward A' };

describe('BedAdministrationTable', () => {
  beforeEach(() => {
    mockUseBedsGroupedByLocation.mockReturnValue(defaultHookReturn);
    mockMutateBeds.mockClear();
  });

  it('renders table headers correctly', () => {
    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByRole('columnheader', { name: /bed id/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /location/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /occupancy status/i })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /allocated/i })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /actions/i })).toBeInTheDocument();
  });

  it('renders bed data in table rows', () => {
    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByRole('cell', { name: 'BED-001' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'BED-002' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'BED-003' })).toBeInTheDocument();
    expect(screen.getAllByRole('cell', { name: /ward a/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('cell', { name: /ward b/i })).toBeInTheDocument();
  });

  it('renders loading skeleton when data is loading', () => {
    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      bedsGroupedByLocation: [],
      isLoadingBedsGroupedByLocation: true,
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders error state when fetching beds fails', () => {
    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      bedsGroupedByLocation: [],
      errorFetchingBedsGroupedByLocation: new Error('Failed to fetch beds'),
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders empty state when no beds match the filter', async () => {
    const user = userEvent.setup();

    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      bedsGroupedByLocation: [
        [
          {
            id: 1,
            uuid: 'bed-uuid-1',
            bedNumber: 'BED-001',
            status: 'AVAILABLE' as const,
            row: 1,
            column: 1,
            location: { uuid: 'location-uuid-1', display: 'Ward A', name: 'Ward A' },
          },
        ],
      ],
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    const dropdown = screen.getByRole('combobox', { name: /filter by occupancy status/i });
    await user.click(dropdown);
    await user.click(within(screen.getByRole('listbox', { hidden: true })).getByText('Occupied'));

    expect(screen.getByText(/no data to display/i)).toBeInTheDocument();
  });

  it('filters beds by occupancy status', async () => {
    const user = userEvent.setup();

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    const dropdown = screen.getByRole('combobox', { name: /filter by occupancy status/i });
    await user.click(dropdown);
    await user.click(within(screen.getByRole('listbox', { hidden: true })).getByText('Occupied'));

    expect(screen.queryByRole('cell', { name: 'BED-001' })).not.toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'BED-002' })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'BED-003' })).not.toBeInTheDocument();
  });

  it('launches add bed workspace when "Add bed" button is clicked', async () => {
    const user = userEvent.setup();

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    const addBedButton = screen.getAllByRole('button', { name: /add bed/i })[0];
    await user.click(addBedButton);

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'bed-form-workspace',
      expect.objectContaining({ mutateBeds: mockMutateBeds }),
    );
  });

  it('launches edit bed workspace with bed data when edit button is clicked', async () => {
    const user = userEvent.setup();

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    const editButtons = screen.getAllByRole('button', { name: /edit bed/i });
    await user.click(editButtons[0]);

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'bed-form-workspace',
      expect.objectContaining({
        bed: expect.objectContaining({ bedNumber: 'BED-001' }),
        mutateBeds: mockMutateBeds,
      }),
    );
  });

  it('shows inline loading indicator while revalidating', () => {
    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      isValidatingBedsGroupedByLocation: true,
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByTitle(/loading/i)).toBeInTheDocument();
  });

  it('opens deletion confirmation for the selected available bed', async () => {
    const user = userEvent.setup();
    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    await user.click(screen.getAllByRole('button', { name: 'Delete bed' })[0]);

    expect(showModal).toHaveBeenCalledWith('delete-bed-modal', {
      bed: mockBeds[0][0],
      mutateBeds: mockMutateBeds,
      closeModal: expect.any(Function),
    });
  });

  it('disables deletion of occupied beds', () => {
    renderWithSwr(<BedAdministrationTable {...wardProps} />);
    expect(screen.getByRole('button', { name: 'Occupied beds cannot be deleted' })).toBeDisabled();
  });

  it('titles the table without a page header of its own', () => {
    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByRole('heading', { name: 'Beds' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('orders beds by bed number, treating digits as numbers', () => {
    const [firstBed] = mockBeds[0];
    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      bedsGroupedByLocation: [
        [
          { ...firstBed, id: 4, uuid: 'bed-uuid-4', bedNumber: 'B10' },
          { ...firstBed, id: 5, uuid: 'bed-uuid-5', bedNumber: 'B9' },
        ],
        [{ ...firstBed, id: 6, uuid: 'bed-uuid-6', bedNumber: 'B2' }],
      ],
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    const bedNumbers = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent);
    expect(bedNumbers).toEqual(['B2', 'B9', 'B10']);
  });

  //though only 3 beds are there in mock data and Carbon's Pagination will be disabled,but it will still be present in the DOM and the test checks toBeInTheDocument() so test passes
  it('renders pagination when beds are present', () => {
    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(screen.getByRole('button', { name: /next page/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous page/i })).toBeInTheDocument();
  });

  it('shows only beds for the given ward location', () => {
    mockUseBedsGroupedByLocation.mockReturnValue({
      ...defaultHookReturn,
      bedsGroupedByLocation: [mockBeds[0]],
    });

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    expect(mockUseBedsGroupedByLocation).toHaveBeenCalledWith('location-uuid-1', 'Ward A');
    expect(screen.getByRole('cell', { name: 'BED-001' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'BED-002' })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'BED-003' })).not.toBeInTheDocument();
  });

  it('refetches beds when the ward app reports a change to the ward', () => {
    const { rerender } = renderWithSwr(
      <BedAdministrationTable {...wardProps} admissionLocation={{ occupiedBeds: 0 }} />,
    );
    mockMutateBeds.mockClear();

    rerender(<BedAdministrationTable {...wardProps} admissionLocation={{ occupiedBeds: 1 }} />);

    expect(mockMutateBeds).toHaveBeenCalledTimes(1);
  });

  it('defaults the add bed location to the given ward location', async () => {
    const user = userEvent.setup();

    renderWithSwr(<BedAdministrationTable {...wardProps} />);

    await user.click(screen.getAllByRole('button', { name: /add bed/i })[0]);

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('bed-form-workspace', {
      mutateBeds: mockMutateBeds,
      defaultLocation: { uuid: 'location-uuid-1', display: 'Ward A' },
    });
  });
});
