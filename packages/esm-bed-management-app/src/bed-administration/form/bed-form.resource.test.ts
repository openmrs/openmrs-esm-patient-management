import { createElement, type PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openmrsFetch, restBaseUrl, type FetchResponse } from '@openmrs/esm-framework';
import { useBedType } from './bed-form.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

function createWrapper() {
  const cache = new Map();
  return ({ children }: PropsWithChildren) =>
    createElement(
      SWRConfig,
      { value: { provider: () => cache, dedupingInterval: 0, shouldRetryOnError: false } },
      children,
    );
}

describe('useBedType', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('fetches all pages of bed types and deduplicates by name', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({
        data: {
          results: [
            { uuid: 'type-1', name: 'Standard', displayName: 'Standard', description: 'Standard bed' },
            { uuid: 'type-2', name: 'ICU', displayName: 'ICU', description: 'ICU bed' },
          ],
          links: [
            {
              rel: 'next',
              uri: 'http://backend.example.org/openmrs/ws/rest/v1/bedtype?startIndex=2&limit=2',
            },
          ],
        },
      } as FetchResponse)
      .mockResolvedValueOnce({
        data: {
          results: [
            { uuid: 'type-2-dup', name: 'ICU', displayName: 'ICU', description: 'Duplicate name' },
            { uuid: 'type-3', name: 'NICU', displayName: 'NICU', description: 'Neonatal ICU bed' },
          ],
          links: [],
        },
      } as FetchResponse);

    const { result } = renderHook(() => useBedType(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeUndefined();
    expect(result.current.bedTypes.map((type) => type.name)).toEqual(['Standard', 'ICU', 'NICU']);
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(1, `${restBaseUrl}/bedtype`);
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      2,
      `${window.location.origin}/openmrs/ws/rest/v1/bedtype?startIndex=2&limit=2`,
    );
  });

  it('exposes an error without partial results when a subsequent page fails, and recovers on retry', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({
        data: {
          results: [{ uuid: 'type-1', name: 'Standard', displayName: 'Standard', description: 'Standard bed' }],
          links: [
            {
              rel: 'next',
              uri: 'http://backend.example.org/openmrs/ws/rest/v1/bedtype?startIndex=1&limit=1',
            },
          ],
        },
      } as FetchResponse)
      .mockRejectedValueOnce(new Error('Failed to load page 2'));

    const { result } = renderHook(() => useBedType(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.error).toEqual(new Error('Failed to load page 2')));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.bedTypes).toEqual([]);

    mockOpenmrsFetch
      .mockResolvedValueOnce({
        data: {
          results: [{ uuid: 'type-1', name: 'Standard', displayName: 'Standard', description: 'Standard bed' }],
          links: [
            {
              rel: 'next',
              uri: 'http://backend.example.org/openmrs/ws/rest/v1/bedtype?startIndex=1&limit=1',
            },
          ],
        },
      } as FetchResponse)
      .mockResolvedValueOnce({
        data: {
          results: [{ uuid: 'type-2', name: 'NICU', displayName: 'NICU', description: 'Neonatal ICU bed' }],
          links: [],
        },
      } as FetchResponse);

    await act(async () => {
      await result.current.mutate();
    });

    expect(result.current.error).toBeUndefined();
    expect(result.current.bedTypes.map((type) => type.name)).toEqual(['Standard', 'NICU']);
  });
});
