import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { showSnackbar } from '@openmrs/esm-framework';
import { editBedType, saveBedType, useBedTypes, useLocationsWithAdmissionTag } from '../summary/summary.resource';
import EditBedTypeForm from './edit-bed-type.component';
import NewBedTypeForm from './new-bed-type-form.component';

vi.mock('../summary/summary.resource', () => ({
  editBedType: vi.fn(),
  saveBedType: vi.fn(),
  useBedTypes: vi.fn(),
  useLocationsWithAdmissionTag: vi.fn(),
}));

const mockEditBedType = vi.mocked(editBedType);
const mockSaveBedType = vi.mocked(saveBedType);
const mockShowSnackbar = vi.mocked(showSnackbar);

const saveError = { message: 'Internal Server Error' };

describe('Bed type forms', () => {
  beforeEach(() => {
    vi.mocked(useBedTypes).mockReturnValue({ bedTypes: [] } as ReturnType<typeof useBedTypes>);
    vi.mocked(useLocationsWithAdmissionTag).mockReturnValue({
      admissionLocations: [],
    } as ReturnType<typeof useLocationsWithAdmissionTag>);
  });

  const fillNewBedType = async (user: ReturnType<typeof userEvent.setup>) => {
    const [nameInput] = screen.getAllByRole('textbox');
    await user.type(nameInput, 'Isolation');
    await user.type(screen.getByRole('textbox', { name: 'Display name' }), 'ISO');
    await user.click(screen.getByRole('button', { name: 'Save' }));
  };

  it('keeps the create dialog open when saving fails', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    const mutate = vi.fn();
    mockSaveBedType.mockRejectedValue(saveError);

    render(<NewBedTypeForm closeModal={closeModal} mutate={mutate} />);
    await fillNewBedType(user);

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', subtitle: 'Internal Server Error' }),
      ),
    );
    expect(closeModal).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveValue('ISO');
  });

  it('closes the create dialog once the bed type is saved', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    const mutate = vi.fn();
    mockSaveBedType.mockResolvedValue({} as Awaited<ReturnType<typeof saveBedType>>);

    render(<NewBedTypeForm closeModal={closeModal} mutate={mutate} />);
    await fillNewBedType(user);

    await waitFor(() => expect(closeModal).toHaveBeenCalledTimes(1));
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('keeps the edit dialog open when saving fails', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockEditBedType.mockRejectedValue(saveError);

    render(
      <EditBedTypeForm
        closeModal={closeModal}
        editData={{ uuid: 'bed-type-uuid', name: 'Isolation', displayName: 'ISO', description: '' }}
        mutate={vi.fn()}
      />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Single room');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('closes the edit dialog once the bed type is saved', async () => {
    const user = userEvent.setup();
    const closeModal = vi.fn();
    mockEditBedType.mockResolvedValue({} as Awaited<ReturnType<typeof editBedType>>);

    render(
      <EditBedTypeForm
        closeModal={closeModal}
        editData={{ uuid: 'bed-type-uuid', name: 'Isolation', displayName: 'ISO', description: '' }}
        mutate={vi.fn()}
      />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Single room');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeModal).toHaveBeenCalledTimes(1));
  });
});
