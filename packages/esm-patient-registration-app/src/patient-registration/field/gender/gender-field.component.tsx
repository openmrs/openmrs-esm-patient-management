import React from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { RadioButton, RadioButtonGroup } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import { usePatientRegistrationContext } from '../../patient-registration-context';
import type { FormValues } from '../../patient-registration.types';
import type { RegistrationConfig } from '../../../config-schema';
import styles from '../field.scss';

export const GenderField: React.FC = () => {
  const { t } = useTranslation();
  const { fieldConfigurations } = useConfig<RegistrationConfig>();
  const { setFieldTouched } = usePatientRegistrationContext();
  const {
    field: { value, onChange },
    fieldState: { error, isTouched },
  } = useController<FormValues, 'gender'>({ name: 'gender' });
  const fieldConfigs = fieldConfigurations?.gender;

  // A selection marks the field touched, as before. The value write already validates, so this does not validate.
  const setGender = (gender: string) => {
    onChange(gender);
    setFieldTouched('gender', true, false);
  };
  /**
   * DO NOT REMOVE THIS COMMENT HERE, ADDS TRANSLATION FOR SEX OPTIONS
   * t('male', 'Male')
   * t('female', 'Female')
   * t('other', 'Other')
   * t('unknown', 'Unknown')
   */

  return (
    <div className={styles.halfWidthInDesktopView}>
      <h4 className={styles.productiveHeading02Light}>{t('sexFieldLabelText', 'Sex')}</h4>
      <div className={styles.sexField}>
        <RadioButtonGroup
          name="gender"
          legendText={t('genderLabelText', 'Sex')}
          orientation="vertical"
          onChange={setGender}
          valueSelected={value}>
          {fieldConfigs.map((option) => (
            <RadioButton
              id={`gender-option-${option.value}`}
              key={option.label ?? option.value}
              labelText={t(option.label ?? option.value, option.label ?? option.value)}
              value={option.value}
            />
          ))}
        </RadioButtonGroup>
        {isTouched && error && <div className={styles.radioFieldError}>{t(error.message, 'Gender is required')}</div>}
      </div>
    </div>
  );
};
