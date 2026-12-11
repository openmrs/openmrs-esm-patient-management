import React from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Checkbox, Layer } from '@carbon/react';
import { Field } from '../../field/field.component';
import type { FormValues } from '../../patient-registration.types';
import { validationDeps } from '../../validation/validation-deps';
import styles from './../section.scss';

export interface DeathInfoSectionProps {
  fields: Array<string>;
}

export const DeathInfoSection: React.FC<DeathInfoSectionProps> = ({ fields }) => {
  const { t } = useTranslation();
  const {
    field: { value: isDead, onChange },
  } = useController<FormValues, 'isDead'>({ name: 'isDead', rules: { deps: validationDeps.isDead } });
  const today = new Date();

  return (
    <section className={styles.formSection} aria-label={t('deathInfoSectionLabel', 'Death Info Section')}>
      <section className={styles.fieldGroup}>
        <Layer>
          <div className={styles.isDeadFieldContainer}>
            <Checkbox
              checked={isDead}
              id="isDead"
              labelText={t('isDeadInputLabel', 'Is dead')}
              onChange={(event, { checked }) => onChange(checked)}
            />
          </div>
        </Layer>
        {isDead ? fields.map((field) => <Field key={`death-info-${field}`} name={field} />) : null}
      </section>
    </section>
  );
};
