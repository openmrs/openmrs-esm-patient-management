import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useFormContext, useFormState } from 'react-hook-form';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { usePersonAttributeType } from './person-attributes.resource';
import { useConceptAnswers } from '../field.resource';
import { PersonAttributeField } from './person-attribute-field.component';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import { useFormHelpers } from '../../form-adapter';
import type { FieldDefinition, RegistrationConfig } from '../../../config-schema';
import type { FormValues } from '../../patient-registration.types';
import type { createRegistrationResolver } from '../../registration-resolver';

vi.mock('./person-attributes.resource', async () => ({
  ...((await vi.importActual('./person-attributes.resource')) as object),
  usePersonAttributeType: vi.fn(),
}));

vi.mock('../field.resource', async () => ({
  ...((await vi.importActual('../field.resource')) as object),
  useConceptAnswers: vi.fn(),
}));

// Counts the validation runs of forms rendered with `withValidation`
const resolverCalls = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../registration-resolver', async () => {
  const actual = await vi.importActual<{ createRegistrationResolver: typeof createRegistrationResolver }>(
    '../../registration-resolver',
  );
  return {
    ...actual,
    createRegistrationResolver: (...args: Parameters<typeof createRegistrationResolver>) => {
      const resolve = actual.createRegistrationResolver(...args);
      return (...resolverArgs: Parameters<typeof resolve>) => {
        resolverCalls.count++;
        return resolve(...resolverArgs);
      };
    },
  };
});

/** Waits for `count` validation runs in total, and checks that no other run follows. */
async function expectValidations(count: number) {
  await waitFor(() => expect(resolverCalls.count).toBe(count));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(resolverCalls.count).toBe(count);
}

const validationConfig = {
  freeTextFieldConceptUuid: 'free-text-uuid',
  fieldConfigurations: {
    gender: [{ label: 'M', value: 'male' }],
    identifier: { allowPreferredSelection: false },
  },
} as unknown as RegistrationConfig;

const mockUsePersonAttributeType = vi.mocked(usePersonAttributeType);
const mockUseConceptAnswers = vi.mocked(useConceptAnswers);

const mockPersonAttributeType = {
  format: 'java.lang.String',
  display: 'Referred by',
  uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
  name: 'Referred by',
  description: 'The person who referred the patient',
};

/**
 * Helper to render PersonAttributeField in a registration form for state-dependent tests.
 */
const renderPersonAttributeFieldInForm = (
  fieldDefinition: FieldDefinition,
  initialValues: Partial<FormValues> = {},
) => {
  const defaultValues = {
    attributes: {},
    ...initialValues,
  };

  return renderWithRegistrationForm(<PersonAttributeField fieldDefinition={fieldDefinition} />, {
    initialValues: defaultValues,
  });
};

describe('PersonAttributeField', () => {
  beforeEach(() => {
    mockUsePersonAttributeType.mockReturnValue({
      data: mockPersonAttributeType,
      isLoading: false,
      error: null,
    });
  });

  describe('Loading and error states', () => {
    it('renders a skeleton if attribute type is loading', async () => {
      mockUsePersonAttributeType.mockReturnValue({
        data: null,
        isLoading: true,
        error: null,
      });

      const fieldDefinition: FieldDefinition = {
        id: 'referredBy',
        uuid: 'attribute-uuid',
        label: 'Attribute',
        showHeading: true,
        type: 'person attribute',
      };

      renderPersonAttributeFieldInForm(fieldDefinition);

      await screen.findByRole('heading', { name: /attribute/i });
      expect(screen.queryByLabelText(/referred by/i)).not.toBeInTheDocument();
    });

    it('renders an error notification if unable to fetch attribute type', () => {
      mockUsePersonAttributeType.mockReturnValue({
        data: null,
        isLoading: false,
        error: new Error('Failed to fetch attribute type'),
      });

      const fieldDefinition: FieldDefinition = {
        id: 'referredBy',
        uuid: 'attribute-uuid',
        label: 'Attribute',
        showHeading: false,
        type: 'person attribute',
      };

      renderPersonAttributeFieldInForm(fieldDefinition);

      // Check for the specific error message text
      expect(screen.getByText(/Unable to fetch person attribute type/i)).toBeInTheDocument();
    });

    it('renders an error notification if attribute type has unknown format', () => {
      mockUsePersonAttributeType.mockReturnValue({
        data: { ...mockPersonAttributeType, format: 'unknown' },
        isLoading: false,
        error: null,
      });

      const fieldDefinition: FieldDefinition = {
        id: 'referredby',
        label: 'Referred by',
        type: 'person attribute',
        uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
        validation: {
          matches: '',
          required: true,
        },
        showHeading: true,
      };

      renderPersonAttributeFieldInForm(fieldDefinition);

      // Check for the specific error message text
      expect(screen.getByText(/Patient attribute type has unknown format/i)).toBeInTheDocument();
      expect(screen.getByText(/unknown/i)).toBeInTheDocument();
    });
  });

  describe('Heading display', () => {
    it('shows heading when showHeading is true', () => {
      const fieldDefinition: FieldDefinition = {
        id: 'referredby',
        label: 'Referred by',
        type: 'person attribute',
        uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
        validation: {
          matches: '',
          required: true,
        },
        showHeading: true,
      };

      renderPersonAttributeFieldInForm(fieldDefinition);

      expect(screen.getByRole('heading', { name: /referred by/i })).toBeInTheDocument();
    });

    it('does not show heading when showHeading is false', () => {
      const fieldDefinition: FieldDefinition = {
        id: 'referredby',
        label: 'Referred by',
        type: 'person attribute',
        uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
        validation: {
          matches: '',
          required: true,
        },
        showHeading: false,
      };

      renderPersonAttributeFieldInForm(fieldDefinition);

      expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    });
  });

  describe('String format (text input)', () => {
    const textFieldDefinition: FieldDefinition = {
      id: 'referredby',
      label: 'Referred by',
      type: 'person attribute',
      uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
      validation: {
        matches: '',
        required: false,
      },
      showHeading: true,
    };

    it('renders a text input field for String format', () => {
      renderPersonAttributeFieldInForm(textFieldDefinition);

      const input = screen.getByRole('textbox', { name: /referred by/i });
      expect(input).toBeInTheDocument();
    });

    it('allows user to enter text', async () => {
      const user = userEvent.setup();
      const { getValues } = renderPersonAttributeFieldInForm(textFieldDefinition);

      const input = screen.getByRole('textbox', { name: /referred by/i }) as HTMLInputElement;
      await user.type(input, 'Dr. Smith');

      await waitFor(() => {
        expect(getValues().attributes['4dd56a75-14ab-4148-8700-1f4f704dc5b0']).toBe('Dr. Smith');
      });
    });

    it('renders as required when configured', () => {
      renderPersonAttributeFieldInForm({
        ...textFieldDefinition,
        validation: {
          matches: '',
          required: true,
        },
      });

      const input = screen.getByRole('textbox', { name: /referred by/i });
      expect(input).toBeRequired();
    });

    it('renders as optional when not required', () => {
      renderPersonAttributeFieldInForm(textFieldDefinition);

      const input = screen.getByRole('textbox', { name: /referred by/i });
      expect(input).not.toBeRequired();
    });
  });

  describe('Concept format (coded select)', () => {
    const codedFieldDefinition: FieldDefinition = {
      id: 'referredby',
      label: 'Referred by',
      type: 'person attribute',
      uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
      answerConceptSetUuid: '6682d17f-0777-45e4-a39b-93f77eb3531c',
      validation: {
        matches: '',
        required: false,
      },
      showHeading: true,
    };

    beforeEach(() => {
      mockUsePersonAttributeType.mockReturnValue({
        data: { ...mockPersonAttributeType, format: 'org.openmrs.Concept' },
        isLoading: false,
        error: null,
      });

      mockUseConceptAnswers.mockReturnValue({
        data: [
          { uuid: '1', display: 'Option 1' },
          { uuid: '2', display: 'Option 2' },
        ],
        error: null,
        isLoading: false,
      });
    });

    it('renders a select field for Concept format', () => {
      renderPersonAttributeFieldInForm(codedFieldDefinition);

      const select = screen.getByRole('combobox', { name: /referred by/i });
      expect(select).toBeInTheDocument();
      expect(screen.getByText('Option 1')).toBeInTheDocument();
      expect(screen.getByText('Option 2')).toBeInTheDocument();
    });

    it('allows user to select an option', async () => {
      const user = userEvent.setup();
      const { getValues } = renderPersonAttributeFieldInForm(codedFieldDefinition);

      const select = screen.getByRole('combobox', { name: /referred by/i }) as HTMLSelectElement;
      await user.selectOptions(select, '1');

      await waitFor(() => {
        expect(getValues().attributes['4dd56a75-14ab-4148-8700-1f4f704dc5b0']).toBe('1');
      });
      expect(select.value).toBe('1');
    });

    it('renders as required when configured', () => {
      renderPersonAttributeFieldInForm({
        ...codedFieldDefinition,
        validation: {
          matches: '',
          required: true,
        },
      });

      const select = screen.getByRole('combobox', { name: /referred by/i });
      expect(select).toBeRequired();
    });

    it('renders as optional when not required', () => {
      renderPersonAttributeFieldInForm(codedFieldDefinition);

      const select = screen.getByRole('combobox', { name: /referred by/i });
      expect(select).not.toBeRequired();
    });
  });
  describe.each(['org.openmrs.util.AttributableDate', 'java.util.Date'])('Date format (%s)', (format) => {
    const uuid = 'd2a4f9a1-3c5e-4a7b-9b1d-6f8e2c4a1b3d';
    const dateFieldDefinition: FieldDefinition = {
      id: 'dateOfFirstVisit',
      label: 'Date of first visit',
      type: 'person attribute',
      uuid,
      showHeading: false,
    };

    beforeEach(() => {
      mockUsePersonAttributeType.mockReturnValue({
        data: { ...mockPersonAttributeType, uuid, format, display: 'Date of first visit', name: 'Date of first visit' },
        isLoading: false,
        error: null,
      });
    });

    it('saves the selected date in the YYYY-MM-DD format', async () => {
      const { getValues } = renderPersonAttributeFieldInForm(dateFieldDefinition);

      fireEvent.change(screen.getByLabelText('Date of first visit'), { target: { value: '2026-09-20' } });

      await waitFor(() => expect(getValues().attributes[uuid]).toBe('2026-09-20'));
    });

    it('marks the field as touched when a date is selected', async () => {
      const { getTouched } = renderPersonAttributeFieldInForm(dateFieldDefinition);

      fireEvent.change(screen.getByLabelText('Date of first visit'), { target: { value: '2026-09-20' } });

      await waitFor(() => expect(getTouched().attributes?.[uuid]).toBe(true));
    });

    it('renders a saved date', () => {
      renderPersonAttributeFieldInForm(dateFieldDefinition, { attributes: { [uuid]: '2026-09-20' } });

      expect(screen.getByLabelText('Date of first visit')).toHaveValue('20/09/2026');
    });

    it('runs the resolver once when a date is selected', async () => {
      const user = userEvent.setup();
      const { getValues, getTouched } = renderWithRegistrationForm(
        <PersonAttributeField fieldDefinition={dateFieldDefinition} />,
        { initialValues: { attributes: {} }, withValidation: true, config: validationConfig },
      );
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      const dateInput = screen.getByLabelText('Date of first visit');
      await user.click(dateInput);
      const before = resolverCalls.count;

      await user.paste('2026-09-20');

      await waitFor(() => expect(getTouched().attributes?.[uuid]).toBe(true));
      expect(getValues().attributes[uuid]).toBe('2026-09-20');
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      // The controller's write validates, and marking the field touched adds no validation.
      expect(resolverCalls.count - before).toBe(1);
    });

    it('validates only the date attribute when a date is selected, not the whole form', async () => {
      const user = userEvent.setup();
      const ErrorsProbe = () => {
        const { errors } = useFormState<FormValues>();
        return <span data-testid="given-name-error" data-error={errors.givenName?.message ?? ''} />;
      };
      const { getValues } = renderWithRegistrationForm(
        <>
          <ErrorsProbe />
          <PersonAttributeField fieldDefinition={dateFieldDefinition} />
        </>,
        { initialValues: { attributes: {}, givenName: '' }, withValidation: true, config: validationConfig },
      );

      await user.click(screen.getByLabelText('Date of first visit'));
      await user.paste('2026-09-20');

      await waitFor(() => expect(getValues().attributes[uuid]).toBe('2026-09-20'));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      // A whole-form validation would add the error of the empty given name
      expect(screen.getByTestId('given-name-error')).toHaveAttribute('data-error', '');
    });

    it('saves an empty string when the date is cleared', async () => {
      const { getValues } = renderPersonAttributeFieldInForm(dateFieldDefinition, {
        attributes: { [uuid]: '2026-09-20' },
      });

      act(() => vi.mocked(OpenmrsDatePicker).mock.calls.at(-1)[0].onChange(null));

      await waitFor(() => expect(getValues().attributes[uuid]).toBe(''));
      expect(screen.getByLabelText('Date of first visit')).toHaveValue('');
    });

    it('renders a date set from outside the field', async () => {
      let setValue: ReturnType<typeof useFormContext<FormValues>>['setValue'];
      const Writer = () => {
        setValue = useFormContext<FormValues>().setValue;
        return null;
      };
      renderWithRegistrationForm(
        <>
          <Writer />
          <PersonAttributeField fieldDefinition={dateFieldDefinition} />
        </>,
        { initialValues: { attributes: {} } },
      );
      expect(screen.getByLabelText('Date of first visit')).toHaveValue('');

      act(() => setValue(`attributes.${uuid}` as never, '2026-09-21' as never));

      await waitFor(() => expect(screen.getByLabelText('Date of first visit')).toHaveValue('21/09/2026'));
    });

    it('passes an empty invalidText and no isInvalid while the field is untouched, also when the form has an error for the field', async () => {
      let setError: ReturnType<typeof useFormContext<FormValues>>['setError'];
      const ErrorSetter = () => {
        setError = useFormContext<FormValues>().setError;
        return null;
      };
      renderWithRegistrationForm(
        <>
          <ErrorSetter />
          <PersonAttributeField fieldDefinition={dateFieldDefinition} />
        </>,
        { initialValues: { attributes: {} } },
      );

      act(() => setError(`attributes.${uuid}` as never, { type: 'custom', message: 'Invalid date' }));

      await waitFor(() => expect(vi.mocked(OpenmrsDatePicker).mock.calls.at(-1)[0].invalidText).toBe(''));
      expect(vi.mocked(OpenmrsDatePicker).mock.calls.at(-1)[0].isInvalid).toBeUndefined();
    });

    it('shows "Required" under a required field left empty once it is touched', async () => {
      const user = userEvent.setup();
      const TouchAll = () => {
        const { setFieldTouched } = useFormHelpers();
        return (
          <button type="button" onClick={() => setFieldTouched(`attributes.${uuid}`, true)}>
            touch all
          </button>
        );
      };
      renderWithRegistrationForm(
        <>
          <TouchAll />
          <PersonAttributeField fieldDefinition={{ ...dateFieldDefinition, validation: { required: true } }} />
        </>,
        { initialValues: { attributes: {} }, withValidation: true, config: validationConfig },
      );
      expect(screen.queryByText('Required')).not.toBeInTheDocument();

      // As the registration form does for every field on submit
      await user.click(screen.getByRole('button', { name: 'touch all' }));

      expect(await screen.findByText('Required')).toBeInTheDocument();
      expect(vi.mocked(OpenmrsDatePicker).mock.calls.at(-1)[0].invalid).toBe(true);
    });

    it('does not allow future dates when allowFutureDates is false', () => {
      vi.mocked(OpenmrsDatePicker).mockClear();
      renderPersonAttributeFieldInForm({ ...dateFieldDefinition, allowFutureDates: false });

      const props = vi.mocked(OpenmrsDatePicker).mock.calls.at(-1)[0];
      expect(props.maxDate).toBeInstanceOf(Date);
      expect(props.minDate).toBeUndefined();
    });
  });

  describe('Validation count', () => {
    const fieldDefinition: FieldDefinition = {
      id: 'referredby',
      label: 'Referred by',
      type: 'person attribute',
      uuid: '4dd56a75-14ab-4148-8700-1f4f704dc5b0',
      validation: { matches: '', required: false },
      showHeading: true,
    };

    it('validates the form once for a typed character and once for a blur of a text attribute', async () => {
      const user = userEvent.setup();
      renderWithRegistrationForm(<PersonAttributeField fieldDefinition={fieldDefinition} />, {
        initialValues: { attributes: {} },
        withValidation: true,
        config: validationConfig,
      });
      const input = screen.getByRole('textbox', { name: /referred by/i });
      await user.click(input);
      const validationsBefore = resolverCalls.count;

      await user.type(input, 'a');
      await expectValidations(validationsBefore + 1);

      await user.tab();
      await expectValidations(validationsBefore + 2);
    });

    it('validates the form once for a selected answer and once for a blur of a coded attribute', async () => {
      const user = userEvent.setup();
      mockUsePersonAttributeType.mockReturnValue({
        data: { ...mockPersonAttributeType, format: 'org.openmrs.Concept' },
        isLoading: false,
        error: null,
      });
      mockUseConceptAnswers.mockReturnValue({
        data: [
          { uuid: '1', display: 'Option 1' },
          { uuid: '2', display: 'Option 2' },
        ],
        error: null,
        isLoading: false,
      });
      renderWithRegistrationForm(
        <PersonAttributeField
          fieldDefinition={{ ...fieldDefinition, answerConceptSetUuid: '6682d17f-0777-45e4-a39b-93f77eb3531c' }}
        />,
        { initialValues: { attributes: {} }, withValidation: true, config: validationConfig },
      );
      const select = screen.getByRole('combobox', { name: /referred by/i });
      await user.click(select);
      const validationsBefore = resolverCalls.count;

      await user.selectOptions(select, '1');
      await expectValidations(validationsBefore + 1);

      await user.tab();
      await expectValidations(validationsBefore + 2);
    });
  });
});
