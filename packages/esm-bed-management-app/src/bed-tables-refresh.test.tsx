import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { showSnackbar } from '@openmrs/esm-framework';
import { useBedTags, useBedTypes } from './summary/summary.resource';
import BedTagAdministrationTable from './bed-tag/bed-tag-administration-table.component';
import BedTypeAdministrationTable from './bed-type/bed-type-administration-table.component';

vi.mock('./summary/summary.resource', () => ({
  useBedTags: vi.fn(),
  useBedTypes: vi.fn(),
  deleteBedTag: vi.fn(),
  deleteBedType: vi.fn(),
}));

const fetchError = new Error('Failed to fetch');

function mockBedTypes(names: Array<string>, error?: Error) {
  vi.mocked(useBedTypes).mockReturnValue({
    bedTypes: names.map((name) => ({ uuid: name, name, displayName: name, description: '' })),
    errorLoadingBedTypes: error,
    isLoadingBedTypes: false,
    isValidatingBedTypes: false,
    mutateBedTypes: vi.fn(),
  } as unknown as ReturnType<typeof useBedTypes>);
}

function mockBedTags(names: Array<string>, error?: Error) {
  vi.mocked(useBedTags).mockReturnValue({
    bedTags: names.map((name) => ({ uuid: name, name })),
    errorLoadingBedTags: error,
    isLoadingBedTags: false,
    isValidatingBedTags: false,
    mutateBedTags: vi.fn(),
  } as unknown as ReturnType<typeof useBedTags>);
}

const warning = expect.objectContaining({ kind: 'warning', title: 'Background fetch failed' });

describe.each([
  ['Bed types table', BedTypeAdministrationTable, mockBedTypes],
  ['Bed tags table', BedTagAdministrationTable, mockBedTags],
])('%s', (_, Table, mockRows) => {
  beforeEach(() => vi.mocked(showSnackbar).mockClear());

  it('shows the error state when nothing has loaded', () => {
    mockRows([], fetchError);
    render(<Table />);

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(showSnackbar).not.toHaveBeenCalled();
  });

  it('keeps the rows and warns once per failure when a refresh fails', () => {
    mockRows(['ICU']);
    const { rerender } = render(<Table />);
    expect(showSnackbar).not.toHaveBeenCalled();

    mockRows(['ICU'], fetchError);
    rerender(<Table />);
    rerender(<Table />);

    expect(screen.getByRole('table')).toHaveTextContent('ICU');
    expect(showSnackbar).toHaveBeenCalledTimes(1);
    expect(showSnackbar).toHaveBeenCalledWith(warning);

    mockRows(['ICU']);
    rerender(<Table />);
    mockRows(['ICU'], fetchError);
    rerender(<Table />);

    expect(showSnackbar).toHaveBeenCalledTimes(2);
  });
});
