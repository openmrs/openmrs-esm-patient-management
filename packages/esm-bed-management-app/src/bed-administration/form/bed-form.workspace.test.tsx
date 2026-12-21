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
import { showSnackbar, useSession, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { type BedFormWorkspaceConfig, type BedWorkspaceData } from '../../types';
import { useBedTags, useLocationsWithAdmissionTag } from '../../summary/summary.resource';
import { editBed, saveBed, useBedType, useBedTagMappings } from './bed-form.resource';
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

const mockLocations = [
  { display: 'Ward A', uuid: 'location-uuid-123', name: 'Ward A' },
  { display: 'Ward B', uuid: 'location-uuid-456', name: 'Ward B' },
];

const mockBedTypes = [
  { uuid: 'bed-type-uuid-1', name: 'Standard', displayName: 'Standard', description: 'Standard bed' },
  { uuid: 'bed-type-uuid-2', name: 'ICU', displayName: 'ICU', description: 'ICU bed' },
];

const mockBedTags = [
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
      admissionLocations: mockLocations as any,
      errorLoadingAdmissionLocations: null,
      isLoadingAdmissionLocations: false,
      isValidatingAdmissionLocations: false,
      mutateAdmissionLocations: vi.fn(),
    });

    mockUseBedType.mockReturnValue({
      bedTypes: mockBedTypes as any,
      isLoading: false,
      isValidating: false,
      error: null,
      mutate: vi.fn(),
    });

    mockUseBedTags.mockReturnValue({
      bedTags: mockBedTags as any,
      errorLoadingBedTags: null,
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
    mockSaveBed.mockResolvedValue({ data: { uuid: 'new-bed-uuid' } } as any);

    renderBedFormWorkspace();
    await fillBedForm(user, 'BED-001');
    await submitForm(user);

    await waitFor(() => {
      expect(mockSaveBed).toHaveBeenCalled();
    });
  });

  it('submits an edited bed successfully', async () => {
    const user = userEvent.setup();
    mockEditBed.mockResolvedValue({ data: { uuid: 'bed-uuid-123' } } as any);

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
    mockSaveBed.mockResolvedValue({ data: { uuid: 'new-bed-uuid' } } as any);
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
    mockSaveBed.mockResolvedValue({ data: { uuid: 'new-bed-uuid' } } as any);
    renderBedFormWorkspace();

    // Fill only bed type (not bed number)
    const bedTypeSelect = screen.getByRole('combobox', { name: 'Bed Type' });
    await user.selectOptions(bedTypeSelect, 'Standard');

    const saveButton = screen.getByRole('button', { name: /save/i });
    await user.click(saveButton);

    // Form validation should prevent submission
    expect(mockSaveBed).not.toHaveBeenCalled();
  });

  it('shows success message and refreshes data after creating bed', async () => {
    const user = userEvent.setup();
    mockSaveBed.mockResolvedValue({ data: { uuid: 'new-bed-uuid' } } as any);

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
    mockEditBed.mockResolvedValue({ data: { uuid: 'bed-uuid-123' } } as any);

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
    mockSaveBed.mockResolvedValue({ data: { uuid: 'new-bed-uuid' } } as any);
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

  it('shows the backend error message from responseBody in the error snackbar', async () => {
    const user = userEvent.setup();
    mockEditBed.mockRejectedValue({
      message: 'Server responded with 400 (Bad Request) for url /openmrs/ws/rest/v1/bed/bed-uuid-123.',
      responseBody: { error: { message: 'Invalid bed type name' } },
    });

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-400');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'Invalid bed type name',
        }),
      );
    });
  });

  it('marks bed type invalid when current bed type is retired and requires picking an active one', async () => {
    const user = userEvent.setup();
    mockEditBed.mockResolvedValue({ data: { uuid: 'bed-uuid-123' } } as any);

    renderBedFormWorkspace({
      bed: {
        ...mockBedData,
        bedType: { name: 'Retired Type' },
      },
    });

    const bedTypeSelect = screen.getByRole('combobox', { name: 'Bed Type' });
    expect(bedTypeSelect).toBeInvalid();
    expect(
      screen.getByText('The current bed type "Retired Type" is retired. Please select an active bed type.'),
    ).toBeInTheDocument();

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-202');
    await submitForm(user);

    expect(mockEditBed).not.toHaveBeenCalled();

    await user.selectOptions(bedTypeSelect, 'ICU');
    expect(bedTypeSelect).not.toBeInvalid();

    await submitForm(user);

    await waitFor(() => {
      expect(mockEditBed).toHaveBeenCalledWith(
        expect.objectContaining({
          bedUuid: 'bed-uuid-123',
          bedPayload: expect.objectContaining({
            bedNumber: 'BED-202',
            bedType: 'ICU',
          }),
        }),
      );
    });
  });

  it('does not mark bed type invalid and blocks saving while bed types are loading', async () => {
    const user = userEvent.setup();
    mockUseBedType.mockReturnValue({
      bedTypes: [],
      isLoading: true,
      isValidating: true,
      error: null,
      mutate: vi.fn(),
    });

    const bedWithRetiredType = {
      ...mockBedData,
      bedType: { name: 'Retired Type' },
    };

    const { rerender } = renderBedFormWorkspace({
      bed: bedWithRetiredType,
    });

    const bedTypeSelect = screen.getByRole('combobox', { name: 'Bed Type' });
    expect(bedTypeSelect).not.toBeInvalid();
    expect(bedTypeSelect).toBeDisabled();

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-202');

    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled();

    await user.type(bedNumberInput, '{enter}');
    expect(mockEditBed).not.toHaveBeenCalled();

    mockUseBedType.mockReturnValue({
      bedTypes: mockBedTypes as any,
      isLoading: false,
      isValidating: false,
      error: null,
      mutate: vi.fn(),
    });

    rerender(<BedFormWorkspace {...createWorkspaceProps({ bed: bedWithRetiredType, mutateBeds: mockMutateBeds })} />);

    expect(bedTypeSelect).toBeInvalid();
    await submitForm(user);
    expect(mockEditBed).not.toHaveBeenCalled();
  });

  it('shows a retryable error, blocks saving when bed types fail to load, and recovers after retry', async () => {
    const user = userEvent.setup();
    const mockMutateBedTypes = vi.fn();
    mockEditBed.mockResolvedValue({ data: { uuid: 'bed-uuid-123' } } as any);

    mockUseBedType.mockReturnValue({
      bedTypes: [],
      isLoading: false,
      isValidating: false,
      error: new Error('Network error'),
      mutate: mockMutateBedTypes,
    });

    const { rerender } = renderBedFormWorkspace({
      bed: {
        ...mockBedData,
        bedType: { name: 'NICU' },
      },
    });

    const bedTypeSelect = screen.getByRole('combobox', { name: 'Bed Type' });
    expect(bedTypeSelect).toBeDisabled();
    expect(bedTypeSelect).not.toBeInvalid();
    expect(screen.getByText('Error loading bed types')).toBeInTheDocument();
    expect(screen.getByText('Could not load bed types. Please retry before saving.')).toBeInTheDocument();

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-202');

    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled();

    await user.type(bedNumberInput, '{enter}');
    expect(mockEditBed).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(mockMutateBedTypes).toHaveBeenCalledTimes(1);

    mockUseBedType.mockReturnValue({
      bedTypes: [
        ...mockBedTypes,
        { uuid: 'bed-type-uuid-3', name: 'NICU', displayName: 'NICU', description: 'Neonatal ICU' },
      ] as any,
      isLoading: false,
      isValidating: false,
      error: null,
      mutate: mockMutateBedTypes,
    });

    rerender(
      <BedFormWorkspace
        {...createWorkspaceProps({ bed: { ...mockBedData, bedType: { name: 'NICU' } }, mutateBeds: mockMutateBeds })}
      />,
    );

    expect(screen.queryByText('Error loading bed types')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Bed Type' })).toHaveValue('NICU');
    expect(screen.getByRole('combobox', { name: 'Bed Type' })).not.toBeInvalid();

    await submitForm(user);

    await waitFor(() => {
      expect(mockEditBed).toHaveBeenCalledWith(
        expect.objectContaining({
          bedUuid: 'bed-uuid-123',
          bedPayload: expect.objectContaining({
            bedNumber: 'BED-202',
            bedType: 'NICU',
          }),
        }),
      );
    });
  });

  it('keeps cached bed types usable and allows saving when a background revalidation fails', async () => {
    const user = userEvent.setup();
    mockEditBed.mockResolvedValue({ data: { uuid: 'bed-uuid-123' } } as any);

    mockUseBedType.mockReturnValue({
      bedTypes: mockBedTypes as any,
      isLoading: false,
      isValidating: false,
      error: new Error('Background revalidation failed'),
      mutate: vi.fn(),
    });

    renderBedFormWorkspace({ bed: mockBedData });

    const bedTypeSelect = screen.getByRole('combobox', { name: 'Bed Type' });
    expect(bedTypeSelect).toBeEnabled();
    expect(bedTypeSelect).toHaveValue('Standard');
    expect(bedTypeSelect).not.toBeInvalid();
    expect(screen.queryByText('Error loading bed types')).not.toBeInTheDocument();

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-203');
    await submitForm(user);

    await waitFor(() => {
      expect(mockEditBed).toHaveBeenCalledWith(
        expect.objectContaining({
          bedUuid: 'bed-uuid-123',
          bedPayload: expect.objectContaining({
            bedNumber: 'BED-203',
            bedType: 'Standard',
          }),
        }),
      );
    });
  });

  it('ignores HTML proxy error pages in responseBody and falls back to Error.message', async () => {
    const user = userEvent.setup();
    mockEditBed.mockRejectedValue({
      message: 'Server responded with 502 (Bad Gateway)',
      responseBody: '<html><body><h1>502 Bad Gateway</h1></body></html>',
    });

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-502');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'Server responded with 502 (Bad Gateway)',
        }),
      );
    });
  });

  it('shows fieldErrors messages instead of generic "Invalid Submission" error.message', async () => {
    const user = userEvent.setup();
    mockEditBed.mockRejectedValue({
      message: 'Server responded with 400 (Bad Request) for url /openmrs/ws/rest/v1/bed/bed-uuid-123.',
      responseBody: {
        error: {
          message: 'Invalid Submission',
          globalErrors: [],
          fieldErrors: {
            bedNumber: [
              { code: 'bedNumber.duplicate', message: 'Bed number already exists in this location' },
              { code: 'bedNumber.duplicate', message: 'Bed number already exists in this location' },
            ],
            bedType: [{ code: 'bedType.retired', message: 'Bed type is retired' }],
          },
        },
      },
    });

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-400');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'Bed number already exists in this location; Bed type is retired',
        }),
      );
    });
  });

  it('falls back to error.message when globalErrors and fieldErrors contain no messages', async () => {
    const user = userEvent.setup();
    mockEditBed.mockRejectedValue({
      message: 'Server responded with 400 (Bad Request)',
      responseBody: {
        error: {
          message: 'Invalid bed type name',
          globalErrors: [],
          fieldErrors: {
            bedType: [{ code: 'bedType.invalid', message: '   ' }],
          },
        },
      },
    });

    renderBedFormWorkspace({ bed: mockBedData });

    const bedNumberInput = screen.getByLabelText(/bed number/i);
    await user.clear(bedNumberInput);
    await user.type(bedNumberInput, 'BED-401');
    await submitForm(user);

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'Invalid bed type name',
        }),
      );
    });
  });
});
