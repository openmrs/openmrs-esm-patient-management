import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ExtensionSlot,
  useAssignedExtensions,
  useDefineAppContext,
  useFeatureFlag,
  useSession,
  userHasAccess,
} from '@openmrs/esm-framework';
import type * as SWR from 'swr';
import { renderWithSwr } from 'tools';
import useWardLocation, { useWardLocationFromUrl } from '../hooks/useWardLocation';
import { useWardPatientGrouping } from '../hooks/useWardPatientGrouping';
import { useMotherChildrenRelationshipsByPatient } from '../ward-view/maternal-ward/maternal-ward-view.resource';
import { useWardConfig } from '../ward-view/ward-view.resource';
import WardHome from './ward-home.component';

const { mockMutate } = vi.hoisted(() => ({ mockMutate: vi.fn() }));

const mockUseWardLocation = vi.mocked(useWardLocation);
const mockUseWardLocationFromUrl = vi.mocked(useWardLocationFromUrl);
const mockUseDefineAppContext = vi.mocked(useDefineAppContext);
const mockUseWardPatientGrouping = vi.mocked(useWardPatientGrouping);
const mockUseWardConfig = vi.mocked(useWardConfig);
const mockUseMotherChildrenRelationshipsByPatient = vi.mocked(useMotherChildrenRelationshipsByPatient);
const mockExtensionSlot = vi.mocked(ExtensionSlot);
const mockUseAssignedExtensions = vi.mocked(useAssignedExtensions);
const mockUseFeatureFlag = vi.mocked(useFeatureFlag);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

vi.mock('../hooks/useWardLocation', () => ({
  default: vi.fn(),
  useWardLocationFromUrl: vi.fn(),
}));

vi.mock('../hooks/useWardPatientGrouping', () => ({
  useWardPatientGrouping: vi.fn(),
}));

vi.mock('../ward-view/ward-view.resource', () => ({
  useWardConfig: vi.fn(),
}));

vi.mock('../ward-view/maternal-ward/maternal-ward-view.resource', () => ({
  useMotherChildrenRelationshipsByPatient: vi.fn(),
}));

vi.mock('../ward-view/ward-view.component', () => ({
  default: () => <div>Ward view content</div>,
}));

vi.mock('../ward-view-header/ward-metrics.component', () => ({
  default: () => null,
}));

vi.mock('../ward-view-header/admission-requests-bar.component', () => ({
  default: () => null,
}));

vi.mock('./ward-view-header-config', () => ({
  getWardViewHeaderConfig: () => ({
    WardPatientHeader: () => null,
    WardPendingPatients: () => null,
    metrics: [],
  }),
}));

vi.mock('swr', async (importOriginal) => {
  const actual = await importOriginal<typeof SWR>();
  return {
    ...actual,
    useSWRConfig: () => ({ mutate: mockMutate }),
  };
});

const admissionLocation = { totalBeds: 2, occupiedBeds: 1 };

const wardLocation = {
  location: { uuid: 'ward-location-uuid', display: 'Ward A' },
  isLoadingLocation: false,
  errorFetchingLocation: undefined,
  invalidLocation: false,
};

beforeEach(() => {
  mockUseWardLocation.mockReturnValue(wardLocation);
  mockUseWardLocationFromUrl.mockReturnValue(wardLocation);
  mockUseWardPatientGrouping.mockReturnValue({
    allWardPatientUuids: new Set<string>(),
    isLoading: false,
    admissionLocationResponse: { admissionLocation },
  } as unknown as ReturnType<typeof useWardPatientGrouping>);
  mockUseWardConfig.mockReturnValue({ id: 'default-ward' });
  mockUseMotherChildrenRelationshipsByPatient.mockReturnValue({
    motherByChildUuid: new Map(),
    childrenByMotherUuid: new Map(),
    isLoading: false,
    error: undefined,
  } as unknown as ReturnType<typeof useMotherChildrenRelationshipsByPatient>);
  mockExtensionSlot.mockImplementation(({ name }) => <div data-testid={name} />);
  mockUseAssignedExtensions.mockReturnValue([{ id: 'ward-beds-administration' }] as ReturnType<
    typeof useAssignedExtensions
  >);
  mockUseFeatureFlag.mockReturnValue(true);
  mockUseSession.mockReturnValue({ user: { uuid: 'user-uuid', display: 'admin', privileges: [] } } as never);
  mockUserHasAccess.mockReturnValue(true);
  mockMutate.mockClear();
});

describe('WardHome', () => {
  it('renders the ward header above the Ward view and Beds tabs', () => {
    renderWithSwr(<WardHome />);

    expect(screen.getByRole('heading', { name: 'Ward A' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Ward view' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Beds' })).toBeInTheDocument();
  });

  it('shares the ward location it resolved with ward view extensions and workspaces', () => {
    renderWithSwr(<WardHome />);

    expect(mockUseDefineAppContext).toHaveBeenCalledWith(
      'ward-view-context',
      expect.objectContaining({ wardLocation }),
    );
  });

  it('shows the ward view by default', () => {
    renderWithSwr(<WardHome />);

    expect(screen.getByText('Ward view content')).toBeInTheDocument();
    expect(screen.queryByTestId('ward-beds-slot')).not.toBeInTheDocument();
  });

  it('shows the beds extension scoped to the current ward when the Beds tab is selected', async () => {
    const user = userEvent.setup();
    renderWithSwr(<WardHome />);

    await user.click(screen.getByRole('tab', { name: 'Beds' }));

    expect(screen.getByTestId('ward-beds-slot')).toBeInTheDocument();
    expect(mockExtensionSlot).toHaveBeenCalled();
    expect(mockExtensionSlot.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        name: 'ward-beds-slot',
        state: expect.objectContaining({
          locationUuid: 'ward-location-uuid',
          locationName: 'Ward A',
          admissionLocation,
        }),
      }),
    );
  });

  it('hides the Beds tab and its extension when the bed management backend is unavailable', () => {
    mockUseFeatureFlag.mockImplementation((featureFlag) => featureFlag !== 'bedmanagement-module');

    renderWithSwr(<WardHome />);

    expect(screen.getByRole('tab', { name: 'Ward view' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Beds' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('ward-beds-slot')).not.toBeInTheDocument();
    expect(screen.getByText('Ward view content')).toBeInTheDocument();
  });

  it('hides the Beds tab when no extension provides its content', () => {
    mockUseAssignedExtensions.mockReturnValue([]);

    renderWithSwr(<WardHome />);

    expect(screen.getByRole('tab', { name: 'Ward view' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Beds' })).not.toBeInTheDocument();
    expect(screen.getByText('Ward view content')).toBeInTheDocument();
  });

  it('checks for a Beds extension with the state the Beds slot renders with', async () => {
    const user = userEvent.setup();
    renderWithSwr(<WardHome />);

    await user.click(screen.getByRole('tab', { name: 'Beds' }));

    const slotState = mockExtensionSlot.mock.calls.at(-1)[0].state;
    expect(slotState).toEqual(expect.objectContaining({ locationUuid: 'ward-location-uuid' }));
    expect(mockUseAssignedExtensions).toHaveBeenLastCalledWith('ward-beds-slot', slotState);
  });

  it('hides the Beds tab when the user does not have the Edit Beds privilege', () => {
    mockUserHasAccess.mockReturnValue(false);

    renderWithSwr(<WardHome />);

    expect(screen.getByRole('tab', { name: 'Ward view' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Beds' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('ward-beds-slot')).not.toBeInTheDocument();
  });

  it('revalidates the current ward admission locations when returning to the Ward view', async () => {
    const user = userEvent.setup();
    renderWithSwr(<WardHome />);

    await user.click(screen.getByRole('tab', { name: 'Beds' }));
    expect(mockMutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('tab', { name: 'Ward view' }));

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const keyFilter = mockMutate.mock.calls[0][0];
    expect(keyFilter('/ws/rest/v1/admissionLocation/ward-location-uuid?v=full')).toBe(true);
    expect(keyFilter('/ws/rest/v1/admissionLocation/another-ward-uuid?v=full')).toBe(false);
  });
});
