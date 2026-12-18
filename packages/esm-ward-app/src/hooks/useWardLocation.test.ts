import { renderHook } from '@testing-library/react';
import { vi, describe, it, expect, test, beforeEach, type Mock } from 'vitest';
import { useAppContext, useSession } from '@openmrs/esm-framework';
import { mockSession } from '__mocks__';
import { useParams } from 'react-router-dom';
import { type WardViewContext } from '../types';
import useWardLocation, { useWardLocationFromUrl, type WardLocation } from './useWardLocation';
import useLocation from './useLocation';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...((await importOriginal()) as object),
  useSession: vi.fn(),
}));
vi.mock('react-router-dom', () => ({
  useParams: vi.fn(),
}));
vi.mock('./useLocation', () => ({ default: vi.fn() }));

const mockUseParams = vi.mocked(useParams);
const mockUseSession = vi.mocked(useSession);
const mockUseAppContext = vi.mocked(useAppContext);
const mockUseLocation = useLocation as Mock;

const wardLocationFromWardHome: WardLocation = {
  location: { display: 'Inpatient Ward', uuid: 'inpatient-ward-uuid' },
  isLoadingLocation: false,
  errorFetchingLocation: undefined,
  invalidLocation: false,
};

describe('useWardLocation', () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue(mockSession.data);
    mockUseAppContext.mockReset();
  });

  it('returns session location when locationUuidFromUrl is not provided', async () => {
    mockUseParams.mockReturnValue({});
    mockUseLocation.mockReturnValue({
      data: null,
      error: null,
      isLoading: null,
      isValidating: null,
      mutate: vi.fn(),
    });

    const { result } = renderHook(() => useWardLocation());
    expect(result.current.location).toBe(mockSession.data.sessionLocation);
  });

  it('returns location from useLocation when locationUuidFromUrl is provided', async () => {
    mockUseParams.mockReturnValue({ locationUuid: 'some-location-uuid' });
    mockUseLocation.mockReturnValue({
      data: {
        data: {
          display: 'Test Location',
          name: 'Test Location',
          uuid: 'test-location-uuid',
        },
      },
      error: null,
      isLoading: false,
      isValidating: null,
      mutate: vi.fn(),
    });

    const { result } = renderHook(() => useWardLocation());

    expect(result.current.location).toEqual({
      display: 'Test Location',
      name: 'Test Location',
      uuid: 'test-location-uuid',
    });
    expect(result.current.invalidLocation).toBeFalsy();
  });

  it('handles loading state correctly', async () => {
    mockUseParams.mockReturnValue({ locationUuid: 'uuid' });
    mockUseLocation.mockReturnValue({
      data: null,
      error: null,
      isLoading: true,
      isValidating: false,
      mutate: vi.fn(),
    });

    const { result } = renderHook(() => useWardLocation());
    expect(result.current.isLoadingLocation).toBe(true);
  });

  it('handles error state correctly when fetching location fails', async () => {
    const error = new Error('Error fetching location');
    mockUseParams.mockReturnValue({ locationUuid: 'uuid' });
    mockUseLocation.mockReturnValue({
      data: null,
      error,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });

    const { result } = renderHook(() => useWardLocation());
    expect(result.current.errorFetchingLocation).toBe(error);
  });

  it('identifies invalid location correctly', async () => {
    const error = new Error('Error fetching location');
    mockUseParams.mockReturnValue({ locationUuid: 'uuid' });
    mockUseLocation.mockReturnValue({
      data: null,
      error,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });

    const { result } = renderHook(() => useWardLocation());
    expect(result.current.invalidLocation).toBeTruthy();
  });

  it('returns the location shared by the ward home when rendered outside the router', () => {
    // Outside the router there are no route params, so the hook can only resolve the session location itself
    mockUseParams.mockReturnValue({});
    mockUseLocation.mockReturnValue({ data: null, error: null, isLoading: false });
    mockUseAppContext.mockImplementation(((namespace: string, selector: (context: WardViewContext) => unknown) =>
      namespace === 'ward-view-context'
        ? selector({ wardLocation: wardLocationFromWardHome } as WardViewContext)
        : undefined) as typeof useAppContext);

    const { result } = renderHook(() => useWardLocation());

    expect(result.current).toBe(wardLocationFromWardHome);
    expect(result.current.location).not.toBe(mockSession.data.sessionLocation);
  });

  it('ignores the shared location when resolving the location from the URL for the ward home', () => {
    mockUseParams.mockReturnValue({});
    mockUseLocation.mockReturnValue({ data: null, error: null, isLoading: false });
    mockUseAppContext.mockReturnValue(wardLocationFromWardHome);

    const { result } = renderHook(() => useWardLocationFromUrl());

    expect(result.current.location).toBe(mockSession.data.sessionLocation);
  });
});
