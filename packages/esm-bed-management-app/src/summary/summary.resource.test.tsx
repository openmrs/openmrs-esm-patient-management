import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { openmrsFetch, restBaseUrl, useConfig, type FetchResponse } from '@openmrs/esm-framework';
import { useBedsGroupedByLocation } from './summary.resource';

const mockFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig);

const wardLocation = {
  uuid: 'ward-uuid',
  display: 'Ward A',
  name: 'Ward A',
  childLocations: [{ uuid: 'child-uuid', display: 'Room 1', name: 'Room 1' }],
};

const parentBed = {
  id: 1,
  uuid: 'parent-bed-uuid',
  bedNumber: 'WARD-1',
  row: 1,
  column: 1,
  status: 'AVAILABLE',
};

const childBed = {
  id: 2,
  uuid: 'child-bed-uuid',
  bedNumber: 'ROOM-1',
  row: 1,
  column: 1,
  status: 'AVAILABLE',
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ dedupingInterval: 0, provider: () => new Map() }}>{children}</SWRConfig>
);

describe('useBedsGroupedByLocation', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ admissionLocationTagName: 'Admission Location' } as any);
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes('/location?tag=')) {
        return { data: { results: [wardLocation] } } as FetchResponse<{ results: (typeof wardLocation)[] }>;
      }
      if (url.includes(`${restBaseUrl}/bed?locationUuid=ward-uuid`)) {
        return { data: { results: [parentBed] } } as FetchResponse<{ results: (typeof parentBed)[] }>;
      }
      if (url.includes(`${restBaseUrl}/bed?locationUuid=child-uuid`)) {
        return { data: { results: [childBed] } } as FetchResponse<{ results: (typeof childBed)[] }>;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
  });

  it('includes beds from the ward and its child locations when scoped to a ward', async () => {
    const { result } = renderHook(() => useBedsGroupedByLocation('ward-uuid', 'Ward A'), { wrapper });

    await waitFor(() => expect(result.current.isLoadingBedsGroupedByLocation).toBe(false));

    const beds = result.current.bedsGroupedByLocation.flat();
    expect(beds.map((bed) => bed.bedNumber)).toEqual(['WARD-1', 'ROOM-1']);
    expect(beds.find((bed) => bed.bedNumber === 'ROOM-1')?.location).toMatchObject({
      uuid: 'child-uuid',
      display: 'Room 1',
    });
  });

  it('fetches every page of beds for a location', async () => {
    const secondPageBed = { ...parentBed, id: 3, uuid: 'second-page-bed-uuid', bedNumber: 'WARD-2' };
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes('/location?tag=')) {
        return { data: { results: [{ ...wardLocation, childLocations: [] }] } } as FetchResponse;
      }
      if (url.endsWith(`${restBaseUrl}/bed?locationUuid=ward-uuid&v=full`)) {
        return {
          data: { results: [parentBed], links: [{ rel: 'next', uri: `${url}&startIndex=1` }] },
        } as FetchResponse;
      }
      if (url.endsWith(`${restBaseUrl}/bed?locationUuid=ward-uuid&v=full&startIndex=1`)) {
        return { data: { results: [secondPageBed], links: [{ rel: 'prev', uri: url }] } } as FetchResponse;
      }
      if (url.includes(`${restBaseUrl}/location/ward-uuid`)) {
        return { data: { ...wardLocation, childLocations: [] } } as FetchResponse;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { result } = renderHook(() => useBedsGroupedByLocation('ward-uuid', 'Ward A'), { wrapper });

    await waitFor(() => expect(result.current.isLoadingBedsGroupedByLocation).toBe(false));

    const beds = result.current.bedsGroupedByLocation.flat();
    expect(beds.map((bed) => bed.bedNumber)).toEqual(['WARD-1', 'WARD-2']);
  });
});
