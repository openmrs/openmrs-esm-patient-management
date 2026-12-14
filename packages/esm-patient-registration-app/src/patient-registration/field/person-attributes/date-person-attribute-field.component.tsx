import React from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { type FieldPath, useController } from 'react-hook-form';
import { Layer } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { useFormHelpers } from '../../form-adapter';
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
  const fieldName = `attributes.${personAttributeType.uuid}`;
  const {
    field: { value, onChange },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const { setFieldTouched } = useFormHelpers();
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
          // The form has no rule for this field. An empty text keeps react-aria's own range message hidden.
          invalidText=""
          minDate={!pastDatesAllowed ? new Date() : undefined}
          maxDate={!futureDatesAllowed ? new Date() : undefined}
        />
      </Layer>
    </div>
  );
}
