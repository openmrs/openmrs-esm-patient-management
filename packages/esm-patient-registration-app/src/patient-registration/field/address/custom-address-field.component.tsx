import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Input } from '../../input/basic-input/input/input.component';
import { requiredRule, usePatternRule } from '../../validation/pattern-rules';
import type { FieldDefinition } from '../../../config-schema';
import styles from '../field.scss';

export interface AddressFieldProps {
  fieldDefinition: FieldDefinition;
}

export const AddressField: React.FC<AddressFieldProps> = ({ fieldDefinition }) => {
  const { t } = useTranslation();
  const labelText = t(`${fieldDefinition.label}`, `${fieldDefinition.label}`);
  const required = fieldDefinition?.validation?.required ?? false;
  usePatternRule(
    requiredRule(
      fieldDefinition.id,
      required,
      t('fieldRequired', '{{fieldName}} is required', { fieldName: labelText, interpolation: { escapeValue: false } }),
    ),
  );

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      <Input id={fieldDefinition.id} labelText={labelText} required={required} name={fieldDefinition.id} />
    </div>
  );
};
