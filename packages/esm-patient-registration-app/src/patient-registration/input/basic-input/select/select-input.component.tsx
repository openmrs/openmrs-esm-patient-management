import React from 'react';
import { type FieldPath, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, Select, SelectItem } from '@carbon/react';
import { useFieldHandlers } from '../../../form-adapter';
import type { FormValues } from '../../../patient-registration.types';

interface SelectInputProps {
  name: string;
  options: Array<string>;
  label: string;
  required?: boolean;
}

export const SelectInput: React.FC<SelectInputProps> = ({ name, options, label, required }) => {
  const {
    field: { value },
  } = useController<FormValues>({ name: name as FieldPath<FormValues> });
  const { onChange, onBlur } = useFieldHandlers(name);
  const { t } = useTranslation();
  const selectOptions = [
    <SelectItem disabled hidden text={`Select ${label}`} key="" value="" />,
    ...options.map((currentOption, index) => <SelectItem text={currentOption} value={currentOption} key={index} />),
  ];

  const labelText = required ? label : `${label} (${t('optional', 'optional')})`;

  return (
    <div style={{ marginBottom: '1rem' }}>
      <Layer>
        <Select
          id="identifier"
          name={name}
          value={value as string | undefined}
          onChange={onChange}
          onBlur={onBlur}
          labelText={labelText}>
          {selectOptions}
        </Select>
      </Layer>
    </div>
  );
};
