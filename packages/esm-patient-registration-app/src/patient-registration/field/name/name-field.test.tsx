import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, screen, waitFor } from '@testing-library/react';
import { ExtensionSlot, getDefaultsFromConfigSchema, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { type RegistrationConfig, esmPatientRegistrationSchema } from '../../../config-schema';
import { getNameTemplateLayout, NameField, unidentifiedPatientAttributeTypeUuid } from './name-field.component';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import { createRegistrationResolver } from '../../registration-resolver';
import { getValidationSchema } from '../../validation/patient-registration-validation';
import type { FormValues, NameTemplate } from '../../patient-registration.types';

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockExtensionSlot = vi.mocked(ExtensionSlot);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);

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
        contextValues: { setCapturePhotoProps, setFieldTouched },
      });

      const state = (mockExtensionSlot.mock.calls.at(-1)[0] as any).state;
      state.onCapturePhoto('data:image/png;base64,abc', '2026-01-01');

      expect(setCapturePhotoProps).toHaveBeenCalledWith({
        imageData: 'data:image/png;base64,abc',
        dateTime: '2026-01-01',
      });
      expect(setFieldTouched).toHaveBeenCalledWith('photo', true, false);
    });
  });
});

const nameToken = (codeName: string, displayText: string) => ({
  isToken: 'IS_NAME_TOKEN' as const,
  displayText,
  codeName,
  displaySize: '30',
});

// As returned by GET /nametemplate/latinamerica, with labels translated by the backend
const latinAmericaNameTemplate: NameTemplate = {
  displayName: 'Formato de Nombres en Latino America',
  codeName: 'latinamerica',
  country: null,
  lines: [
    [{ isToken: 'IS_NOT_NAME_TOKEN', displayText: '' }, nameToken('givenName', 'Primer nombre')],
    [{ isToken: 'IS_NOT_NAME_TOKEN', displayText: '' }, nameToken('middleName', 'Segundo nombre')],
    [{ isToken: 'IS_NOT_NAME_TOKEN', displayText: '' }, nameToken('familyName', 'Primer apellido')],
    [{ isToken: 'IS_NOT_NAME_TOKEN', displayText: '' }, nameToken('familyName2', 'Segundo apellido')],
  ],
  lineByLineFormat: ['givenName', 'middleName', 'familyName', 'familyName2'],
  nameMappings: null,
  sizeMappings: null,
  elementDefaults: null,
  elementRegex: null,
  elementRegexFormats: null,
  requiredElements: null,
};

describe('NameField with a name template', () => {
  // Each test uses its own template code name, so the SWR cache is not shared between tests
  const useNameTemplateConfig = (nameTemplate: string) =>
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      fieldConfigurations: {
        name: {
          nameTemplate,
          displayCapturePhoto: false,
          allowUnidentifiedPatients: true,
          defaultUnknownGivenName: 'UNKNOWN',
          defaultUnknownFamilyName: 'UNKNOWN',
          displayMiddleName: false,
          displayReverseFieldOrder: true,
        },
      } as RegistrationConfig['fieldConfigurations'],
    });

  const respondWithTemplate = (template: Partial<NameTemplate>) =>
    mockOpenmrsFetch.mockResolvedValue({ data: { ...latinAmericaNameTemplate, ...template } } as never);

  it('fetches the configured template and shows its fields in order, with its labels', async () => {
    useNameTemplateConfig('latinamerica');
    respondWithTemplate({});

    renderNameFieldInForm();

    await screen.findByLabelText('Segundo apellido (optional)');
    expect(mockOpenmrsFetch).toHaveBeenCalledWith('/ws/rest/v1/nametemplate/latinamerica');
    // The template sets the order and shows the middle name, even though displayMiddleName and
    // displayReverseFieldOrder say otherwise
    expect(screen.getAllByRole('textbox').map((input) => input.id)).toEqual([
      'givenName',
      'middleName',
      'familyName',
      'familyName2',
    ]);
    expect(screen.getByLabelText('Primer nombre')).toBeRequired();
    expect(screen.getByLabelText('Primer apellido')).toBeRequired();
    expect(screen.getByLabelText('Segundo nombre (optional)')).not.toBeRequired();
  });

  it('saves what the user types into a template-only field', async () => {
    const user = userEvent.setup();
    useNameTemplateConfig('latinamerica-typing');
    respondWithTemplate({});

    const { getValues } = renderNameFieldInForm();
    await user.type(await screen.findByLabelText('Segundo apellido (optional)'), 'Pérez');

    expect(getValues().familyName2).toBe('Pérez');
  });

  it('requires the name parts the template marks as required, with a message', async () => {
    const user = userEvent.setup();
    useNameTemplateConfig('latinamerica-required');
    respondWithTemplate({ requiredElements: ['familyName2'] });

    const schema = getValidationSchema(
      getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema),
      (_key, defaultValue) => defaultValue,
      undefined,
      [{ name: 'familyName2', message: 'Segundo apellido is required' }],
    );
    renderWithRegistrationForm(<NameField />, {
      initialValues: { givenName: '', familyName: '', attributes: {} },
      resolver: createRegistrationResolver(schema),
    });
    const secondFamilyName = await screen.findByLabelText('Segundo apellido');
    expect(secondFamilyName).toBeRequired();

    // Leaving the field empty validates it
    await user.click(secondFamilyName);
    await user.tab();

    expect(await screen.findByText('Segundo apellido is required')).toBeInTheDocument();
  });

  it('waits for the template before the patient can be marked as unknown', async () => {
    useNameTemplateConfig('latinamerica-delayed');
    let respond: (value: unknown) => void;
    mockOpenmrsFetch.mockReturnValue(new Promise((resolve) => (respond = resolve)) as never);

    renderNameFieldInForm();

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'No' })).not.toBeInTheDocument();

    respond({ data: latinAmericaNameTemplate });

    expect(await screen.findByRole('tab', { name: 'No' })).toBeInTheDocument();
    expect(screen.getByLabelText('Segundo apellido (optional)')).toBeInTheDocument();
  });

  it('clears every template field when the patient is marked as unknown', async () => {
    const user = userEvent.setup();
    useNameTemplateConfig('latinamerica-unknown');
    respondWithTemplate({});

    const { getValues } = renderNameFieldInForm({ familyName2: 'Pérez' });
    await screen.findByLabelText('Segundo apellido (optional)');
    await user.click(screen.getByRole('tab', { name: 'No' }));

    expect(getValues().familyName2).toBe('');
    expect(getValues().givenName).toBe('UNKNOWN');
    expect(screen.queryByLabelText('Segundo apellido (optional)')).not.toBeInTheDocument();
  });

  it('shows the default name fields when the template cannot be loaded', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    useNameTemplateConfig('missing-template');
    mockOpenmrsFetch.mockRejectedValue(new Error('Not found'));

    renderNameFieldInForm();

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    // The default fields, with displayMiddleName and displayReverseFieldOrder applied
    expect(screen.getAllByRole('textbox').map((input) => input.id)).toEqual(['familyName', 'givenName']);
    consoleError.mockRestore();
  });
});

describe('getNameTemplateLayout', () => {
  const getDefaultLabel = (name: string) => `Default ${name}`;

  it('skips name parts it does not know and repeated ones', () => {
    const layout = getNameTemplateLayout(
      {
        ...latinAmericaNameTemplate,
        lines: [[nameToken('givenName', 'Given'), nameToken('nickname', 'Nickname'), nameToken('givenName', 'Again')]],
      },
      getDefaultLabel,
    );

    expect(layout.map(({ name }) => name)).toEqual(['givenName', 'familyName']);
  });

  it('adds the given and family names when the template leaves them out, since the backend requires them', () => {
    const layout = getNameTemplateLayout(
      { ...latinAmericaNameTemplate, lines: [[nameToken('familyName2', 'Second family name')]] },
      getDefaultLabel,
    );

    expect(layout).toEqual([
      { name: 'familyName2', label: 'Second family name', required: false },
      { name: 'givenName', label: 'Default givenName', required: true },
      { name: 'familyName', label: 'Default familyName', required: true },
    ]);
  });
});
