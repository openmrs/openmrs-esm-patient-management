import { type Location, useAppContext, useSession } from '@openmrs/esm-framework';
import { useParams } from 'react-router-dom';
import { type WardViewContext } from '../types';
import useLocation from './useLocation';

export interface WardLocation {
  location: Location;
  isLoadingLocation: boolean;
  errorFetchingLocation: Error | undefined;
  invalidLocation: boolean;
}

const selectWardLocation = (context: WardViewContext | null) => context?.wardLocation;

/**
 * Resolves the ward location from the URL, falling back to the session location when the URL
 * doesn't name one. The URL is only readable inside the ward app's router, so this is for the
 * ward home, which shares the result through the ward view context. Everything else should use
 * `useWardLocation`.
 */
export function useWardLocationFromUrl(): WardLocation {
  const { locationUuid: locationUuidFromUrl } = useParams();
  const { sessionLocation } = useSession();
  const {
    data: locationResponse,
    isLoading: isLoadingLocation,
    error: errorFetchingLocation,
  } = useLocation(locationUuidFromUrl ? locationUuidFromUrl : null);
  const invalidLocation = locationUuidFromUrl && errorFetchingLocation;

  return {
    location: locationUuidFromUrl ? locationResponse?.data : sessionLocation,
    isLoadingLocation,
    errorFetchingLocation,
    invalidLocation,
  };
}

/**
 * Returns the location of the ward being viewed. Ward view extensions and workspaces render
 * outside the ward app's router, so they take the location the ward home resolved rather than
 * resolving their own, which would always be the session location.
 */
export default function useWardLocation(): WardLocation {
  const wardLocationFromUrl = useWardLocationFromUrl();
  const wardLocationFromWardHome = useAppContext<WardViewContext, WardLocation>(
    'ward-view-context',
    selectWardLocation,
  );

  return wardLocationFromWardHome ?? wardLocationFromUrl;
}
