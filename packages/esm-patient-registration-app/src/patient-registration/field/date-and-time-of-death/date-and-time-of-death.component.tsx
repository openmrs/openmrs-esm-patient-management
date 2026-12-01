import React, { useCallback } from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { useController, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, SelectItem, TimePicker, TimePickerSelect } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { getChangeValue, useFieldHandlers } from '../../form-adapter';
import type { FormValues } from '../../patient-registration.types';
import { validationDeps } from '../../validation/validation-deps';
import styles from '../field.scss';

export const DateAndTimeOfDeathField: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className={classNames(styles.dodField, styles.halfWidthInDesktopView)}>
      <h4 className={styles.productiveHeading02Light}>{t('deathDateInputLabel', 'Date of death')}</h4>
      <span>
        <DeathDateField />
        <DeathTimeField />
      </span>
    </div>
  );
};

function DeathDateField() {
  const isDead = useWatch<FormValues, 'isDead'>({ name: 'isDead' });
  const {
    field: { value: deathDateValue, onChange },
    fieldState: { error, isTouched },
  } = useController<FormValues, 'deathDate'>({ name: 'deathDate' });
  // The picker passes this to its date segments, which have no name. Formik's blur touches the blurred element's name
  // (else its id), so a segment blur does not touch the death date and its error shows only after a submit.
  const { onBlur } = useFieldHandlers('deathDate');
  const { t } = useTranslation();
  const today = dayjs().hour(23).minute(59).second(59).toDate();
  // A cleared date picker gives `undefined`, and `useController` keeps showing the previous date for `undefined`. So
  // an empty death date is stored as an empty string, as the date of birth does.
  const onDateChange = useCallback(
    (selectedDate: Date | undefined) => {
      onChange(selectedDate ? dayjs(selectedDate).hour(0).minute(0).second(0).millisecond(0).toDate() : '');
    },
    [onChange],
  );

  return (
    <Layer>
      <OpenmrsDatePicker
        name="deathDate"
        value={deathDateValue}
        onBlur={onBlur}
        id="deathDate"
        invalidText={t(error?.message)}
        invalid={!!(isTouched && error)}
        isRequired={isDead}
        labelText={t('deathDateInputLabel', 'Date of death')}
        maxDate={today}
        onChange={onDateChange}
      />
    </Layer>
  );
}

function DeathTimeField() {
  const { t } = useTranslation();
  const {
    field: { value: deathTimeValue, onChange: onDeathTimeChange, onBlur: onDeathTimeBlur },
    fieldState: { error: deathTimeError, isTouched: deathTimeTouched },
  } = useController<FormValues, 'deathTime'>({ name: 'deathTime', rules: { deps: validationDeps.deathTime } });
  const {
    field: { value: deathTimeFormatValue, onChange: onDeathTimeFormatChange, onBlur: onDeathTimeFormatBlur },
  } = useController<FormValues, 'deathTimeFormat'>({
    name: 'deathTimeFormat',
    rules: { deps: validationDeps.deathTimeFormat },
  });
  const deathTimeField = {
    name: 'deathTime',
    value: deathTimeValue,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onDeathTimeChange(getChangeValue(event)),
    onBlur: onDeathTimeBlur,
  };
  const deathTimeFormatField = {
    name: 'deathTimeFormat',
    value: deathTimeFormatValue,
    onChange: (event: React.ChangeEvent<HTMLSelectElement>) => onDeathTimeFormatChange(getChangeValue(event)),
    onBlur: onDeathTimeFormatBlur,
  };

  return (
    <Layer>
      <TimePicker
        {...deathTimeField}
        id="time-picker"
        labelText={t('timeOfDeathInputLabel', 'Time of death (hh:mm)')}
        className={styles.timeOfDeathField}
        pattern="^(1[0-2]|0?[1-9]):([0-5]?[0-9])$"
        invalid={!!(deathTimeTouched && deathTimeError)}
        invalidText={t(deathTimeError?.message)}>
        <TimePickerSelect {...deathTimeFormatField} id="time-format-picker" aria-label={t('timeFormat', 'Time Format')}>
          <SelectItem value="AM" text="AM" />
          <SelectItem value="PM" text="PM" />
        </TimePickerSelect>
      </TimePicker>
    </Layer>
  );
}
