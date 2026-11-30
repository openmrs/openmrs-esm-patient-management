import React, { useCallback } from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { useController, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, SelectItem, TimePicker, TimePickerSelect } from '@carbon/react';
import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import { useFieldHandlers, useFormHelpers } from '../../form-adapter';
import type { FormValues } from '../../patient-registration.types';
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
  const { setFieldValue } = useFormHelpers();
  // The value comes from `useWatch`: a cleared date is stored as `undefined`, and `useController` would then show the
  // date the field had when it mounted.
  const deathDateValue = useWatch<FormValues, 'deathDate'>({ name: 'deathDate' });
  const {
    fieldState: { error, isTouched },
  } = useController<FormValues, 'deathDate'>({ name: 'deathDate' });
  const { onBlur } = useFieldHandlers('deathDate');
  const { t } = useTranslation();
  const today = dayjs().hour(23).minute(59).second(59).toDate();
  const onDateChange = useCallback(
    (selectedDate: Date) => {
      setFieldValue(
        'deathDate',
        selectedDate ? dayjs(selectedDate).hour(0).minute(0).second(0).millisecond(0).toDate() : undefined,
      );
    },
    [setFieldValue],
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
    field: { value: deathTimeValue },
    fieldState: { error: deathTimeError, isTouched: deathTimeTouched },
  } = useController<FormValues, 'deathTime'>({ name: 'deathTime' });
  const {
    field: { value: deathTimeFormatValue },
  } = useController<FormValues, 'deathTimeFormat'>({ name: 'deathTimeFormat' });
  const deathTimeField = { name: 'deathTime', value: deathTimeValue, ...useFieldHandlers('deathTime') };
  const deathTimeFormatField = {
    name: 'deathTimeFormat',
    value: deathTimeFormatValue,
    ...useFieldHandlers('deathTimeFormat'),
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
