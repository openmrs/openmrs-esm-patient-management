import React from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '../../input/basic-input/input/input.component';
import { requiredRule, usePatternRule } from '../../validation/pattern-rules';

interface AddressInputProps {
  attributes: { name: string; label: string; required?: boolean };
  value?: string;
}

export const AddressInput: React.FC<AddressInputProps> = ({ attributes, value }) => {
  const { t } = useTranslation();
  const name = `address.${attributes.name}`;
  const labelText = t(attributes.label);
  usePatternRule(
    requiredRule(
      name,
      !!attributes.required,
      t('fieldRequired', '{{fieldName}} is required', { fieldName: labelText, interpolation: { escapeValue: false } }),
    ),
  );

  return <Input name={name} labelText={labelText} id={attributes.name} value={value} required={attributes.required} />;
};
