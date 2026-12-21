import React, { useCallback } from 'react';
import { get } from 'lodash-es';
import { type FieldPath, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { getMessage, useFieldHandlers, useFormHelpers } from '../../form-adapter';
import { Input } from '../../input/basic-input/input/input.component';
import ComboInput from '../../input/combo-input/combo-input.component';
import { requiredRule, usePatternRule } from '../../validation/pattern-rules';
import { useAddressEntries, useAddressEntryFetchConfig } from './address-hierarchy.resource';
import type { FormValues } from '../../patient-registration.types';

interface AddressComboBoxProps {
  attribute: {
    id: string;
    name: string;
    label: string;
    required?: boolean;
  };
}

interface AddressHierarchyLevelsProps {
  orderedAddressFields: Array<AddressComboBoxProps['attribute']>;
  mappedFields: string[];
}

const AddressComboBox: React.FC<AddressComboBoxProps> = ({ attribute }) => {
  const { t } = useTranslation();
  const fieldName = `address.${attribute.name}`;
  // Not `useController`: it registers the field, and after a reset removes the value of a level (an edit-mode load can
  // remove an address template default), the registered field writes its value from mount back into the form.
  const value = useWatch<FormValues>({ name: fieldName as FieldPath<FormValues> }) as string;
  const handlers = useFieldHandlers(fieldName);
  const { setFieldValue } = useFormHelpers();
  const { trigger } = useFormContext<FormValues>();
  const { fetchEntriesForField, searchString, updateChildElements } = useAddressEntryFetchConfig(attribute.name);
  const { entries, isLoadingAddressEntries, errorFetchingAddressEntries } = useAddressEntries(
    fetchEntriesForField,
    searchString,
  );
  const label = t(attribute.label) + (attribute?.required ? '' : ` (${t('optional', 'optional')})`);
  const { errors, touchedFields } = useFormState<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const error = getMessage(get(errors, fieldName));
  usePatternRule(
    requiredRule(
      fieldName,
      !!attribute?.required,
      t('fieldRequired', '{{fieldName}} is required', {
        fieldName: t(attribute.label),
        interpolation: { escapeValue: false },
      }),
    ),
  );

  const handleInputChange = useCallback(
    (newValue) => {
      if (value !== newValue) {
        // One validation for the level and the dependent levels it clears.
        setFieldValue(fieldName, newValue, false);
        updateChildElements();
        trigger();
      }
    },
    [value, fieldName, setFieldValue, updateChildElements, trigger],
  );

  const handleSelection = useCallback(
    (selectedItem) => {
      if (value !== selectedItem) {
        // One validation for the level and the dependent levels it clears.
        setFieldValue(fieldName, selectedItem, false);
        updateChildElements();
        trigger();
      }
    },
    [updateChildElements, value, fieldName, setFieldValue, trigger],
  );

  return (
    <ComboInput
      entries={entries}
      error={errorFetchingAddressEntries}
      isLoading={isLoadingAddressEntries}
      handleSelection={handleSelection}
      name={fieldName}
      fieldProps={{
        name: fieldName,
        value,
        ...handlers,
        id: attribute.name,
        labelText: label,
        required: attribute?.required,
        invalid: !!(get(touchedFields, fieldName) && error),
        invalidText: error,
      }}
      handleInputChange={handleInputChange}
    />
  );
};

const AddressHierarchyLevels: React.FC<AddressHierarchyLevelsProps> = ({ orderedAddressFields, mappedFields }) => {
  const { t } = useTranslation();

  return (
    <>
      {orderedAddressFields.map((attribute) =>
        mappedFields.includes(attribute.name) ? (
          <AddressComboBox key={attribute.id} attribute={attribute} />
        ) : (
          <Input
            key={attribute.id}
            name={`address.${attribute.name}`}
            labelText={t(attribute.label)}
            id={attribute.name}
            required={attribute.required}
          />
        ),
      )}
    </>
  );
};

export default AddressHierarchyLevels;
