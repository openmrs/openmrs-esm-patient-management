import React, { useEffect, useState, useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SkeletonText, InlineNotification } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import { useResourcesContext } from '../../../resources-context';
import { useFormHelpers } from '../../form-adapter';
import { usePatientRegistrationContext } from '../../patient-registration-context';
import { Input } from '../../input/basic-input/input/input.component';
import { requiredRule, usePatternRule } from '../../validation/pattern-rules';
import { useOrderedAddressHierarchyLevels } from './address-hierarchy.resource';
import AddressHierarchyLevels from './address-hierarchy-levels.component';
import AddressSearchComponent from './address-search.component';
import type { FormValues } from '../../patient-registration.types';
import styles from '../field.scss';

export const AddressComponent: React.FC = () => {
  const config = useConfig();
  const { t } = useTranslation();
  const { setFieldValue } = useFormHelpers();
  const { recordInitialFieldValue } = usePatientRegistrationContext();
  const { getValues, trigger } = useFormContext<FormValues>();
  const { orderedFields, isLoadingFieldOrder, errorFetchingFieldOrder } = useOrderedAddressHierarchyLevels();

  const {
    fieldConfigurations: {
      address: {
        useAddressHierarchy: { enabled: addressHierarchyEnabled, useQuickSearch, searchAddressByLevel },
      },
    },
  } = config;

  const { addressTemplate } = useResourcesContext();
  const addressLayout = useMemo(() => {
    if (!addressTemplate?.lines) {
      return [];
    }

    const allFields = addressTemplate?.lines?.flat();
    const fields = allFields?.filter(({ isToken }) => isToken === 'IS_ADDR_TOKEN');
    const allRequiredFields = Object.fromEntries(addressTemplate?.requiredElements?.map((curr) => [curr, curr]) || []);
    return fields.map(({ displayText, codeName }) => {
      return {
        id: codeName,
        name: codeName,
        label: displayText,
        required: Boolean(allRequiredFields[codeName]),
      };
    });
  }, [addressTemplate]);

  const [selected, setSelected] = useState('');

  useEffect(() => {
    if (addressTemplate?.elementDefaults && Object.keys(addressTemplate.elementDefaults).length) {
      // A default fills only an empty field, so it does not replace a saved address value when the template loads
      // after the patient. One validation for all the defaults.
      Object.entries(addressTemplate.elementDefaults).forEach(([name, defaultValue]) => {
        const path = `address.${name}` as const;
        if (getValues(path)) {
          return;
        }
        recordInitialFieldValue?.(path, defaultValue);
        setFieldValue(path, defaultValue, false);
      });
      trigger();
    }
  }, [addressTemplate, getValues, setFieldValue, trigger, recordInitialFieldValue]);

  const orderedAddressFields = useMemo(() => {
    if (isLoadingFieldOrder || errorFetchingFieldOrder) {
      return [];
    }

    const orderMap = Object.fromEntries((orderedFields ?? []).map((field, indx) => [field, indx]));
    // Fields that are not in the hierarchy go last, in the order of the address template.
    const getOrder = (name: string) => orderMap[name] ?? Object.keys(orderMap).length;

    return [...addressLayout].sort(
      (existingField1, existingField2) => getOrder(existingField1.name) - getOrder(existingField2.name),
    );
  }, [isLoadingFieldOrder, errorFetchingFieldOrder, orderedFields, addressLayout]);

  if (addressTemplate && !Object.keys(addressTemplate)?.length) {
    return (
      <AddressComponentContainer>
        <div role="progressbar" aria-label={t('loading', 'Loading')}>
          <SkeletonText />
        </div>
      </AddressComponentContainer>
    );
  }

  if (!addressHierarchyEnabled) {
    return (
      <AddressComponentContainer>
        {addressLayout.map((attributes, index) => (
          <AddressInput key={`combo_input_${index}`} attributes={attributes} value={selected} />
        ))}
      </AddressComponentContainer>
    );
  }

  if (isLoadingFieldOrder) {
    return (
      <AddressComponentContainer>
        <div role="progressbar" aria-label={t('loading', 'Loading')}>
          <SkeletonText />
        </div>
      </AddressComponentContainer>
    );
  }

  if (errorFetchingFieldOrder) {
    return (
      <AddressComponentContainer>
        <InlineNotification
          style={{ margin: '0', minWidth: '100%' }}
          kind="error"
          lowContrast={true}
          title={t('errorFetchingOrderedFields', 'Error occurred fetching ordered fields for address hierarchy')}
        />
      </AddressComponentContainer>
    );
  }

  return (
    <AddressComponentContainer>
      {useQuickSearch && <AddressSearchComponent addressLayout={orderedAddressFields} />}
      {searchAddressByLevel ? (
        <AddressHierarchyLevels orderedAddressFields={orderedAddressFields} />
      ) : (
        orderedAddressFields.map((attributes, index) => (
          <AddressInput key={`combo_input_${index}`} attributes={attributes} value={selected} />
        ))
      )}
    </AddressComponentContainer>
  );
};

const AddressInput: React.FC<{
  attributes: { name: string; label: string; required: boolean };
  value: string;
}> = ({ attributes, value }) => {
  const { t } = useTranslation();
  const name = `address.${attributes.name}`;
  const labelText = t(attributes.label);
  usePatternRule(
    requiredRule(
      name,
      attributes.required,
      t('fieldRequired', '{{fieldName}} is required', { fieldName: labelText, interpolation: { escapeValue: false } }),
    ),
  );

  return <Input name={name} labelText={labelText} id={attributes.name} value={value} required={attributes.required} />;
};

const AddressComponentContainer = ({ children }) => {
  const { t } = useTranslation();

  return (
    <div>
      <h4 className={styles.productiveHeading02Light}>{t('addressHeader', 'Address')}</h4>
      <div
        style={{
          paddingBottom: '5%',
        }}>
        {children}
      </div>
    </div>
  );
};
