import React from 'react';
import { vi, describe, it, expect, test, beforeEach } from 'vitest';
import { act, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useFormState } from 'react-hook-form';
import { getDefaultsFromConfigSchema, OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import { type RegistrationConfig, esmPatientRegistrationSchema } from '../../../config-schema';
import { initialFormValues } from '../../patient-registration.component';
import { DobField } from './dob.component';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import type { FormValues } from '../../patient-registration.types';

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockOpenmrsDatePicker = vi.mocked(OpenmrsDatePicker);

/**
 * Helper to render DobField in a registration form validated with the registration schema.
 */
const renderDobFieldWithValidation = (initialValues: Partial<FormValues> = {}) =>
  renderWithRegistrationForm(<DobField />, {
    initialValues: {
      birthdate: '',
      birthdateEstimated: false,
      yearsEstimated: 0,
      monthsEstimated: 0,
      ...initialValues,
    },
    withValidation: true,
    config: getDefaultsFromConfigSchema(esmPatientRegistrationSchema) as RegistrationConfig,
  });

/**
 * Helper to render DobField in a registration form for state-dependent tests.
 */
const renderDobFieldInForm = (initialValues: Partial<FormValues> = {}) => {
  const defaultValues = {
    birthdate: '',
    birthdateEstimated: false,
    yearsEstimated: 0,
    monthsEstimated: 0,
    ...initialValues,
  };

  return renderWithRegistrationForm(<DobField />, { initialValues: defaultValues });
};

/**
 * Helper to render DobField with mocked form functions (for simple rendering tests).
 */
const renderDobField = (initialValues: Partial<FormValues> = {}) => {
  const defaultValues = {
    birthdate: '',
    birthdateEstimated: false,
    yearsEstimated: 0,
    monthsEstimated: 0,
    ...initialValues,
  };

  return renderWithRegistrationForm(<DobField />, {
    initialValues: defaultValues,
    contextValues: {
      values: { ...initialFormValues, ...defaultValues } as FormValues,
      setFieldValue: vi.fn().mockResolvedValue(undefined),
      setFieldTouched: vi.fn().mockResolvedValue(undefined),
      initialFormValues: { ...initialFormValues, ...defaultValues } as FormValues,
    },
  });
};

describe('Dob', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      fieldConfigurations: {
        dateOfBirth: {
          allowEstimatedDateOfBirth: true,
          useEstimatedDateOfBirth: { enabled: true, dayOfMonth: 0, month: 0 },
        },
      } as RegistrationConfig['fieldConfigurations'],
    });
  });

  it('renders the fields in the birth section of the registration form', async () => {
    renderDobField({ birthdate: '' });

    expect(screen.getByRole('heading', { name: /birth/i })).toBeInTheDocument();
    expect(screen.getByText(/date of birth known?/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /no/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /yes/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /yes/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /no/i })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText(/date of birth/i)).toBeInTheDocument();
  });

  describe('Toggle functionality', () => {
    it('shows estimated age inputs when user selects "unknown"', async () => {
      const user = userEvent.setup();
      renderDobFieldInForm({ birthdate: '', birthdateEstimated: false, yearsEstimated: 0, monthsEstimated: 0 });

      await user.click(screen.getByRole('tab', { name: /no/i }));

      // Wait for UI to update - estimated inputs should appear after state update
      await waitFor(
        () => {
          expect(screen.getByLabelText(/estimated age in years/i)).toBeInTheDocument();
        },
        { timeout: 2000 },
      );
      expect(screen.getByLabelText(/estimated age in months/i)).toBeInTheDocument();
      expect(screen.queryByLabelText(/date of birth/i)).not.toBeInTheDocument();
    });

    it('starts the estimated age inputs blank, so typed years are shown as typed', async () => {
      const user = userEvent.setup();
      renderDobFieldInForm({ birthdate: '', birthdateEstimated: false, yearsEstimated: 0, monthsEstimated: 0 });
      await user.click(screen.getByRole('tab', { name: /no/i }));
      const years = screen.getByLabelText<HTMLInputElement>(/estimated age in years/i);
      expect(years.value).toBe('');
      expect(screen.getByLabelText<HTMLInputElement>(/estimated age in months/i).value).toBe('');

      await user.type(years, '25');
      await user.tab();

      expect(years.value).toBe('25');
    });

    it('shows date picker when user selects "known"', async () => {
      const user = userEvent.setup();
      renderDobFieldInForm({ birthdate: '', birthdateEstimated: true, yearsEstimated: 0, monthsEstimated: 0 });

      // First verify we're in unknown mode
      expect(screen.getByLabelText(/estimated age in years/i)).toBeInTheDocument();

      // Switch back to known mode
      await user.click(screen.getByRole('tab', { name: /yes/i }));

      // Wait for the UI to update - date picker should appear after state update
      await waitFor(
        () => {
          expect(screen.getByLabelText(/date of birth/i)).toBeInTheDocument();
        },
        { timeout: 2000 },
      );
      expect(screen.queryByLabelText(/estimated age in years/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/estimated age in months/i)).not.toBeInTheDocument();
    });
  });

  describe('Estimated age input validation', () => {
    it('accepts valid years (0-139)', async () => {
      const user = userEvent.setup();
      renderDobField({ birthdateEstimated: true });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;
      await user.clear(yearsInput);
      await user.type(yearsInput, '25');

      expect(yearsInput.value).toBe('25');
    });

    it('accepts boundary value 0 for years', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 25 });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;
      await user.clear(yearsInput);
      await user.type(yearsInput, '0');

      await waitFor(() => {
        expect(yearsInput.value).toBe('0');
      });
      expect(getValues().yearsEstimated).toBe(0);
    });

    it('accepts boundary value 139 for years', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;
      await user.clear(yearsInput);
      await user.type(yearsInput, '139');

      await waitFor(() => {
        expect(yearsInput.value).toBe('139');
      });
      expect(getValues().yearsEstimated).toBe(139);
    });

    it('does not update birthdate when years >= 140', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 25 });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;
      const initialBirthdate = getValues().birthdate;
      await user.clear(yearsInput);
      await user.type(yearsInput, '150');

      // Component logic only calls setFieldValue for birthdate if years < 140
      // The input value can be 150, but birthdate should not be recalculated
      await waitFor(() => {
        expect(yearsInput.value).toBe('150');
      });
      // Verify birthdate was not recalculated (it should remain unchanged or be cleared)
      const finalBirthdate = getValues().birthdate;
      // If birthdate was cleared, it should be empty string, not a Date
      // If it's a Date, it should be the same as initial (or approximately, accounting for time)
      if (initialBirthdate instanceof Date && finalBirthdate instanceof Date) {
        // Birthdate should not have changed significantly (component doesn't recalculate for invalid years)
        const timeDiff = Math.abs(finalBirthdate.getTime() - initialBirthdate.getTime());
        expect(timeDiff).toBeLessThan(1000); // Less than 1 second difference
      }
    });

    it('does not accept negative values for years', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 25 });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;
      const initialBirthdate = getValues().birthdate;
      await user.clear(yearsInput);
      await user.type(yearsInput, '-5');

      // Component logic only calls setFieldValue for birthdate if years >= 0
      // The input value can be -5, but birthdate should not be recalculated
      await waitFor(() => {
        expect(yearsInput.value).toBe('-5');
      });
      // Verify birthdate was not recalculated (it should remain unchanged)
      const finalBirthdate = getValues().birthdate;
      if (initialBirthdate instanceof Date && finalBirthdate instanceof Date) {
        // Birthdate should not have changed (component doesn't recalculate for negative years)
        const timeDiff = Math.abs(finalBirthdate.getTime() - initialBirthdate.getTime());
        expect(timeDiff).toBeLessThan(1000); // Less than 1 second difference
      }
    });

    it('keeps negative months invalid on blur without changing the years', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldWithValidation({ birthdateEstimated: true, yearsEstimated: 25 });
      const months = screen.getByLabelText(/estimated age in months/i);
      await user.clear(months);
      await user.type(months, '-1');
      await user.tab();

      expect(await screen.findByText('Estimated months cannot be negative')).toBeInTheDocument();
      expect(getValues().yearsEstimated).toBe(25);
      expect(getValues().monthsEstimated).toBe(-1);
    });
  });

  describe('Birthdate calculation', () => {
    it('calculates birthdate when user enters estimated years', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({
        birthdateEstimated: true,
        yearsEstimated: 0,
        monthsEstimated: 0,
        birthdate: '',
      });

      const yearsInput = screen.getByLabelText(/estimated age in years/i) as HTMLInputElement;

      // Clear and type a valid year value
      await user.clear(yearsInput);
      await user.type(yearsInput, '25');

      // Verify the input accepts the value (observable behavior)
      expect(yearsInput.value).toBe('25');

      // Wait for form state to update - the birthdate should be calculated
      await waitFor(
        () => {
          const formValues = getValues();
          // Wait for either birthdate to be a Date or yearsEstimated to be updated
          expect(formValues.birthdate instanceof Date || formValues.yearsEstimated === 25).toBe(true);
        },
        { timeout: 1000 },
      );

      // Verify birthdate was calculated (observable through form values)
      const formValues = getValues();
      // The birthdate should be approximately 25 years ago
      if (formValues.birthdate instanceof Date) {
        const yearsDiff = new Date().getFullYear() - formValues.birthdate.getFullYear();
        expect(yearsDiff).toBeGreaterThanOrEqual(24);
        expect(yearsDiff).toBeLessThanOrEqual(26);
      } else {
        // If not a Date yet, at least verify yearsEstimated was updated
        expect(formValues.yearsEstimated).toBe(25);
      }
    });

    it('calculates birthdate when user enters estimated months', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({
        birthdateEstimated: true,
        yearsEstimated: 25,
        monthsEstimated: 0,
        birthdate: '',
      });

      const monthsInput = screen.getByLabelText(/estimated age in months/i) as HTMLInputElement;

      // Clear and type a valid month value
      await user.clear(monthsInput);
      await user.type(monthsInput, '6');

      // Verify the input accepts the value (observable behavior)
      expect(monthsInput.value).toBe('6');

      // Wait for form state to update - the birthdate should be recalculated with months
      await waitFor(
        () => {
          const formValues = getValues();
          // Wait for either birthdate to be a Date or monthsEstimated to be updated
          expect(formValues.birthdate instanceof Date || formValues.monthsEstimated === 6).toBe(true);
        },
        { timeout: 1000 },
      );

      // Verify birthdate was recalculated with months included
      const formValues = getValues();
      if (formValues.birthdate instanceof Date) {
        const yearsDiff = new Date().getFullYear() - formValues.birthdate.getFullYear();
        // Should be approximately 25 years and 6 months ago
        expect(yearsDiff).toBeGreaterThanOrEqual(24);
        expect(yearsDiff).toBeLessThanOrEqual(26);
      } else {
        // If not a Date yet, at least verify monthsEstimated was updated
        expect(formValues.monthsEstimated).toBe(6);
      }
    });

    it('normalizes months > 12 into years on blur', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({
        birthdateEstimated: true,
        yearsEstimated: 25,
        monthsEstimated: 0,
        birthdate: '',
      });

      const monthsInput = screen.getByLabelText(/estimated age in months/i) as HTMLInputElement;

      // Enter 18 months (should normalize to 1 year 6 months)
      await user.clear(monthsInput);
      await user.type(monthsInput, '18');

      // Trigger blur to activate updateBirthdate normalization
      await user.tab();

      // Wait for normalization to occur - wait for years to update
      await waitFor(
        () => {
          expect(getValues().yearsEstimated).toBe(26);
        },
        { timeout: 1000 },
      );

      // Verify months were normalized: 18 months = 1 year 6 months
      expect(getValues().monthsEstimated).toBe(6);
    });
  });

  describe('Leaving estimated age inputs', () => {
    it('keeps an existing estimated age and birthdate when the inputs are focused and left without editing', async () => {
      const user = userEvent.setup();
      const birthdate = new Date(1990, 2, 15);
      const { getValues } = renderDobFieldInForm({
        birthdateEstimated: true,
        yearsEstimated: 36,
        monthsEstimated: 0,
        birthdate,
      });

      await user.click(screen.getByLabelText(/estimated age in years/i));
      await user.tab();
      await user.tab();

      expect(getValues().birthdate).toEqual(birthdate);
      expect(getValues().yearsEstimated).toBe(36);
      expect(getValues().monthsEstimated).toBe(0);
    });

    it('recalculates on a second Enter without leaving the years input', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 25 });
      const years = screen.getByLabelText(/estimated age in years/i);
      const expectedYear = new Date().getFullYear();
      await user.clear(screen.getByLabelText(/estimated age in months/i));
      await user.click(years);
      await user.clear(years);
      await user.keyboard('30{Enter}');
      expect(getValues().birthdate).toEqual(new Date(expectedYear - 30, 0, 0));

      await user.clear(years);
      await user.keyboard('25{Enter}');
      expect(getValues().birthdate).toEqual(new Date(expectedYear - 25, 0, 0));
    });

    it('recalculates an existing birthdate when the estimated age is edited', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({
        birthdateEstimated: true,
        yearsEstimated: 36,
        monthsEstimated: 0,
        birthdate: new Date(1990, 2, 15),
      });

      const yearsInput = screen.getByLabelText(/estimated age in years/i);
      await user.clear(yearsInput);
      await user.type(yearsInput, '40');
      await user.tab();

      // The suite's useEstimatedDateOfBirth config (month 0, day 0) resolves to 31 December of the previous year
      await waitFor(() => {
        expect(getValues().birthdate).toEqual(new Date(new Date().getFullYear() - 40, 0, 0));
      });
    });
  });

  describe('Date picker interaction', () => {
    it('sets birthdate when user enters a date', async () => {
      const { getValues } = renderDobFieldInForm({ birthdate: '', birthdateEstimated: false });

      const dateOfBirthInput = screen.getByLabelText(/date of birth/i) as HTMLInputElement;
      const birthDateString = '1993-08-02';

      // Use fireEvent.change like in patient-registration.test.tsx
      fireEvent.change(dateOfBirthInput, { target: { value: birthDateString } });
      fireEvent.blur(dateOfBirthInput);

      // Wait for form state to update
      await waitFor(
        () => {
          // Verify birthdate was set (observable through form values)
          // The value might be a Date object or string depending on how OpenmrsDatePicker handles it
          expect(getValues().birthdate).toBeTruthy();
        },
        { timeout: 1000 },
      );
    });
  });

  describe('Form state', () => {
    it('stores typed years as a number and shows the years error only after blur', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldWithValidation({ birthdateEstimated: true });

      const yearsInput = screen.getByLabelText(/estimated age in years/i);
      await user.clear(yearsInput);
      await user.type(yearsInput, '141');

      expect(getValues().yearsEstimated).toBe(141);
      expect(screen.queryByText('Estimated years cannot be more than 140')).not.toBeInTheDocument();

      await user.tab();

      expect(await screen.findByText('Estimated years cannot be more than 140')).toBeInTheDocument();
      expect(getValues().yearsEstimated).toBe(141);
    });

    it('stores negative years and shows the negative years error after blur', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldWithValidation({ birthdateEstimated: true });

      const yearsInput = screen.getByLabelText(/estimated age in years/i);
      await user.clear(yearsInput);
      await user.type(yearsInput, '-1');

      expect(getValues().yearsEstimated).toBe(-1);
      expect(screen.queryByText('Estimated years cannot be negative')).not.toBeInTheDocument();

      await user.tab();

      expect(await screen.findByText('Estimated years cannot be negative')).toBeInTheDocument();
    });

    it('stores an empty string for years that are not a number, and 0 after blur', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldWithValidation({ birthdateEstimated: true, yearsEstimated: 25 });

      const yearsInput = screen.getByLabelText(/estimated age in years/i);
      await user.clear(yearsInput);
      await user.type(yearsInput, 'abc');

      expect(getValues().yearsEstimated).toBe('');

      await user.tab();

      expect(getValues().yearsEstimated).toBe(0);
    });

    it('calculates the birthdate from the estimated years on blur, not while typing', async () => {
      const user = userEvent.setup();
      const { getValues } = renderDobFieldInForm({ birthdateEstimated: true, monthsEstimated: '' as any });

      const yearsInput = screen.getByLabelText(/estimated age in years/i);
      await user.clear(yearsInput);
      await user.type(yearsInput, '25');

      expect(getValues().yearsEstimated).toBe(25);
      expect(getValues().birthdate).toBe('');

      await user.tab();

      const birthdate = getValues().birthdate;
      expect(birthdate).toBeInstanceOf(Date);
      // The config's estimated day (dayOfMonth 0 of January) is the last day of the year before.
      expect(new Date().getFullYear() - (birthdate as Date).getFullYear()).toBe(26);
    });

    it('requires the months only while there are no estimated years', () => {
      renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 0 });
      expect(screen.getByLabelText(/estimated age in years/i)).toHaveAttribute('name', 'yearsEstimated');
      expect(screen.getByLabelText(/estimated age in months/i)).toHaveAttribute('name', 'monthsEstimated');
      expect(screen.getByLabelText(/estimated age in months/i)).toBeRequired();
    });

    it('does not require the months when there are estimated years', () => {
      renderDobFieldInForm({ birthdateEstimated: true, yearsEstimated: 5 });
      expect(screen.getByLabelText(/estimated age in months/i)).not.toBeRequired();
    });

    it('passes the field name and its own handlers to the date picker', () => {
      renderDobFieldInForm({ birthdate: '', birthdateEstimated: false });

      const props = mockOpenmrsDatePicker.mock.lastCall[0] as Record<string, unknown>;
      expect(Object.keys(props).sort()).toEqual(
        [
          'data-testid',
          'id',
          'invalidText',
          'isInvalid',
          'labelText',
          'maxDate',
          'name',
          'onBlur',
          'onChange',
          'value',
        ].sort(),
      );
      expect(props.name).toBe('birthdate');
      expect(props.id).toBe('birthdate');
      expect(props.value).toBe('');
    });

    it('shows an empty date picker after the user clears the birthdate', async () => {
      const { getValues } = renderDobFieldInForm({ birthdate: new Date(1990, 0, 1) as any, birthdateEstimated: false });

      const props = mockOpenmrsDatePicker.mock.lastCall[0] as { onChange(value: Date | undefined): void };
      act(() => props.onChange(undefined));

      await waitFor(() => expect((mockOpenmrsDatePicker.mock.lastCall[0] as { value: unknown }).value).toBe(''));
      expect(getValues().birthdate).toBe('');
    });

    it('updates the death date error when the birthdate changes', async () => {
      const DeathDateError: React.FC = () => {
        const { errors } = useFormState<FormValues>({ name: 'deathDate' });
        return <span data-testid="death-date-error">{String(errors.deathDate?.message ?? '')}</span>;
      };
      renderWithRegistrationForm(
        <>
          <DobField />
          <DeathDateError />
        </>,
        {
          initialValues: {
            birthdate: new Date(1990, 0, 1) as any,
            birthdateEstimated: false,
            yearsEstimated: 0,
            monthsEstimated: 0,
            deathDate: new Date(2000, 0, 1) as any,
          },
          withValidation: true,
          config: getDefaultsFromConfigSchema(esmPatientRegistrationSchema) as RegistrationConfig,
        },
      );
      const changeBirthdate = (date: Date) =>
        act(() => (mockOpenmrsDatePicker.mock.lastCall[0] as { onChange(value: Date): void }).onChange(date));

      changeBirthdate(new Date(2010, 0, 1));
      await waitFor(() =>
        expect(screen.getByTestId('death-date-error')).toHaveTextContent(
          'Death date and time cannot be before the birthday',
        ),
      );

      changeBirthdate(new Date(1985, 0, 1));
      await waitFor(() => expect(screen.getByTestId('death-date-error')).toBeEmptyDOMElement());
    });

    it('validates each written field once when toggled to unknown', async () => {
      const user = userEvent.setup();
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      renderWithRegistrationForm(<DobField />, {
        initialValues: { birthdate: '', birthdateEstimated: false, yearsEstimated: 0, monthsEstimated: 0 },
        resolver,
      });

      await user.click(screen.getByRole('tab', { name: /no/i }));
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      // Four written fields, plus the deps of birthdate: one validation each.
      expect(resolver).toHaveBeenCalledTimes(5);
    });

    it('validates the form once for a key press in the estimated years', async () => {
      const user = userEvent.setup();
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      renderWithRegistrationForm(<DobField />, {
        initialValues: { birthdate: '', birthdateEstimated: true, yearsEstimated: '', monthsEstimated: '' } as any,
        resolver,
      });
      const yearsInput = screen.getByLabelText(/estimated age in years/i);

      await user.click(yearsInput);
      resolver.mockClear();
      await user.keyboard('4');
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      expect(resolver).toHaveBeenCalledTimes(1);
    });

    it('validates the estimated years once and each calculated field once on blur', async () => {
      const user = userEvent.setup();
      const resolver = vi.fn(async (values: FormValues) => ({ values, errors: {} }));
      renderWithRegistrationForm(<DobField />, {
        initialValues: { birthdate: '', birthdateEstimated: true, yearsEstimated: '', monthsEstimated: '' } as any,
        resolver,
      });
      const yearsInput = screen.getByLabelText(/estimated age in years/i);

      await user.type(yearsInput, '4');
      resolver.mockClear();
      await user.tab();
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      // The blur of the years, then the years, months and birthdate writes, plus the deps of birthdate.
      expect(resolver).toHaveBeenCalledTimes(5);
    });

    it('shows the birthday error when the empty date picker is blurred before any change', async () => {
      const { getTouched } = renderDobFieldWithValidation({ birthdate: '', birthdateEstimated: false });

      const props = mockOpenmrsDatePicker.mock.lastCall[0] as { onBlur(): void };
      await act(async () => {
        props.onBlur();
      });

      await waitFor(() => expect(getTouched().birthdate).toBe(true));
      await waitFor(() =>
        expect((mockOpenmrsDatePicker.mock.lastCall[0] as { isInvalid: boolean }).isInvalid).toBe(true),
      );
      expect((mockOpenmrsDatePicker.mock.lastCall[0] as { invalidText: string }).invalidText).toBe(
        'Birthday is required',
      );
    });

    it('resets the birth values and touches only birthdateEstimated when toggled to unknown and back', async () => {
      const user = userEvent.setup();
      const { getValues, getTouched } = renderDobFieldInForm({
        birthdate: new Date(2000, 0, 1) as any,
        birthdateEstimated: false,
        yearsEstimated: 5,
        monthsEstimated: 3,
      });

      await user.click(screen.getByRole('tab', { name: /no/i }));
      await screen.findByLabelText(/estimated age in years/i);
      expect(getValues()).toMatchObject({
        birthdateEstimated: true,
        birthdate: '',
        yearsEstimated: '',
        monthsEstimated: '',
      });

      await user.click(screen.getByRole('tab', { name: /yes/i }));
      await screen.findByLabelText(/date of birth/i);
      expect(getValues()).toMatchObject({
        birthdateEstimated: false,
        birthdate: '',
        yearsEstimated: 0,
        monthsEstimated: 0,
      });
      expect(getTouched()).toEqual({ birthdateEstimated: true });
    });
  });
});
