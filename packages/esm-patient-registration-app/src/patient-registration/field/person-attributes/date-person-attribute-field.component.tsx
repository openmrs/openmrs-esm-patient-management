import React from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { type FieldPath, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { useFormHelpers } from '../../form-adapter';
import { useDateFieldRules } from '../../validation/date-field-rules';
import type { FormValues, PersonAttributeTypeResponse } from '../../patient-registration.types';
import styles from './../field.scss';

export interface DatePersonAttributeFieldProps {
  id: string;
  personAttributeType: PersonAttributeTypeResponse;
  label?: string;
  required?: boolean;
  allowPastDates?: boolean;
  allowFutureDates?: boolean;
}

export function DatePersonAttributeField({
  id,
  personAttributeType,
  label,
  required,
  allowPastDates,
  allowFutureDates,
}: DatePersonAttributeFieldProps) {
  const { t } = useTranslation();
  const fieldName = `attributes.${personAttributeType.uuid}`;
  const {
    field: { value, onChange, onBlur },
    fieldState: { error, isTouched },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const { setFieldTouched } = useFormHelpers();
  const futureDatesAllowed = allowFutureDates ?? true;
  const pastDatesAllowed = allowPastDates ?? true;
  const labelText = label || personAttributeType?.display;
  useDateFieldRules(
    fieldName,
    { required, allowPastDates, allowFutureDates },
    {
      required: t('fieldRequired', '{{fieldName}} is required', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      inThePast: t('dateInThePast', '{{fieldName}} cannot be in the past', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      inTheFuture: t('dateInTheFuture', '{{fieldName}} cannot be in the future', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      beforeMinimum: t('dateBeforeMinimum', '{{fieldName}} cannot be before 1793', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
    },
  );

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      <Layer>
        <OpenmrsDatePicker
          id={id}
          isRequired={required}
          labelText={labelText}
          value={value ? dayjs(value as string).toDate() : null}
          onChange={(date: Date) => {
            // Date attributes are saved in the YYYY-MM-DD format
            onChange(date ? dayjs(date).format('YYYY-MM-DD') : '');
            // The write above already validates, so marking the field touched needs no second validation.
            setFieldTouched(fieldName, true, false);
          }}
          onBlur={onBlur}
          invalid={!!(isTouched && error)}
          // An empty text keeps react-aria's own range message hidden; the form shows its own.
          invalidText={error?.message ?? ''}
          minDate={!pastDatesAllowed ? new Date() : undefined}
          maxDate={!futureDatesAllowed ? new Date() : undefined}
        />
      </Layer>
    </div>
  );
}
