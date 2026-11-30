import React, { useEffect } from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Field } from '../../field/field.component';
import { usePatientRegistrationContext } from '../../patient-registration-context';
import type { FormValues } from '../../patient-registration.types';
import styles from './../section.scss';

export interface DemographicsSectionProps {
  fields: Array<string>;
}

export const DemographicsSection: React.FC<DemographicsSectionProps> = ({ fields }) => {
  const { t } = useTranslation();
  const {
    field: { value: addNameInLocalLanguage },
    fieldState: { isTouched: touched },
  } = useController<FormValues, 'addNameInLocalLanguage'>({ name: 'addNameInLocalLanguage' });
  const { setFieldValue } = usePatientRegistrationContext();

  useEffect(() => {
    if (!addNameInLocalLanguage && touched) {
      setFieldValue('additionalGivenName', '');
      setFieldValue('additionalMiddleName', '');
      setFieldValue('additionalFamilyName', '');
    }
  }, [addNameInLocalLanguage, touched, setFieldValue]);

  return (
    <section className={styles.formSection} aria-label={t('demographicsSectionLabel', 'Demographics Section')}>
      {fields.map((field) => (
        <Field key={`demographics-${field}`} name={field} />
      ))}
    </section>
  );
};
