import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BedTagsAdministrationForm from './bed-tags-admin-form.modal';

const renderForm = () => {
  const handleCreateBedTag = vi.fn();
  render(
    <BedTagsAdministrationForm
      allLocations={[]}
      availableBedTags={[]}
      closeModal={vi.fn()}
      handleCreateBedTag={handleCreateBedTag}
      headerTitle="Create bed tag"
      initialData={{ name: '', uuid: '' }}
    />,
  );
  return { handleCreateBedTag, user: userEvent.setup() };
};

describe('BedTagsAdministrationForm', () => {
  it('treats a name of only spaces as empty', async () => {
    const { handleCreateBedTag, user } = renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), '   ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(handleCreateBedTag).not.toHaveBeenCalled();
  });

  it('submits the trimmed name', async () => {
    const { handleCreateBedTag, user } = renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Name of the bed tag' }), ' ICU ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(handleCreateBedTag).toHaveBeenCalledWith({ name: 'ICU' });
  });
});
