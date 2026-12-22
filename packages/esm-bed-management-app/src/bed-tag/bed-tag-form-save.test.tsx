import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { showSnackbar } from '@openmrs/esm-framework';
import { editBedTag, saveBedTag, useBedTags, useLocationsWithAdmissionTag } from '../summary/summary.resource';
import EditBedTagForm from './edit-tag-form.component';
import NewBedTagForm from './new-tag-form.component';

vi.mock('../summary/summary.resource', () => ({
  editBedTag: vi.fn(),
  saveBedTag: vi.fn(),
  useBedTags: vi.fn(),
  useLocationsWithAdmissionTag: vi.fn(),
}));

const mockEditBedTag = vi.mocked(editBedTag);
const mockSaveBedTag = vi.mocked(saveBedTag);
const mockShowSnackbar = vi.mocked(showSnackbar);

const saveError = { message: 'Internal Server Error' };

describe('Bed tag forms', () => {
  beforeEach(() => {
    vi.mocked(useBedTags).mockReturnValue({ bedTags: [] } as ReturnType<typeof useBedTags>);
    vi.mocked(useLocationsWithAdmissionTag).mockReturnValue({
      admissionLocations: [],
    } as ReturnType<typeof useLocationsWithAdmissionTag>);
  });

  it('keeps the create dialog open when saving fails', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockSaveBedTag.mockRejectedValue(saveError);

    render(<NewBedTagForm closeModal={closeModal} mutate={vi.fn()} />);
    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), 'ICU');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', subtitle: 'Internal Server Error' }),
      ),
    );
    expect(closeModal).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Name of the bed tag' })).toHaveValue('ICU');
  });

  it('closes the create dialog once the bed tag is saved', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockSaveBedTag.mockResolvedValue({} as Awaited<ReturnType<typeof saveBedTag>>);

    render(<NewBedTagForm closeModal={closeModal} mutate={vi.fn()} />);
    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), 'ICU');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeModal).toHaveBeenCalledTimes(1));
  });

  it('keeps the edit dialog open when saving fails', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockEditBedTag.mockRejectedValue(saveError);

    render(<EditBedTagForm closeModal={closeModal} editData={{ uuid: 'tag-uuid', name: 'ICU' }} mutate={vi.fn()} />);
    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('closes the edit dialog once the bed tag is saved', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockEditBedTag.mockResolvedValue({} as Awaited<ReturnType<typeof editBedTag>>);

    render(<EditBedTagForm closeModal={closeModal} editData={{ uuid: 'tag-uuid', name: 'ICU' }} mutate={vi.fn()} />);
    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeModal).toHaveBeenCalledTimes(1));
  });
});
