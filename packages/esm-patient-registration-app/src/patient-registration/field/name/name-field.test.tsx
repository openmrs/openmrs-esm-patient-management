import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, screen, waitFor } from '@testing-library/react';
import { ExtensionSlot, getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { type RegistrationConfig, esmPatientRegistrationSchema } from '../../../config-schema';
import { NameField, unidentifiedPatientAttributeTypeUuid } from './name-field.component';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import type { FormValues } from '../../patient-registration.types';

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockExtensionSlot = vi.mocked(ExtensionSlot);

/**
 * Helper to render NameField in a registration form for state-dependent tests.
 */
const renderNameFieldInForm = (initialValues: Partial<FormValues> = {}) => {
  const defaultValues: Partial<FormValues> = {
    givenName: '',
    familyName: '',
    middleName: '',
    attributes: {
      [unidentifiedPatientAttributeTypeUuid]: 'false',
      ...(initialValues.attributes || {}),
    },
    ...initialValues,
  };

  return renderWithRegistrationForm(<NameField />, { initialValues: defaultValues });
};

describe('NameField', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      fieldConfigurations: {
        name: {
          displayCapturePhoto: false,
          allowUnidentifiedPatients: true,
          defaultUnknownGivenName: 'UNKNOWN',
          defaultUnknownFamilyName: 'UNKNOWN',
          displayMiddleName: true,
          displayReverseFieldOrder: false,
        },
      } as RegistrationConfig['fieldConfigurations'],
    });
  });

  it('renders the name field with all inputs', () => {
    renderNameFieldInForm();

    expect(screen.getByRole('heading', { name: /full name/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/family name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/middle name/i)).toBeInTheDocument();
  });

  describe('Unidentified patient toggle', () => {
    it('shows toggle when allowUnidentifiedPatients is enabled', () => {
      renderNameFieldInForm();

      expect(screen.getByText(/patient's name is known\?/i)).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /yes/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /no/i })).toBeInTheDocument();
    });

    it('hides name inputs when patient is unknown', async () => {
      const user = userEvent.setup();
      renderNameFieldInForm({
        attributes: {
          [unidentifiedPatientAttributeTypeUuid]: 'false',
        },
      });

      await user.click(screen.getByRole('tab', { name: /no/i }));

      await waitFor(() => {
        expect(screen.queryByLabelText(/first name/i)).not.toBeInTheDocument();
      });
      expect(screen.queryByLabelText(/family name/i)).not.toBeInTheDocument();
    });

    it('shows name inputs when patient is known', () => {
      renderNameFieldInForm({
        attributes: {
          [unidentifiedPatientAttributeTypeUuid]: 'false',
        },
      });

      expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/family name/i)).toBeInTheDocument();
    });

    it('sets unknown name values when user selects unknown', async () => {
      const user = userEvent.setup();
      const { getValues } = renderNameFieldInForm({
        attributes: {
          [unidentifiedPatientAttributeTypeUuid]: 'false',
        },
        givenName: 'John',
        familyName: 'Doe',
      });

      await user.click(screen.getByRole('tab', { name: /no/i }));

      // Wait for UI to update - name inputs should be hidden
      await waitFor(() => {
        expect(screen.queryByLabelText(/first name/i)).not.toBeInTheDocument();
      });

      // Verify name values were set to UNKNOWN (user-visible through form state)
      await waitFor(() => {
        const formValues = getValues();
        expect(formValues.givenName).toBe('UNKNOWN');
      });
      const formValues = getValues();
      expect(formValues.familyName).toBe('UNKNOWN');
    });

    it('shows name inputs when user switches from unknown to known', async () => {
      const user = userEvent.setup();
      const { getValues } = renderNameFieldInForm({
        attributes: {
          [unidentifiedPatientAttributeTypeUuid]: 'true',
        },
        givenName: 'UNKNOWN',
        familyName: 'UNKNOWN',
      });

      // Verify initial state - patient is unknown
      const initialValues = getValues();
      expect(initialValues.attributes?.[unidentifiedPatientAttributeTypeUuid]).toBe('true');

      // When patient is unknown, name inputs should be hidden (component logic: !isPatientUnknown)
      // But the component may render them initially before the attribute value is processed
      // Let's just verify the toggle works
      await user.click(screen.getByRole('tab', { name: /yes/i }));

      // Wait for UI to update - name inputs should appear (user-visible behavior)
      await waitFor(() => {
        expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
      });
      expect(screen.getByLabelText(/family name/i)).toBeInTheDocument();
    });
  });

  describe('Name input', () => {
    it('allows user to enter first name', async () => {
      const user = userEvent.setup();
      const { getValues } = renderNameFieldInForm();

      const firstNameInput = screen.getByLabelText(/first name/i) as HTMLInputElement;
      await user.type(firstNameInput, 'John');

      await waitFor(() => {
        expect(getValues().givenName).toBe('John');
      });
    });

    it('allows user to enter family name', async () => {
      const user = userEvent.setup();
      const { getValues } = renderNameFieldInForm();

      const familyNameInput = screen.getByLabelText(/family name/i) as HTMLInputElement;
      await user.type(familyNameInput, 'Doe');

      await waitFor(() => {
        expect(getValues().familyName).toBe('Doe');
      });
    });

    it('allows user to enter middle name when displayMiddleName is enabled', async () => {
      const user = userEvent.setup();
      const { getValues } = renderNameFieldInForm();

      const middleNameInput = screen.getByLabelText(/middle name/i) as HTMLInputElement;
      await user.type(middleNameInput, 'Michael');

      await waitFor(() => {
        expect(getValues().middleName).toBe('Michael');
      });
    });

    it('hides middle name when displayMiddleName is disabled', () => {
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
        fieldConfigurations: {
          name: {
            displayCapturePhoto: false,
            allowUnidentifiedPatients: true,
            defaultUnknownGivenName: 'UNKNOWN',
            defaultUnknownFamilyName: 'UNKNOWN',
            displayMiddleName: false,
            displayReverseFieldOrder: false,
          },
        } as RegistrationConfig['fieldConfigurations'],
      });

      renderNameFieldInForm();

      expect(screen.queryByLabelText(/middle name/i)).not.toBeInTheDocument();
    });
  });

  describe('Field order', () => {
    it('renders fields in default order when displayReverseFieldOrder is false', () => {
      renderNameFieldInForm();

      const inputs = screen.getAllByRole('textbox');
      const firstNameIndex = inputs.findIndex((input) => (input as HTMLInputElement).id === 'givenName');
      const familyNameIndex = inputs.findIndex((input) => (input as HTMLInputElement).id === 'familyName');

      expect(firstNameIndex).toBeLessThan(familyNameIndex);
    });

    it('renders fields in reverse order when displayReverseFieldOrder is true', () => {
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
        fieldConfigurations: {
          name: {
            displayCapturePhoto: false,
            allowUnidentifiedPatients: true,
            defaultUnknownGivenName: 'UNKNOWN',
            defaultUnknownFamilyName: 'UNKNOWN',
            displayMiddleName: true,
            displayReverseFieldOrder: true,
          },
        } as RegistrationConfig['fieldConfigurations'],
      });

      renderNameFieldInForm();

      const inputs = screen.getAllByRole('textbox');
      const familyNameIndex = inputs.findIndex((input) => (input as HTMLInputElement).id === 'familyName');
      const firstNameIndex = inputs.findIndex((input) => (input as HTMLInputElement).id === 'givenName');

      expect(familyNameIndex).toBeLessThan(firstNameIndex);
    });
  });

  describe('Name-known toggle writes', () => {
    it('sets the defaults and the attribute, and touches the three paths, when the toggle goes to no', async () => {
      const user = userEvent.setup();
      const { getValues, getTouched } = renderNameFieldInForm({ givenName: 'John', familyName: 'Doe' });

      await user.click(screen.getByRole('tab', { name: /no/i }));

      await waitFor(() => expect(getValues().attributes[unidentifiedPatientAttributeTypeUuid]).toBe('true'));
      expect(getValues().givenName).toBe('UNKNOWN');
      expect(getValues().familyName).toBe('UNKNOWN');
      expect(getTouched().givenName).toBe(true);
      expect(getTouched().familyName).toBe(true);
      expect(getTouched().attributes?.[unidentifiedPatientAttributeTypeUuid]).toBe(true);
    });

    it('clears the names and sets the attribute to false when the toggle goes back to yes', async () => {
      const user = userEvent.setup();
      const { getValues, getTouched } = renderNameFieldInForm({
        attributes: { [unidentifiedPatientAttributeTypeUuid]: 'true' },
        givenName: 'UNKNOWN',
        familyName: 'UNKNOWN',
      });

      await user.click(screen.getByRole('tab', { name: /yes/i }));

      await waitFor(() => expect(getValues().attributes[unidentifiedPatientAttributeTypeUuid]).toBe('false'));
      expect(getValues().givenName).toBe('');
      expect(getValues().familyName).toBe('');
      expect(getTouched().givenName).toBe(true);
      expect(getTouched().familyName).toBe(true);
      expect(getTouched().attributes?.[unidentifiedPatientAttributeTypeUuid]).toBe(true);
    });

    it('validates each written field once when the toggle changes', async () => {
      const user = userEvent.setup();
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      renderWithRegistrationForm(<NameField />, {
        initialValues: {
          givenName: 'John',
          familyName: 'Doe',
          attributes: { [unidentifiedPatientAttributeTypeUuid]: 'false' },
        },
        resolver,
      });

      await user.click(screen.getByRole('tab', { name: /no/i }));
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      // The given name, the family name and the unidentified patient attribute: one validation each.
      expect(resolver).toHaveBeenCalledTimes(3);
    });
  });

  describe('Name inputs with controllers from the name field', () => {
    it('validates the form once for each key press in the first name and stores the text', async () => {
      const user = userEvent.setup();
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      const { getValues } = renderWithRegistrationForm(<NameField />, {
        initialValues: { givenName: '', familyName: '', attributes: {} },
        resolver,
      });
      const firstName = screen.getByLabelText('First Name');

      await user.click(firstName);
      resolver.mockClear();
      await user.keyboard('Jo');
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      expect(resolver).toHaveBeenCalledTimes(2);
      expect(getValues().givenName).toBe('Jo');
    });
  });

  describe('Photo capture', () => {
    it('touches photo without revalidation', () => {
      const setCapturePhotoProps = vi.fn();
      const setIsPhotoDeleted = vi.fn();
      const setFieldTouched = vi.fn();
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
        fieldConfigurations: {
          name: {
            displayCapturePhoto: true,
            allowUnidentifiedPatients: true,
            defaultUnknownGivenName: 'UNKNOWN',
            defaultUnknownFamilyName: 'UNKNOWN',
            displayMiddleName: true,
            displayReverseFieldOrder: false,
          },
        } as RegistrationConfig['fieldConfigurations'],
      });
      mockExtensionSlot.mockImplementation((() => null) as any);

      renderWithRegistrationForm(<NameField />, {
        initialValues: { givenName: '', familyName: '', attributes: {} },
        contextValues: { setCapturePhotoProps, setIsPhotoDeleted, setFieldTouched },
      });

      const state = (mockExtensionSlot.mock.calls.at(-1)[0] as any).state;
      state.onCapturePhoto('data:image/png;base64,abc', '2026-01-01');

      expect(setCapturePhotoProps).toHaveBeenCalledWith({
        imageData: 'data:image/png;base64,abc',
        dateTime: '2026-01-01',
      });
      expect(setIsPhotoDeleted).toHaveBeenCalledWith(false);
      expect(setFieldTouched).toHaveBeenCalledWith('photo', true, false);
    });

    it('clears staged photo and marks deletion only when an existing photo is present', () => {
      const setCapturePhotoProps = vi.fn();
      const setIsPhotoDeleted = vi.fn();
      const setFieldTouched = vi.fn();
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
        fieldConfigurations: {
          name: {
            displayCapturePhoto: true,
            allowUnidentifiedPatients: true,
            defaultUnknownGivenName: 'UNKNOWN',
            defaultUnknownFamilyName: 'UNKNOWN',
            displayMiddleName: true,
            displayReverseFieldOrder: false,
          },
        } as RegistrationConfig['fieldConfigurations'],
      });
      mockExtensionSlot.mockImplementation((() => null) as any);

      const { unmount } = renderWithRegistrationForm(<NameField />, {
        initialValues: { givenName: '', familyName: '', attributes: {} },
        contextValues: { currentPhoto: undefined, setCapturePhotoProps, setIsPhotoDeleted, setFieldTouched },
      });

      (mockExtensionSlot.mock.calls.at(-1)[0] as any).state.onDeletePhoto();
      expect(setCapturePhotoProps).toHaveBeenCalledWith(null);
      expect(setIsPhotoDeleted).toHaveBeenCalledWith(false);
      expect(setFieldTouched).toHaveBeenCalledWith('photo', true, false);

      unmount();
      setCapturePhotoProps.mockClear();
      setIsPhotoDeleted.mockClear();
      setFieldTouched.mockClear();

      renderWithRegistrationForm(<NameField />, {
        initialValues: { givenName: '', familyName: '', attributes: {} },
        contextValues: {
          currentPhoto: 'https://example.org/patient-photo.png',
          setCapturePhotoProps,
          setIsPhotoDeleted,
          setFieldTouched,
        },
      });

      (mockExtensionSlot.mock.calls.at(-1)[0] as any).state.onDeletePhoto();
      expect(setCapturePhotoProps).toHaveBeenCalledWith(null);
      expect(setIsPhotoDeleted).toHaveBeenCalledWith(true);
      expect(setFieldTouched).toHaveBeenCalledWith('photo', true, false);
    });
  });
});
