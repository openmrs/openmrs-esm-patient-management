import React from 'react';
import { type FieldPath, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, Select, SelectItem } from '@carbon/react';
import { getChangeValue } from '../../../form-adapter';
import type { FormValues } from '../../../patient-registration.types';

interface SelectInputProps {
  name: string;
  options: Array<string>;
  label: string;
  required?: boolean;
}

export const SelectInput: React.FC<SelectInputProps> = ({ name, options, label, required }) => {
  const {
    field: { value, onChange, onBlur, ref },
  } = useController<FormValues>({ name: name as FieldPath<FormValues> });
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
          onChange={(event) => onChange(getChangeValue(event))}
          onBlur={onBlur}
          ref={ref}
          labelText={labelText}>
          {selectOptions}
        </Select>
      </Layer>
    </div>
  );
};
