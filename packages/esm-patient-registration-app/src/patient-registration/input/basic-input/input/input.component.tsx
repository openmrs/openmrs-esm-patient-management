import React, { useMemo } from 'react';
import { type FieldPath, useController, type UseControllerReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, TextInput } from '@carbon/react';
import { getChangeValue } from '../../../form-adapter';
import type { FormValues } from '../../../patient-registration.types';

export type TextInputProps = React.ComponentProps<typeof TextInput>;

interface InputProps extends TextInputProps {
  checkWarning?(value: string): string;
  /** Omits the "(optional)" suffix from the label of a field that is not natively required. */
  hideOptionalLabel?: boolean;
  /**
   * The controller of the field, when a parent also writes the field. Without it, the input calls `useController`
   * itself. A field must have only one controller.
   */
  controller?: UseControllerReturn<FormValues>;
}

export const Input: React.FC<InputProps> = ({ controller, ...props }) =>
  controller ? <ControlledInput controller={controller} {...props} /> : <SelfControlledInput {...props} />;

const SelfControlledInput: React.FC<Omit<InputProps, 'controller'>> = (props) => {
  const controller = useController<FormValues>({ name: props.name as FieldPath<FormValues> });
  return <ControlledInput controller={controller} {...props} />;
};

const ControlledInput: React.FC<InputProps & { controller: UseControllerReturn<FormValues> }> = ({
  controller,
  checkWarning,
  hideOptionalLabel,
  ...props
}) => {
  const {
    field: { value: fieldValue, onChange, onBlur, ref },
    fieldState: { error, isTouched },
  } = controller;
  const { t } = useTranslation();

  /*
    Do not remove these comments
    t('givenNameRequired')
    t('familyNameRequired')
    t('genderUnspecified')
    t('genderRequired')
    t('birthdayRequired')
    t('birthdayNotInTheFuture')
    t('negativeYears')
    t('negativeMonths')
    t('deathdayNotInTheFuture')
    t('invalidEmail')
    t('numberInNameDubious')
    t('yearsEstimateRequired')
    t('deathdayIsRequired', 'Death date is required when the patient is marked as deceased.')
    t('deathdayBeforeBirthday', 'Death date and time cannot be before the birthday')
    t('deathCauseRequired', 'Cause of death is required')
    t('nonCodedCauseOfDeathRequiredWhenSelected', 'Non-coded cause of death is required')
  */

  const value = (fieldValue as any) || '';
  const invalidText = error?.message || '';
  const warnText = useMemo(() => {
    if (!invalidText && typeof checkWarning === 'function') {
      const warning = checkWarning(value);
      return warning && t(warning);
    }

    return undefined;
  }, [checkWarning, invalidText, value, t]);

  const labelText =
    props.required || hideOptionalLabel ? props.labelText : `${props.labelText} (${t('optional', 'optional')})`;

  return (
    <div style={{ marginBottom: '1rem' }}>
      <Layer>
        <TextInput
          {...props}
          name={props.name}
          onChange={(event) => onChange(getChangeValue(event))}
          onBlur={onBlur}
          ref={ref}
          labelText={labelText}
          invalid={!!(isTouched && error)}
          invalidText={invalidText}
          warn={!!warnText}
          warnText={warnText}
          value={value}
        />
      </Layer>
    </div>
  );
};
