import React from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { type FieldPath, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { useFormHelpers } from '../../form-adapter';
import { useRequiredRule } from '../../validation/pattern-rules';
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
    field: { value, onChange },
    fieldState: { error, isTouched },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const { setFieldTouched } = useFormHelpers();
  useRequiredRule(
    required
      ? {
          path: fieldName,
          required: true,
          label: label ?? personAttributeType?.display,
          message: t('fieldRequired', 'Required'),
        }
      : null,
  );
  const futureDatesAllowed = allowFutureDates ?? true;
  const pastDatesAllowed = allowPastDates ?? true;

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      <Layer>
        <OpenmrsDatePicker
          id={id}
          isRequired={required}
          labelText={label ?? personAttributeType?.display}
          value={value ? dayjs(value as string).toDate() : null}
          onChange={(date: Date) => {
            // Date attributes are saved in the YYYY-MM-DD format
            onChange(date ? dayjs(date).format('YYYY-MM-DD') : '');
            // The write above already validates, so marking the field touched needs no second validation.
            setFieldTouched(fieldName, true, false);
          }}
          // The form's only rule for this field is `required`, shown once the field is touched. An empty text
          // keeps react-aria's own range message hidden.
          invalid={!!(isTouched && error)}
          invalidText={isTouched && error ? error.message : ''}
          minDate={!pastDatesAllowed ? new Date() : undefined}
          maxDate={!futureDatesAllowed ? new Date() : undefined}
        />
      </Layer>
    </div>
  );
}
