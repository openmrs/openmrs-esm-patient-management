import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import BedTypeAdministrationForm from './bed-type-admin-form.modal';

const renderForm = () =>
  render(
    <BedTypeAdministrationForm
      allLocations={[]}
      availableBedTypes={[]}
      closeModal={vi.fn()}
      handleSubmission={vi.fn()}
      headerTitle="Create bed type"
      initialData={{ name: '', displayName: '', description: '', uuid: '' }}
    />,
  );

describe('BedTypeAdministrationForm', () => {
  it('describes the fields as belonging to a bed type, not a bed', () => {
    renderForm();

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('placeholder', 'Name of this bed type');
    expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveAttribute(
      'placeholder',
      'Display name for this bed type',
    );
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveAttribute(
      'placeholder',
      'Enter a description of this bed type',
    );
    expect(screen.queryByText(/bed name/i)).not.toBeInTheDocument();
  });
});
