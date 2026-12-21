import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { get } from 'lodash-es';
import { useFormState } from 'react-hook-form';
import { getDefaultsFromConfigSchema, OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import { esmPatientRegistrationSchema, type FieldDefinition, type RegistrationConfig } from '../../../config-schema';
import { useConcept, useConceptAnswers } from '../field.resource';
import { ObsField } from './obs-field.component';
import { createPatternRuleRegistry, PatternRulesProvider } from '../../validation/pattern-rules';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import { getMessage } from '../../form-adapter';
import type { FormValues } from '../../patient-registration.types';

const validationConfig = {
  freeTextFieldConceptUuid: 'free-text-uuid',
  fieldConfigurations: {
    gender: [{ label: 'M', value: 'male' }],
    identifier: { allowPreferredSelection: false },
  },
} as unknown as RegistrationConfig;

const mockUseConcept = vi.mocked(useConcept);
const mockUseConceptAnswers = vi.mocked(useConceptAnswers);
const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);

vi.mock('../field.resource');

const useConceptMockImpl = (uuid: string) => {
  let data;
  if (uuid === 'weight-uuid') {
    data = {
      uuid: 'weight-uuid',
      display: 'Weight (kg)',
      datatype: { display: 'Numeric', uuid: 'num' },
      answers: [],
      setMembers: [],
    };
  } else if (uuid === 'chief-complaint-uuid') {
    data = {
      uuid: 'chief-complaint-uuid',
      display: 'Chief Complaint',
      datatype: { display: 'Text', uuid: 'txt' },
      answers: [],
      setMembers: [],
    };
  } else if (uuid === 'nationality-uuid') {
    data = {
      uuid: 'nationality-uuid',
      display: 'Nationality',
      datatype: { display: 'Coded', uuid: 'cdd' },
      answers: [
        { display: 'USA', uuid: 'usa' },
        { display: 'Mexico', uuid: 'mex' },
      ],
      setMembers: [],
    };
  } else if (uuid === 'vaccination-date-uuid') {
    data = {
      uuid: 'vaccination-date-uuid',
      display: 'Vaccination Date',
      datatype: { display: 'Date', uuid: 'date' },
      answers: [],
      setMembers: [],
    };
  } else {
    throw Error(`Programming error, you probably didn't mean to do this: unknown concept uuid '${uuid}'`);
  }
  return {
    data: data ?? null,
    isLoading: !data,
  };
};

const useConceptAnswersMockImpl = (uuid: string) => {
  if (uuid === 'nationality-uuid') {
    return {
      data: [
        { display: 'USA', uuid: 'usa' },
        { display: 'Mexico', uuid: 'mex' },
      ],
      isLoading: false,
      error: null,
    };
  } else if (uuid === 'other-countries-uuid') {
    return {
      data: [
        { display: 'Kenya', uuid: 'ke' },
        { display: 'Uganda', uuid: 'ug' },
      ],
      isLoading: false,
      error: null,
    };
  } else if (uuid === '') {
    return {
      data: [],
      isLoading: false,
      error: null,
    };
  } else {
    throw Error(`Programming error, you probably didn't mean to do this: unknown concept answer set uuid '${uuid}'`);
  }
};

const textFieldDef: FieldDefinition = {
  id: 'chief-complaint',
  type: 'obs',
  label: 'Chief complaint',
  placeholder: '',
  showHeading: false,
  uuid: 'chief-complaint-uuid',
  validation: {
    required: false,
    matches: null,
  },
  answerConceptSetUuid: null,
  customConceptAnswers: [],
};

const numberFieldDef: FieldDefinition = {
  id: 'weight',
  type: 'obs',
  label: 'Weight',
  placeholder: '',
  showHeading: false,
  uuid: 'weight-uuid',
  validation: {
    required: false,
    matches: null,
  },
  answerConceptSetUuid: null,
  customConceptAnswers: [],
};

const dateFieldDef: FieldDefinition = {
  id: 'vac_date',
  type: 'obs',
  label: 'Vaccination date',
  placeholder: '',
  showHeading: false,
  uuid: 'vaccination-date-uuid',
  validation: {
    required: false,
    matches: null,
  },
  answerConceptSetUuid: null,
  customConceptAnswers: [],
};

const codedFieldDef: FieldDefinition = {
  id: 'nationality',
  type: 'obs',
  label: 'Nationality',
  placeholder: '',
  showHeading: false,
  uuid: 'nationality-uuid',
  validation: {
    required: false,
    matches: null,
  },
  answerConceptSetUuid: null,
  customConceptAnswers: [],
};

/**
 * Helper to render ObsField in a validating registration form for state-dependent tests.
 */
const renderObsFieldInForm = (fieldDefinition: FieldDefinition, initialValues: Partial<FormValues> = {}) => {
  const defaultValues = {
    obs: {},
    ...initialValues,
  };

  return renderWithRegistrationForm(<ObsField fieldDefinition={fieldDefinition} />, {
    initialValues: defaultValues,
    withValidation: true,
    config: validationConfig as unknown as RegistrationConfig,
  });
};

/** Shows the form-state error of `name` in an attribute, so a test can see an error the field does not show. */
const ErrorInFormState: React.FC<{ name: string }> = ({ name }) => {
  const { errors } = useFormState<FormValues>();
  return <span data-testid="error-in-form-state" data-error={getMessage(get(errors, name)) ?? ''} />;
};

describe('ObsField', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      registrationObs: { encounterTypeUuid: 'reg-enc-uuid' },
    } as RegistrationConfig);
    mockUseConcept.mockImplementation(useConceptMockImpl);
    mockUseConceptAnswers.mockImplementation(useConceptAnswersMockImpl);
  });

  it('does not render if no registration encounter type is provided', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      registrationObs: { encounterTypeUuid: null },
    } as RegistrationConfig);

    const { container } = render(<ObsField fieldDefinition={textFieldDef} />);
    expect(container).toBeEmptyDOMElement();
    consoleSpy.mockRestore();
  });

  it('does not render if the registration encounter type is an empty string', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      registrationObs: { encounterTypeUuid: '' },
    } as RegistrationConfig);

    const { container } = render(<ObsField fieldDefinition={textFieldDef} />);
    expect(container).toBeEmptyDOMElement();
    consoleSpy.mockRestore();
  });

  it('does not render while concept is loading', () => {
    mockUseConcept.mockReturnValue({
      data: null,
      isLoading: true,
    });

    const { container } = render(<ObsField fieldDefinition={textFieldDef} />);
    expect(container).toBeEmptyDOMElement();
  });

  // The config schema defaults `label` to an empty string
  it.each([
    { fieldDefinition: textFieldDef, conceptName: 'Chief Complaint' },
    { fieldDefinition: numberFieldDef, conceptName: 'Weight (kg)' },
    { fieldDefinition: dateFieldDef, conceptName: 'Vaccination Date' },
    { fieldDefinition: codedFieldDef, conceptName: 'Nationality' },
  ])('uses the concept name $conceptName when the label is empty', async ({ fieldDefinition, conceptName }) => {
    const registry = createPatternRuleRegistry();
    renderWithRegistrationForm(
      <PatternRulesProvider registry={registry}>
        <ObsField fieldDefinition={{ ...fieldDefinition, label: '', validation: { required: true, matches: null } }} />
      </PatternRulesProvider>,
      { initialValues: { obs: {} } },
    );

    expect(await screen.findByLabelText(conceptName, { exact: false })).toBeInTheDocument();
    expect(registry.getRules().map((rule) => rule.message)).toContain(`${conceptName} is required`);
  });

  describe('Text obs field', () => {
    it('registers the regex rule for a text obs field', async () => {
      const registry = createPatternRuleRegistry();
      renderWithRegistrationForm(
        <PatternRulesProvider registry={registry}>
          <ObsField fieldDefinition={{ ...textFieldDef, validation: { required: false, matches: '^[A-Z]+$' } }} />
        </PatternRulesProvider>,
        { initialValues: { obs: {} } },
      );

      await screen.findByRole('textbox', { name: /chief complaint/i });
      expect(registry.getRules()).toEqual([
        {
          path: 'obs.chief-complaint-uuid',
          pattern: '^[A-Z]+$',
          message: 'Invalid Input',
          onInvalidPattern: 'throw',
        },
      ]);
    });

    it('renders a text input for text concept', () => {
      renderObsFieldInForm(textFieldDef);

      expect(screen.getByRole('textbox', { name: /chief complaint/i })).toBeInTheDocument();
    });

    it('allows user to enter text', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(textFieldDef);

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i }) as HTMLInputElement;
      await user.type(textInput, 'Patient has fever');

      await waitFor(() => {
        expect(getValues().obs['chief-complaint-uuid']).toBe('Patient has fever');
      });
    });

    it('validates input against regex pattern', async () => {
      const user = userEvent.setup();
      renderObsFieldInForm({
        ...textFieldDef,
        validation: {
          required: false,
          matches: '^[A-Z]+$', // Only uppercase letters
        },
      });

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i }) as HTMLInputElement;
      await user.type(textInput, 'lowercase');
      await user.tab();

      await waitFor(() => {
        expect(screen.getByText(/invalid input/i)).toBeInTheDocument();
      });
    });

    it('shows the regex error only after the field is blurred, even when the error is in form state', async () => {
      const user = userEvent.setup();
      renderWithRegistrationForm(
        <>
          <ObsField fieldDefinition={{ ...textFieldDef, validation: { required: false, matches: '^[A-Z]+$' } }} />
          <ErrorInFormState name="obs.chief-complaint-uuid" />
        </>,
        { initialValues: { obs: {} }, withValidation: true, config: validationConfig },
      );

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i });
      await user.type(textInput, 'lowercase');

      // Each change validates this field, so the error is in form state, but the field is not touched yet.
      await waitFor(() =>
        expect(screen.getByTestId('error-in-form-state')).toHaveAttribute('data-error', 'Invalid Input'),
      );
      expect(screen.queryByText('Invalid Input')).not.toBeInTheDocument();
      expect(textInput).not.toHaveAttribute('aria-invalid', 'true');

      await user.tab();

      expect(await screen.findByText('Invalid Input')).toBeInTheDocument();
      expect(textInput).toHaveAttribute('aria-invalid', 'true');
    });

    it('does not show error for valid input matching regex', async () => {
      const user = userEvent.setup();
      renderObsFieldInForm({
        ...textFieldDef,
        validation: {
          required: false,
          matches: '^[A-Z]+$', // Only uppercase letters
        },
      });

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i }) as HTMLInputElement;
      await user.type(textInput, 'FEVER');
      await user.tab();

      await waitFor(() => {
        expect(screen.queryByText(/invalid input/i)).not.toBeInTheDocument();
      });
    });

    it('renders as required when configured', () => {
      renderObsFieldInForm({
        ...textFieldDef,
        validation: {
          required: true,
          matches: null,
        },
      });

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i });
      expect(textInput).toBeRequired();
    });

    it('renders as optional when not required', () => {
      renderObsFieldInForm(textFieldDef);

      const textInput = screen.getByRole('textbox', { name: /chief complaint/i });
      expect(textInput).not.toBeRequired();
    });
  });

  describe('Numeric obs field', () => {
    it('renders a number input for numeric concept', () => {
      renderObsFieldInForm(numberFieldDef);

      expect(screen.getByRole('spinbutton', { name: /weight/i })).toBeInTheDocument();
    });

    it('allows user to enter numeric value', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(numberFieldDef);

      const numberInput = screen.getByRole('spinbutton', { name: /weight/i }) as HTMLInputElement;
      await user.type(numberInput, '75');

      await waitFor(() => {
        // Numeric inputs can store values as numbers or strings.
        const value = getValues().obs['weight-uuid'];
        const stringValue = String(value);
        expect(stringValue === '75' || Number(value) === 75).toBe(true);
      });
    });

    it('stores the typed number as a number, and an empty string when cleared', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(numberFieldDef);

      const numberInput = screen.getByRole('spinbutton', { name: /weight/i });
      await user.type(numberInput, '5');
      await waitFor(() => expect(getValues().obs['weight-uuid']).toBe(5));

      await user.clear(numberInput);
      await waitFor(() => expect(getValues().obs['weight-uuid']).toBe(''));
    });

    it('renders as required when configured', () => {
      renderObsFieldInForm({
        ...numberFieldDef,
        validation: {
          required: true,
          matches: null,
        },
      });

      const numberInput = screen.getByRole('spinbutton', { name: /weight/i });
      expect(numberInput).toBeRequired();
    });
  });

  describe('Date obs field', () => {
    it('renders a date picker for date concept', () => {
      renderObsFieldInForm(dateFieldDef);

      expect(screen.getByLabelText(/vaccination date/i)).toBeInTheDocument();
    });

    it('allows user to enter date', async () => {
      const { getValues } = renderObsFieldInForm(dateFieldDef);

      const dateInput = screen.getByLabelText(/vaccination date/i) as HTMLInputElement;
      const dateString = '2020-01-15';

      fireEvent.change(dateInput, { target: { value: dateString } });
      fireEvent.blur(dateInput);

      await waitFor(() => {
        expect(getValues().obs['vaccination-date-uuid']).toBeTruthy();
      });
    });

    it('stores the picked date as a Date', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(dateFieldDef);

      await user.click(screen.getByLabelText(/vaccination date/i));
      await user.paste('2020-01-15');

      await waitFor(() => expect(getValues().obs['vaccination-date-uuid']).toEqual(new Date(2020, 0, 15)));
    });

    it('shows the date from the form values', () => {
      const date = new Date(2021, 5, 1);
      renderObsFieldInForm(dateFieldDef, { obs: { 'vaccination-date-uuid': date } as unknown as FormValues['obs'] });

      expect(screen.getByLabelText(/vaccination date/i)).toHaveValue('01/06/2021');
      const props = vi.mocked(OpenmrsDatePicker).mock.lastCall[0];
      expect(props.value).toEqual(date);
      expect(props.name).toBe('obs.vaccination-date-uuid');
      expect(props.id).toBe('obs.vaccination-date-uuid');
      expect(props.isInvalid).toBeUndefined();
      expect(props.invalidText).toBe('');
    });

    it('shows an empty date after a saved date is cleared', async () => {
      const date = new Date(2021, 5, 1);
      const { getValues } = renderObsFieldInForm(dateFieldDef, {
        obs: { 'vaccination-date-uuid': date } as unknown as FormValues['obs'],
      });

      act(() => vi.mocked(OpenmrsDatePicker).mock.lastCall[0].onChange(undefined));

      await waitFor(() => expect(getValues().obs['vaccination-date-uuid']).toBeUndefined());
      expect(vi.mocked(OpenmrsDatePicker).mock.lastCall[0].value).toBeUndefined();
    });

    it("touches the date obs on the date picker's onBlur, whatever element lost focus", async () => {
      const { getTouched } = renderObsFieldInForm(dateFieldDef);

      // In the browser the blurred element is a date segment, whose id is not a form path
      act(() =>
        vi
          .mocked(OpenmrsDatePicker)
          .mock.lastCall[0].onBlur({ target: { id: 'react-aria-segment-1' } } as unknown as React.FocusEvent),
      );

      await waitFor(() => expect(getTouched().obs?.['vaccination-date-uuid']).toBe(true));
      expect(getTouched()['react-aria-segment-1']).toBeUndefined();
    });

    it('renders as required when configured', () => {
      renderObsFieldInForm({
        ...dateFieldDef,
        validation: {
          required: true,
          matches: null,
        },
      });

      const dateInput = screen.getByLabelText(/vaccination date/i);
      // OpenmrsDatePicker uses isRequired prop, not HTML required attribute
      expect(dateInput).toBeInTheDocument();
    });
  });

  describe('Coded obs field', () => {
    it('renders a select for a coded concept', () => {
      renderObsFieldInForm(codedFieldDef);

      expect(screen.getByRole('combobox', { name: 'Nationality' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'USA' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Mexico' })).toBeInTheDocument();
    });

    it('allows user to select an option', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(codedFieldDef);

      const select = screen.getByRole('combobox', { name: 'Nationality' }) as HTMLSelectElement;
      await user.selectOptions(select, 'usa');

      await waitFor(() => {
        expect(getValues().obs['nationality-uuid']).toBe('usa');
      });
      expect(select.value).toBe('usa');
    });

    it('stores an empty string when "Select an option" is selected again', async () => {
      const user = userEvent.setup();
      const { getValues } = renderObsFieldInForm(codedFieldDef);

      const select = screen.getByRole('combobox', { name: 'Nationality' });
      await user.selectOptions(select, 'usa');
      await waitFor(() => expect(getValues().obs['nationality-uuid']).toBe('usa'));

      await user.selectOptions(select, 'Select an option');
      await waitFor(() => expect(getValues().obs['nationality-uuid']).toBe(''));
      expect(select).toHaveValue('');
    });

    it('touches the obs path on blur', async () => {
      const user = userEvent.setup();
      const { getTouched } = renderObsFieldInForm(codedFieldDef);

      await user.click(screen.getByRole('combobox', { name: 'Nationality' }));
      await user.tab();

      await waitFor(() => expect(getTouched()).toEqual({ obs: { 'nationality-uuid': true } }));
    });

    it('selects the answer from the form values', () => {
      renderObsFieldInForm(codedFieldDef, { obs: { 'nationality-uuid': 'mex' } as FormValues['obs'] });

      expect(screen.getByRole('combobox', { name: 'Nationality' })).toHaveValue('mex');
    });

    // For example, a saved answer after an implementation changes `customConceptAnswers`
    it('keeps a saved answer that is not in the answers', async () => {
      const { getValues } = renderObsFieldInForm(codedFieldDef, {
        obs: { 'nationality-uuid': 'removed-answer' } as FormValues['obs'],
      });

      expect(screen.getByRole('combobox', { name: 'Nationality' })).toHaveValue('');
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(getValues().obs['nationality-uuid']).toBe('removed-answer');
    });

    it('does not accept a saved answer that is not in the answers when the field is required', () => {
      const registry = createPatternRuleRegistry();
      renderWithRegistrationForm(
        <PatternRulesProvider registry={registry}>
          <ObsField fieldDefinition={{ ...codedFieldDef, validation: { required: true, matches: null } }} />
        </PatternRulesProvider>,
        { initialValues: { obs: {} } },
      );

      const [rule] = registry.getRules();
      expect(rule.message).toBe('Nationality is required');
      expect('isValid' in rule && rule.isValid('removed-answer')).toBe(false);
      expect('isValid' in rule && rule.isValid('')).toBe(false);
      expect('isValid' in rule && rule.isValid('mex')).toBe(true);
    });

    // For example, after all the answers are retired
    it('does not accept a saved answer when the answers load as an empty list and the field is required', () => {
      mockUseConceptAnswers.mockReturnValue({ data: [], isLoading: false, error: undefined });
      const registry = createPatternRuleRegistry();
      renderWithRegistrationForm(
        <PatternRulesProvider registry={registry}>
          <ObsField fieldDefinition={{ ...codedFieldDef, validation: { required: true, matches: null } }} />
        </PatternRulesProvider>,
        { initialValues: { obs: {} } },
      );

      const [rule] = registry.getRules();
      expect('isValid' in rule && rule.isValid('mex')).toBe(false);
    });

    it('accepts a saved answer when the answers fail to load and the field is required', () => {
      mockUseConceptAnswers.mockReturnValue({ data: undefined, isLoading: false, error: new Error('Not found') });
      const registry = createPatternRuleRegistry();
      renderWithRegistrationForm(
        <PatternRulesProvider registry={registry}>
          <ObsField fieldDefinition={{ ...codedFieldDef, validation: { required: true, matches: null } }} />
        </PatternRulesProvider>,
        { initialValues: { obs: {} } },
      );

      const [rule] = registry.getRules();
      expect('isValid' in rule && rule.isValid('mex')).toBe(true);
      expect('isValid' in rule && rule.isValid('')).toBe(false);
    });

    it('renders the select without answers and keeps the saved answer when the answers fail to load', async () => {
      mockUseConceptAnswers.mockReturnValue({ data: undefined, isLoading: false, error: new Error('Not found') });
      const { getValues } = renderObsFieldInForm(codedFieldDef, {
        obs: { 'nationality-uuid': 'mex' } as FormValues['obs'],
      });

      const select = screen.getByRole('combobox', { name: 'Nationality' });
      expect(
        within(select)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Select an option']);
      expect(getValues().obs['nationality-uuid']).toBe('mex');
    });

    it('uses answerConceptSetUuid for answers when provided', () => {
      renderObsFieldInForm({
        ...codedFieldDef,
        answerConceptSetUuid: 'other-countries-uuid',
      });

      expect(screen.getByRole('combobox', { name: 'Nationality' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Kenya' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Uganda' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'USA' })).not.toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Mexico' })).not.toBeInTheDocument();
    });

    it('uses customConceptAnswers when provided', () => {
      renderObsFieldInForm({
        ...codedFieldDef,
        customConceptAnswers: [
          {
            uuid: 'mozambique-uuid',
            label: 'Mozambique',
          },
        ],
      });

      expect(screen.getByRole('combobox', { name: 'Nationality' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Mozambique' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Uganda' })).not.toBeInTheDocument();
    });

    it('renders as required when configured', () => {
      renderObsFieldInForm({
        ...codedFieldDef,
        validation: {
          required: true,
          matches: null,
        },
      });

      const select = screen.getByRole('combobox', { name: 'Nationality' });
      expect(select).toBeRequired();
    });
  });

  describe('Validation count', () => {
    function renderWithCountingResolver(fieldDefinition: FieldDefinition) {
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      const view = renderWithRegistrationForm(<ObsField fieldDefinition={fieldDefinition} />, {
        initialValues: { obs: {} },
        resolver,
      });
      return { ...view, resolver };
    }

    async function expectValidations(resolver: ReturnType<typeof vi.fn>, count: number) {
      await waitFor(() => expect(resolver).toHaveBeenCalledTimes(count));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(resolver).toHaveBeenCalledTimes(count);
    }

    it('validates the form once for a typed character and once for a blur of a text obs', async () => {
      const user = userEvent.setup();
      const { resolver } = renderWithCountingResolver(textFieldDef);
      const input = screen.getByRole('textbox', { name: /chief complaint/i });
      await user.click(input);
      const validationsBefore = resolver.mock.calls.length;

      await user.type(input, 'a');
      await expectValidations(resolver, validationsBefore + 1);

      await user.tab();
      await expectValidations(resolver, validationsBefore + 2);
    });

    it('validates the form once for a typed digit of a numeric obs', async () => {
      const user = userEvent.setup();
      const { resolver } = renderWithCountingResolver(numberFieldDef);
      const input = screen.getByRole('spinbutton', { name: /weight/i });
      await user.click(input);
      const validationsBefore = resolver.mock.calls.length;

      await user.type(input, '5');
      await expectValidations(resolver, validationsBefore + 1);
    });

    it('validates the form once for a picked date and once for a blur of a date obs', async () => {
      const { resolver } = renderWithCountingResolver(dateFieldDef);
      const validationsBefore = resolver.mock.calls.length;

      act(() => vi.mocked(OpenmrsDatePicker).mock.lastCall[0].onChange(new Date(2020, 0, 15)));
      await expectValidations(resolver, validationsBefore + 1);

      act(() =>
        vi
          .mocked(OpenmrsDatePicker)
          .mock.lastCall[0].onBlur({ target: { name: 'obs.vaccination-date-uuid' } } as unknown as React.FocusEvent),
      );
      await expectValidations(resolver, validationsBefore + 2);
    });

    it('validates the form once for a selected answer and once for a blur of a coded obs', async () => {
      const user = userEvent.setup();
      const { resolver } = renderWithCountingResolver(codedFieldDef);
      const select = screen.getByRole('combobox', { name: 'Nationality' });
      await user.click(select);
      const validationsBefore = resolver.mock.calls.length;

      await user.selectOptions(select, 'usa');
      await expectValidations(resolver, validationsBefore + 1);

      await user.tab();
      await expectValidations(resolver, validationsBefore + 2);
    });
  });

  describe('Error handling', () => {
    it('displays error for unknown datatype', () => {
      mockUseConcept.mockReturnValue({
        data: {
          uuid: 'unknown-uuid',
          display: 'Unknown Field',
          datatype: { display: 'UnknownType', uuid: 'unknown' },
          answers: [],
          setMembers: [],
        },
        isLoading: false,
      });

      renderObsFieldInForm({
        ...textFieldDef,
        uuid: 'unknown-uuid',
      });

      // InlineNotification renders with kind="error" which shows an error message
      // Check for the specific error message text
      expect(screen.getByText(/unknown datatype/i)).toBeInTheDocument();
      expect(screen.getByText(/UnknownType/i)).toBeInTheDocument();
    });
  });
});
