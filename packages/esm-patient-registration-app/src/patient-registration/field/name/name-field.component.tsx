import React, { useCallback } from 'react';
import { useController, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ContentSwitcher, Switch } from '@carbon/react';
import { ExtensionSlot, useConfig } from '@openmrs/esm-framework';
import { useFormHelpers } from '../../form-adapter';
import { usePatientRegistrationContext } from '../../patient-registration-context';
import { Input } from '../../input/basic-input/input/input.component';
import type { RegistrationConfig } from '../../../config-schema';
import type { FormValues } from '../../patient-registration.types';
import styles from '../field.scss';

export const unidentifiedPatientAttributeTypeUuid = '8b56eac7-5c76-4b9c-8c6f-1deab8d3fc47';
const containsNoNumbers = /^([^0-9]*)$/;

function checkNumber(value: string) {
  if (!containsNoNumbers.test(value)) {
    return 'numberInNameDubious';
  }

  return undefined;
}

export const NameField = () => {
  const { t } = useTranslation();
  const { setCapturePhotoProps, setIsPhotoDeleted, currentPhoto, setFieldTouched, initialFormValues } =
    usePatientRegistrationContext();

  const {
    fieldConfigurations: {
      name: {
        displayCapturePhoto,
        allowUnidentifiedPatients,
        defaultUnknownGivenName,
        defaultUnknownFamilyName,
        displayMiddleName,
        displayReverseFieldOrder,
      },
    },
  } = useConfig<RegistrationConfig>();

  const unknownPatientPath = `attributes.${unidentifiedPatientAttributeTypeUuid}` as const;
  // The name toggle writes these fields, so this component owns their controllers and gives them to the inputs.
  const givenName = useController<FormValues>({ name: 'givenName' });
  const familyName = useController<FormValues>({ name: 'familyName' });
  // Not `useController`: no input shows the attribute, and registering it would add it as `undefined` to the form
  // values of a patient who does not have it.
  const isPatientUnknownValue = useWatch<FormValues>({ name: unknownPatientPath }) as string | undefined;
  const { setFieldValue: setFormFieldValue } = useFormHelpers();
  const setUnknownPatient = (value: string | undefined) => setFormFieldValue(unknownPatientPath, value);

  const isPatientUnknown = isPatientUnknownValue === 'true';

  const onCapturePhoto = useCallback(
    (dataUri: string, photoDateTime: string) => {
      if (setCapturePhotoProps) {
        setCapturePhotoProps({
          imageData: dataUri,
          dateTime: photoDateTime,
        });
        setIsPhotoDeleted?.(false);
        setFieldTouched('photo', true, false);
      }
    },
    [setCapturePhotoProps, setFieldTouched, setIsPhotoDeleted],
  );

  const onDeletePhoto = useCallback(() => {
    setCapturePhotoProps?.(null);
    setIsPhotoDeleted?.(Boolean(currentPhoto));
    setFieldTouched('photo', true, false);
  }, [currentPhoto, setCapturePhotoProps, setFieldTouched, setIsPhotoDeleted]);

  const toggleNameKnown = (e) => {
    if (e.name === 'known') {
      givenName.field.onChange('');
      familyName.field.onChange('');
      // A patient who started without the attribute goes back to not having it.
      const hadAttribute = initialFormValues?.attributes?.[unidentifiedPatientAttributeTypeUuid] !== undefined;
      setUnknownPatient(hadAttribute ? 'false' : undefined);
    } else {
      givenName.field.onChange(defaultUnknownGivenName);
      familyName.field.onChange(defaultUnknownFamilyName);
      setUnknownPatient('true');
    }
    // The writes above already validate: the names through their controllers, the attribute through `setValue`.
    setFieldTouched('givenName', true, false);
    setFieldTouched('familyName', true, false);
    setFieldTouched(unknownPatientPath, true, false);
  };

  const firstNameField = (
    <Input
      controller={givenName}
      id="givenName"
      name="givenName"
      labelText={t('givenNameLabelText', 'First Name')}
      checkWarning={checkNumber}
      required
    />
  );

  const middleNameField = displayMiddleName && (
    <Input
      id="middleName"
      name="middleName"
      labelText={t('middleNameLabelText', 'Middle Name')}
      checkWarning={checkNumber}
    />
  );

  const familyNameField = (
    <Input
      controller={familyName}
      id="familyName"
      name="familyName"
      labelText={t('familyNameLabelText', 'Family Name')}
      checkWarning={checkNumber}
      required
    />
  );

  return (
    <div>
      <h4 className={styles.productiveHeading02Light}>{t('fullNameLabelText', 'Full Name')}</h4>
      <div className={styles.grid}>
        {displayCapturePhoto && (
          <ExtensionSlot
            className={styles.photoExtension}
            name="capture-patient-photo-slot"
            state={{ onCapturePhoto, onDeletePhoto, initialState: currentPhoto }}
          />
        )}

        <div className={styles.nameField}>
          {(allowUnidentifiedPatients || isPatientUnknown) && (
            <>
              <div className={styles.dobContentSwitcherLabel}>
                <span className={styles.label01}>{t('patientNameKnown', "Patient's Name is Known?")}</span>
              </div>
              <ContentSwitcher
                className={styles.contentSwitcher}
                size="md"
                selectedIndex={isPatientUnknown ? 1 : 0}
                onChange={toggleNameKnown}>
                <Switch name="known">{t('yes', 'Yes')}</Switch>
                <Switch name="unknown">{t('no', 'No')}</Switch>
              </ContentSwitcher>
            </>
          )}
          {!isPatientUnknown &&
            (!displayReverseFieldOrder ? (
              <>
                {firstNameField}
                {middleNameField}
                {familyNameField}
              </>
            ) : (
              <>
                {familyNameField}
                {middleNameField}
                {firstNameField}
              </>
            ))}
        </div>
      </div>
    </div>
  );
};
