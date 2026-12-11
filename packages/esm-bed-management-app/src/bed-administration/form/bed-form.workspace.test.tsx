/**
 * @vitest-environment jsdom
 *
 * The form-submit flow under test does not fire its callback under happy-dom
 * (likely a DOM-event-dispatch divergence). Run this file under jsdom.
 */
import React from 'react';
import { vi, describe, it, expect, test, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FetchResponse, showSnackbar, useSession, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import {
  type BedFormWorkspaceConfig,
  type Location as BedLocation,
  type BedWorkspaceData,
  type BedType,
  type BedTagData,
} from '../../types';
import { useBedTags, useLocationsWithAdmissionTag } from '../../summary/summary.resource';
import { editBed, saveBed, useBedType, useBedTagMappings, type BedForm } from './bed-form.resource';
import BedFormWorkspace from './bed-form.workspace';

vi.mock('./bed-form.resource', () => ({
  saveBed: vi.fn(),
  editBed: vi.fn(),
  useBedType: vi.fn(),
  useBedTagMappings: vi.fn(),
}));

vi.mock('../../summary/summary.resource', () => ({
  useBedTags: vi.fn(),
  useLocationsWithAdmissionTag: vi.fn(),
}));

const mockUseSession = vi.mocked(useSession);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseBedTags = vi.mocked(useBedTags);
const mockUseLocationsWithAdmissionTag = vi.mocked(useLocationsWithAdmissionTag);
const mockUseBedType = vi.mocked(useBedType);
const mockUseBedTagMappings = vi.mocked(useBedTagMappings);
const mockSaveBed = vi.mocked(saveBed);
const mockEditBed = vi.mocked(editBed);

const mockCloseWorkspace = vi.fn().mockResolvedValue(true);
const mockMutateBeds = vi.fn();

const createMockFetchResponse = <T,>(data: T): FetchResponse<T> => {
  const response: Partial<FetchResponse<T>> = {
    data,
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: new Headers(),
    redirected: false,
    type: 'basic',
    url: '',
  };

  response.clone = () => response as FetchResponse<T>;

  return response as FetchResponse<T>;
};

const mockFetchResponseBedData: BedForm = {
  uuid: 'new-bed-uuid',
  bedNumber: 'BED-001',
  bedType: 'Standard',
  row: 1,
  column: 1,
  status: 'AVAILABLE',
  locationUuid: 'location-uuid-123',
};

const mockBedData: BedWorkspaceData = {
  uuid: 'bed-uuid-123',
  bedNumber: 'BED-001',
  status: 'AVAILABLE',
  row: 1,
  column: 1,
  bedType: { name: 'Standard' },
  location: { display: 'Ward A', uuid: 'location-uuid-123' },
  bedTags: [{ uuid: 'tag-uuid-1', name: 'ICU' }],
};

const createMockLocation = (overrides: Partial<BedLocation> = {}): BedLocation => ({
  uuid: 'location-uuid-default',
  display: 'Default Ward',
  name: 'Default Ward',
  description: null,
  address1: null,
  address2: null,
  cityVillage: null,
  stateProvince: null,
  country: null,
  postalCode: null,
  latitude: null,
  longitude: null,
  countyDistrict: null,
  address3: null,
  address4: null,
  address5: null,
  address6: null,
  tags: [],
  parentLocation: undefined as unknown as BedLocation, // or null if you relax the type later
  childLocations: [],
  retired: false,
  auditInfo: {
    creator: {
      uuid: 'creator-uuid',
      display: 'Creator',
      links: [],
    },
    dateCreated: '2024-01-01T00:00:00.000Z',
    changedBy: null,
    dateChanged: null,
  },
  address7: null,
  address8: null,
  address9: null,
  address10: null,
  address11: null,
  address12: null,
  address13: null,
  address14: null,
  address15: null,
  links: [],
  resourceVersion: '1.0',
  beds: [],
  ...overrides,
});

const mockLocations: BedLocation[] = [
  createMockLocation({ uuid: 'location-uuid-123', display: 'Ward A', name: 'Ward A' }),
  createMockLocation({ uuid: 'location-uuid-456', display: 'Ward B', name: 'Ward B' }),
];

const mockBedTypes: BedType[] = [
  {
    uuid: 'bed-type-uuid-1',
    name: 'Standard',
    displayName: 'Standard',
    description: '',
    resourceVersion: '1.0',
  },
  {
    uuid: 'bed-type-uuid-2',
    name: 'ICU',
    displayName: 'ICU',
    description: '',
    resourceVersion: '1.0',
  },
];

const mockBedTags: Pick<BedTagData, 'uuid' | 'name'>[] = [
  { name: 'ICU', uuid: 'tag-uuid-1' },
  { name: 'Emergency', uuid: 'tag-uuid-2' },
];

// Helper to create complete workspace props
const createWorkspaceProps = (config: BedFormWorkspaceConfig): Workspace2DefinitionProps<BedFormWorkspaceConfig> => ({
  workspaceProps: config,
  closeWorkspace: mockCloseWorkspace,
  launchChildWorkspace: vi.fn(),
  windowProps: null,
  groupProps: null,
  workspaceName: 'bed-form-workspace',
  windowName: 'bed-management-window',
  isRootWorkspace: true,
  showActionMenu: true,
});

// Helper to render workspace with default config
const renderBedFormWorkspace = (config: Partial<BedFormWorkspaceConfig> = {}) => {
  const fullConfig = { mutateBeds: mockMutateBeds, ...config };
  return renderWithSwr(<BedFormWorkspace {...createWorkspaceProps(fullConfig)} />);
};

// Helper to fill out bed form with valid data
const fillBedForm = async (user: ReturnType<typeof userEvent.setup>, bedNumber: string, bedType = 'Standard') => {
  const bedNumberInput = screen.getByLabelText(/bed number/i);
  await user.type(bedNumberInput, bedNumber);

  const bedTypeSelect = screen.getByLabelText(/bed type/i);
  await user.selectOptions(bedTypeSelect, bedType);
};

// Helper to submit form
const submitForm = async (user: ReturnType<typeof userEvent.setup>) => {
  const saveButton = screen.getByRole('button', { name: /save/i });
  await user.click(saveButton);
};

describe('BedFormWorkspace', () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue({
      authenticated: true,
      sessionId: 'test-session',
      sessionLocation: { uuid: 'location-uuid-123', display: 'Ward A' },
      currentProvider: { uuid: 'provider-uuid', identifier: 'provider-1' },
    } as ReturnType<typeof useSession>);

    mockUseLocationsWithAdmissionTag.mockReturnValue({
      admissionLocations: mockLocations,
      errorLoadingAdmissionLocations: undefined,
      isLoadingAdmissionLocations: false,
      isValidatingAdmissionLocations: false,
      mutateAdmissionLocations: vi.fn(),
    });

    mockUseBedType.mockReturnValue({
      bedTypes: mockBedTypes,
      isLoading: false,
      error: null,
    });

    mockUseBedTags.mockReturnValue({
      bedTags: mockBedTags,
      errorLoadingBedTags: undefined,
      isLoadingBedTags: false,
      isValidatingBedTags: false,
      mutateBedTags: vi.fn(),
    });

    mockUseBedTagMappings.mockReturnValue({
      bedTagMappings: [],
      isLoading: false,
      error: null,
    });
  });

  it('renders the add bed form correctly', () => {
    renderBedFormWorkspace();

    expect(screen.getByLabelText(/bed number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/bed row/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/bed column/i)).toBeInTheDocument();
    expect(screen.getByText(/location/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/occupancy status/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/bed type/i)).toBeInTheDocument();
  });

  it('renders the edit bed form with pre-filled values', () => {
    renderBedFormWorkspace({ bed: mockBedData });

    expect(screen.getByDisplayValue('BED-001')).toBeInTheDocument();
  });

  it('calls closeWorkspace when cancel is clicked', async () => {
    const user = userEvent.setup();
    renderBedFormWorkspace();

    const cancelButton = screen.getByRole('button', { name: /cancel/i });
    await user.click(cancelButton);

    expect(mockCloseWorkspace).toHaveBeenCalled();
  });

  it('handles form changes correctly', async () => {
    const user = userEvent.setup();
    renderBedFormWorkspace();

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.type(bedNumberInput, 'BED-01');

    expect(bedNumberInput).toHaveValue('BED-01');
  });

  it('leaves bed row and column empty, not 0, when they are cleared', async () => {
    const user = userEvent.setup();
    renderBedFormWorkspace();

    for (const label of [/bed row/i, /bed column/i]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveValue(1);

      await user.clear(input);
      expect(input).toHaveValue(null);

      await user.type(input, '3');
      expect(input).toHaveValue(3);
    }
  });

  it('submits a new bed successfully', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue(
      createMockFetchResponse({
        uuid: 'new-bed-uuid',
        bedNumber: 'BED-001',
        bedType: 'Standard',
        row: 1,
        column: 1,
        status: 'AVAILABLE',
        locationUuid: 'location-uuid-123',
      }),
    );

    renderBedFormWorkspace();
    await fillBedForm(user, 'BED-001');
    await submitForm(user);

    await waitFor(() => {
      expect(mockSaveBed).toHaveBeenCalled();
    });
  });

  it('submits an edited bed successfully', async () => {
    const user = userEvent.setup();
    mockEditBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'UPD-001');

    await submitForm(user);

    await waitFor(() => {
      expect(mockEditBed).toHaveBeenCalled();
    });
  });

  it('shows error snackbar when submission fails', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockRejectedValue(new Error('Network error'));

    renderBedFormWorkspace();
    await fillBedForm(user, 'BED-001');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
        }),
      );
    });
  });

  it('prevents submission when form has not been modified', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));
    renderBedFormWorkspace();

    const saveButton = screen.getByRole('button', { name: /save/i });
    await user.click(saveButton);

    // Should not submit when form is pristine
    expect(mockSaveBed).not.toHaveBeenCalled();
  });

  it('uses defaultLocation when provided', () => {
    const defaultLocation = { display: 'Default Ward', uuid: 'default-location-uuid' };

    renderBedFormWorkspace({ defaultLocation });

    // Form should render successfully with default location
    expect(screen.getByLabelText(/bed number/i)).toBeInTheDocument();
  });

  it('prevents user from submitting bed number longer than 10 characters', async () => {
    const user = userEvent.setup();
    renderBedFormWorkspace();

    await fillBedForm(user, 'VERYLONGBED123'); // 14 chars
    await submitForm(user);

    expect(mockSaveBed).not.toHaveBeenCalled();
  });

  it('prevents user from submitting without required bed number', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));
    renderBedFormWorkspace();

    // Fill only bed type (not bed number)
    const bedTypeSelect = screen.getByLabelText(/bed type/i);
    await user.selectOptions(bedTypeSelect, 'Standard');

    const saveButton = screen.getByRole('button', { name: /save/i });
    await user.click(saveButton);

    // Form validation should prevent submission
    expect(mockSaveBed).not.toHaveBeenCalled();
  });

  it('shows success message and refreshes data after creating bed', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));

    renderBedFormWorkspace();
    await fillBedForm(user, 'BED-100');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'success',
          title: 'Success',
        }),
      );
    });

    expect(mockMutateBeds).toHaveBeenCalled();
  });

  it('shows success message with different text when updating existing bed', async () => {
    const user = userEvent.setup();
    mockEditBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-NEW');

    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'success',
        }),
      );
    });
  });

  it('allows user to submit form after making changes', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue(createMockFetchResponse(mockFetchResponseBedData));
    renderBedFormWorkspace();

    // Make changes to the form
    await fillBedForm(user, 'BED-TEST');
    await submitForm(user);

    // Form should submit successfully after changes
    await waitFor(() => {
      expect(mockSaveBed).toHaveBeenCalled();
    });
  });

  it('shows appropriate error message when network request fails', async () => {
    const user = userEvent.setup();
    const errorMessage = 'Network connection failed';
    mockSaveBed.mockRejectedValue(new Error(errorMessage));

    renderBedFormWorkspace();
    await fillBedForm(user, 'BED-999');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: errorMessage,
        }),
      );
    });
  });
});
