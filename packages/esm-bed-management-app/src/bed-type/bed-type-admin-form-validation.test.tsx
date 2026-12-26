import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BedTypeAdministrationForm from './bed-type-admin-form.modal';

const renderForm = () => {
  const handleSubmission = vi.fn();
  render(
    <BedTypeAdministrationForm
      allLocations={[]}
      availableBedTypes={[]}
      closeModal={vi.fn()}
      handleSubmission={handleSubmission}
      headerTitle="Create bed type"
      initialData={{ name: '', displayName: '', description: '', uuid: '' }}
    />,
  );
  return { handleSubmission, user: userEvent.setup() };
};

// BED-48 renames the label from "Bed name" to "Name"
const nameInput = () => screen.getByRole('textbox', { name: /^(bed )?name$/i });

describe('BedTypeAdministrationForm validation', () => {
  it('requires a name and a display name', async () => {
    const { handleSubmission, user } = renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Only a description');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Display name is required')).toBeInTheDocument();
    expect(handleSubmission).not.toHaveBeenCalled();
  });

  it('treats a name of only spaces as empty', async () => {
    const { handleSubmission, user } = renderForm();

    await user.type(nameInput(), '   ');
    await user.type(screen.getByRole('textbox', { name: 'Display name' }), 'ISO');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(handleSubmission).not.toHaveBeenCalled();
  });

  it('rejects a display name longer than 10 characters', async () => {
    const { handleSubmission, user } = renderForm();

    await user.type(nameInput(), 'Isolation');
    await user.type(screen.getByRole('textbox', { name: 'Display name' }), 'Isolation bay');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Display name must not exceed 10 characters')).toBeInTheDocument();
    expect(handleSubmission).not.toHaveBeenCalled();
  });

  it('submits the trimmed values when the form is valid', async () => {
    const { handleSubmission, user } = renderForm();

    await user.type(nameInput(), '  Isolation  ');
    await user.type(screen.getByRole('textbox', { name: 'Display name' }), 'Isolation1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(handleSubmission).toHaveBeenCalledWith({ name: 'Isolation', displayName: 'Isolation1', description: '' });
  });
});
