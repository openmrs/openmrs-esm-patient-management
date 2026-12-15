import React, { useCallback, useRef } from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ContentSwitcher, Layer, Switch, TextInput } from '@carbon/react';
import { OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import { getChangeValue } from '../../form-adapter';
import { usePatientRegistrationContext } from '../../patient-registration-context';
import type { FormValues } from '../../patient-registration.types';
import type { RegistrationConfig } from '../../../config-schema';
import { validationDeps } from '../../validation/validation-deps';
import styles from '../field.scss';

const calcBirthdate = (yearDelta, monthDelta, dateOfBirth) => {
  const { enabled, month, dayOfMonth } = dateOfBirth.useEstimatedDateOfBirth;
  const startDate = new Date();
  const resultMonth = new Date(startDate.getFullYear() - yearDelta, startDate.getMonth() - monthDelta, 1);
  const daysInResultMonth = new Date(resultMonth.getFullYear(), resultMonth.getMonth() + 1, 0).getDate();
  const resultDate = new Date(
    resultMonth.getFullYear(),
    resultMonth.getMonth(),
    Math.min(startDate.getDate(), daysInResultMonth),
  );
  return enabled ? new Date(resultDate.getFullYear(), month, dayOfMonth) : resultDate;
};

export const DobField: React.FC = () => {
  const { t } = useTranslation();
  const {
    fieldConfigurations: { dateOfBirth },
  } = useConfig<RegistrationConfig>();
  const allowEstimatedBirthDate = dateOfBirth?.allowEstimatedDateOfBirth;
  const {
    field: { value: dobUnknown, onChange: onBirthdateEstimatedChange },
  } = useController<FormValues, 'birthdateEstimated'>({ name: 'birthdateEstimated' });
  const {
    field: { value: birthdateValue, onChange: onBirthdateChange, onBlur: onBirthdateBlur },
    fieldState: { error: birthdateError, isTouched: birthdateTouched },
  } = useController<FormValues, 'birthdate'>({ name: 'birthdate', rules: { deps: validationDeps.birthdate } });
  const {
    field: { value: yearsEstimatedValue, onChange: onYearsEstimatedChange, onBlur: onYearsEstimatedBlur },
    fieldState: { error: yearsEstimatedError, isTouched: yearsEstimatedTouched },
  } = useController<FormValues, 'yearsEstimated'>({ name: 'yearsEstimated' });
  const {
    field: { value: monthsEstimatedValue, onChange: onMonthsEstimatedChange, onBlur: onMonthsEstimatedBlur },
    fieldState: { error: monthsEstimatedError, isTouched: monthsEstimatedTouched },
  } = useController<FormValues, 'monthsEstimated'>({ name: 'monthsEstimated' });
  const yearsEstimated = {
    name: 'yearsEstimated',
    value: yearsEstimatedValue,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onYearsEstimatedChange(getChangeValue(event)),
  };
  const monthsEstimated = {
    name: 'monthsEstimated',
    value: monthsEstimatedValue,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onMonthsEstimatedChange(getChangeValue(event)),
  };
  const { setFieldTouched } = usePatientRegistrationContext();
  const today = new Date();

  const onToggle = useCallback(
    (e: { name?: string | number }) => {
      onBirthdateEstimatedChange(e.name === 'unknown');
      onBirthdateChange('');
      // The age inputs start blank in estimated mode. Back in exact mode they hold the form's starting values, so
      // switching modes and back leaves the form unchanged.
      onYearsEstimatedChange(e.name === 'unknown' ? '' : 0);
      onMonthsEstimatedChange(e.name === 'unknown' ? '' : 0);
      // The writes above already validate, so marking the field touched needs no second validation.
      setFieldTouched('birthdateEstimated', true, false);
    },
    [onBirthdateEstimatedChange, onBirthdateChange, onYearsEstimatedChange, onMonthsEstimatedChange, setFieldTouched],
  );

  // A cleared date picker gives `undefined`, and `useController` keeps showing the previous date for `undefined`. So
  // an empty birthdate is stored as an empty string, as the toggle does.
  const onDateChange = useCallback(
    (birthdate: Date | undefined) => {
      onBirthdateChange(birthdate ?? '');
      setFieldTouched('birthdate', true, false);
    },
    [onBirthdateChange, setFieldTouched],
  );

  // The estimated age when an input gained focus, or when the birthdate was last calculated. While the age still matches
  // it, the birthdate is kept, so leaving an input unedited or pressing Enter again does not recalculate it.
  const previousEstimatedAge = useRef<{ years: number; months: number | string } | null>(null);
  const recordEstimatedAgeOnFocus = useCallback(() => {
    previousEstimatedAge.current = { years: yearsEstimated.value, months: monthsEstimated.value };
  }, [yearsEstimated.value, monthsEstimated.value]);

  const updateBirthdate = useCallback(() => {
    const isUnchanged =
      previousEstimatedAge.current?.years === yearsEstimated.value &&
      previousEstimatedAge.current?.months === monthsEstimated.value;
    if (isUnchanged && birthdateValue) {
      return;
    }

    if (monthsEstimated.value < 0 || yearsEstimated.value < 0) {
      return;
    }

    const months = +monthsEstimated.value % 12;
    const years = +yearsEstimated.value + Math.floor(monthsEstimated.value / 12);
    const displayedMonths = months > 0 ? months : '';
    previousEstimatedAge.current = { years, months: displayedMonths };
    onYearsEstimatedChange(years);
    onMonthsEstimatedChange(displayedMonths);
    onBirthdateChange(calcBirthdate(years, months, dateOfBirth));
    // The writes above already validate, so marking the fields touched needs no second validation.
    setFieldTouched('yearsEstimated', true, false);
    setFieldTouched('monthsEstimated', true, false);
    setFieldTouched('birthdate', true, false);
  }, [
    onYearsEstimatedChange,
    onMonthsEstimatedChange,
    onBirthdateChange,
    setFieldTouched,
    monthsEstimated.value,
    yearsEstimated.value,
    dateOfBirth,
    birthdateValue,
  ]);

  // Enter submits the form without blurring the age input, so the birthdate is calculated here as well. Empty years
  // are left for validation to report, because the form saves straight away and a blur would read them as 0.
  const handleAgeKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && typeof yearsEstimated.value === 'number') {
      updateBirthdate();
    }
  };

  return (
    <div className={styles.halfWidthInDesktopView}>
      <h4 className={styles.productiveHeading02Light}>{t('birthFieldLabelText', 'Birth')}</h4>
      {(allowEstimatedBirthDate || dobUnknown) && (
        <div className={styles.dobField}>
          <div className={styles.dobContentSwitcherLabel}>
            <span className={styles.label01}>{t('dobToggleLabelText', 'Date of birth known?')}</span>
          </div>
          <ContentSwitcher size="md" onChange={onToggle} selectedIndex={dobUnknown ? 1 : 0}>
            <Switch name="known">{t('yes', 'Yes')}</Switch>
            <Switch name="unknown">{t('no', 'No')}</Switch>
          </ContentSwitcher>
        </div>
      )}
      <Layer>
        {!dobUnknown ? (
          <div className={styles.dobField}>
            <OpenmrsDatePicker
              id="birthdate"
              data-testid="birthdate"
              name="birthdate"
              onChange={onDateChange}
              onBlur={onBirthdateBlur}
              maxDate={today}
              labelText={t('dateOfBirthLabelText', 'Date of birth')}
              isInvalid={!!(birthdateTouched && birthdateError)}
              invalidText={t(birthdateError?.message)}
              value={birthdateValue}
            />
          </div>
        ) : (
          <div className={styles.grid}>
            <div className={styles.dobField}>
              <TextInput
                id="yearsEstimated"
                type="number"
                name={yearsEstimated.name}
                labelText={t('estimatedAgeInYearsLabelText', 'Estimated age in years')}
                invalid={!!(yearsEstimatedTouched && yearsEstimatedError)}
                invalidText={yearsEstimatedError && t(yearsEstimatedError.message)}
                value={yearsEstimated.value}
                min={0}
                required
                {...yearsEstimated}
                onKeyDown={handleAgeKeyDown}
                onFocus={recordEstimatedAgeOnFocus}
                onBlur={() => {
                  onYearsEstimatedBlur();
                  updateBirthdate();
                }}
              />
            </div>
            <div className={styles.dobField}>
              <TextInput
                id="monthsEstimated"
                type="number"
                name={monthsEstimated.name}
                labelText={t('estimatedAgeInMonthsLabelText', 'Estimated age in months')}
                invalid={!!(monthsEstimatedTouched && monthsEstimatedError)}
                invalidText={monthsEstimatedError && t(monthsEstimatedError.message)}
                value={monthsEstimated.value}
                min={0}
                {...monthsEstimated}
                onKeyDown={handleAgeKeyDown}
                required={!yearsEstimated.value}
                onFocus={recordEstimatedAgeOnFocus}
                onBlur={() => {
                  onMonthsEstimatedBlur();
                  updateBirthdate();
                }}
              />
            </div>
          </div>
        )}
      </Layer>
    </div>
  );
};
