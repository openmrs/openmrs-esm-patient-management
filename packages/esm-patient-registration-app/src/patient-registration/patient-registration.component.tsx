import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Button, InlineLoading, InlineNotification, Link } from '@carbon/react';
import { XAxis } from '@carbon/react/icons';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FormProvider,
  type FieldPath,
  type UseFormGetFieldState,
  useForm,
  useFormContext,
  useFormState,
} from 'react-hook-form';
import { cloneDeep, has, isEmpty, isEqual, isPlainObject, set, uniq } from 'lodash-es';
import {
  createErrorHandler,
  interpolateUrl,
  showSnackbar,
  useConfig,
  usePatient,
  usePatientPhoto,
} from '@openmrs/esm-framework';
import { builtInSections, type RegistrationConfig, type SectionDefinition } from '../config-schema';
import { cancelRegistration, filterOutUndefinedPatientIdentifiers, scrollIntoView } from './patient-registration-utils';
import { getValidationSchema } from './validation/patient-registration-validation';
import { createPatternRuleRegistry, PatternRulesProvider } from './validation/pattern-rules';
import { DummyDataInput } from './input/dummy-data/dummy-data-input.component';
import { useFormHelpers, useRevalidateOnChange, useStableFormValues } from './form-adapter';
import { getLeafPaths, removeUndefinedLeaves } from './form-values-utils';
import { createRegistrationResolver } from './registration-resolver';
import { PatientRegistrationContextProvider } from './patient-registration-context';
import { useResourcesContext } from '../resources-context';
import { SectionWrapper } from './section/section-wrapper.component';
import { type CapturePhotoProps, type FormValues } from './patient-registration.types';
import { type SavePatientForm, SavePatientTransactionManager } from './form-manager';
import { useInitialFormValues, usePatientUuidMap } from './patient-registration-hooks';
import { useNameTemplate } from './field/name/name-template.resource';
import { alwaysRequiredNameFields, withNameTemplateFields } from './field/name/name-template';
import {
  getDefaultNameLabel,
  getNameTemplateLayout,
  unidentifiedPatientAttributeTypeUuid,
} from './field/name/name-field.component';
import BeforeSavePrompt from './before-save-prompt.component';
import styles from './patient-registration.scss';

let exportedInitialFormValuesForTesting = {} as FormValues;

export interface PatientRegistrationProps {
  savePatientForm: SavePatientForm;
}

export const PatientRegistration: React.FC<PatientRegistrationProps> = ({ savePatientForm }) => {
  const { patientUuid } = useParams();

  return <PatientRegistrationForm key={patientUuid ?? 'new-patient'} savePatientForm={savePatientForm} />;
};

const PatientRegistrationForm: React.FC<PatientRegistrationProps> = ({ savePatientForm }) => {
  const { t } = useTranslation();
  const { patientUuid: uuidOfPatientToEdit } = useParams();
  const { isLoading: isLoadingPatientToEdit, patient: patientToEdit } = usePatient(uuidOfPatientToEdit);
  const config = useConfig<RegistrationConfig>();

  const [initialFormValues, setInitialFormValues] = useInitialFormValues(patientToEdit, uuidOfPatientToEdit);

  const { nameTemplate } = useNameTemplate(config.fieldConfigurations.name.nameTemplate);
  const formInitialValues = useMemo(
    () =>
      withNameTemplateFields(initialFormValues, nameTemplate, {
        applyDefaults:
          !uuidOfPatientToEdit && initialFormValues.attributes?.[unidentifiedPatientAttributeTypeUuid] !== 'true',
      }),
    [initialFormValues, nameTemplate, uuidOfPatientToEdit],
  );
  const requiredNameParts = useMemo(
    () =>
      nameTemplate?.lines
        ? getNameTemplateLayout(nameTemplate, (name) => getDefaultNameLabel(t, name))
            .filter(({ name, required }) => required && !alwaysRequiredNameFields.includes(name))
            .map(({ name, label }) => ({ name, message: t('nameFieldRequired', '{{label}} is required', { label }) }))
        : [],
    [nameTemplate, t],
  );

  const patternRules = useRef(createPatternRuleRegistry()).current;
  const validationSchema = useMemo(
    () => getValidationSchema(config, t, patternRules.getRules, requiredNameParts),
    [config, t, patternRules, requiredNameParts],
  );

  const form = useForm<FormValues>({
    defaultValues: formInitialValues,
    resolver: createRegistrationResolver(validationSchema),
    mode: 'all',
    // React Hook Form focuses only fields that pass the controller's `ref`, in registration order. The sex, date and
    // address fields do not, so `focusFirstInvalidField` focuses the first invalid field in form order.
    shouldFocusError: false,
  });
  const { reset } = form;

  // The values the unsaved-changes prompt compares the form against: the initial values, plus the defaults that
  // fields apply on mount. It changes together with the form's reset below, so the two always describe the same state.
  const baselineValuesRef = useRef<FormValues | null>(null);
  if (baselineValuesRef.current === null) {
    baselineValuesRef.current = cloneDeep(formInitialValues);
  }

  // New initial values reset the values, touched state and errors.
  const previousInitialFormValues = useRef(formInitialValues);
  useEffect(() => {
    if (!isEqual(previousInitialFormValues.current, formInitialValues)) {
      previousInitialFormValues.current = formInitialValues;
      baselineValuesRef.current = cloneDeep(formInitialValues);
      // `keepIsValid` keeps React Hook Form's mounted flag on if a later change reads `formState.isValid`; with the
      // flag off, `getValues` returns the default values and `setValue` events carry no field name. The cost: such a
      // reader sees a stale `isValid` after this reset until the next validation.
      reset(formInitialValues, { keepIsValid: true });
    }
  }, [formInitialValues, reset]);

  useEffect(() => {
    exportedInitialFormValuesForTesting = initialFormValues;
  }, [initialFormValues]);

  return (
    <FormProvider {...form}>
      <PatientRegistrationFormContent
        savePatientForm={savePatientForm}
        uuidOfPatientToEdit={uuidOfPatientToEdit}
        isLoadingPatientToEdit={isLoadingPatientToEdit}
        patientToEdit={patientToEdit}
        initialFormValues={initialFormValues}
        setInitialFormValues={setInitialFormValues}
        baselineValuesRef={baselineValuesRef}
        patternRules={patternRules}
      />
    </FormProvider>
  );
};

interface PatientRegistrationFormContentProps extends PatientRegistrationProps {
  uuidOfPatientToEdit: string | undefined;
  isLoadingPatientToEdit: boolean;
  patientToEdit: ReturnType<typeof usePatient>['patient'];
  initialFormValues: FormValues;
  setInitialFormValues: ReturnType<typeof useInitialFormValues>[1];
  baselineValuesRef: React.RefObject<FormValues | null>;
  patternRules: ReturnType<typeof createPatternRuleRegistry>;
}

const PatientRegistrationFormContent: React.FC<PatientRegistrationFormContentProps> = ({
  savePatientForm,
  uuidOfPatientToEdit,
  isLoadingPatientToEdit,
  patientToEdit,
  initialFormValues,
  setInitialFormValues,
  baselineValuesRef,
  patternRules,
}) => {
  const { t } = useTranslation();
  const { currentSession, identifierTypes } = useResourcesContext();
  const { search } = useLocation();
  const config = useConfig<RegistrationConfig>();
  const { control, getValues, setValue, getFieldState, trigger, handleSubmit, reset } = useFormContext<FormValues>();
  const { isSubmitting } = useFormState({ control });
  const revalidation = useRevalidateOnChange();
  const { setFieldValue, setFieldTouched } = useFormHelpers();

  const [patientUuidMap] = usePatientUuidMap({}, patientToEdit, uuidOfPatientToEdit);

  const [target, setTarget] = useState<undefined | string>();
  const [capturePhotoProps, setCapturePhotoProps] = useState<CapturePhotoProps | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  // Adds a default that a field applies on mount to the baseline, so it does not count as a change by the user.
  const recordInitialFieldValue = useCallback(
    (field: string, value: unknown) => {
      if (baselineValuesRef.current && !has(baselineValuesRef.current, field)) {
        set(baselineValuesRef.current, field, cloneDeep(value));
      }
    },
    [baselineValuesRef],
  );

  const location = currentSession?.sessionLocation?.uuid;
  const inEditMode = isLoadingPatientToEdit ? undefined : !!(uuidOfPatientToEdit && patientToEdit);
  const showDummyDataInput = useMemo(
    () => localStorage.getItem('openmrs:devtools') === 'true' && !inEditMode,
    [inEditMode],
  );
  const { data: photo } = usePatientPhoto(patientToEdit?.id);
  const savePatientTransactionManager = useRef(new SavePatientTransactionManager());

  const sections: Array<SectionDefinition> = useMemo(() => {
    return config.sections
      .map(
        (sectionName) =>
          config.sectionDefinitions.filter((s) => s.id === sectionName)[0] ??
          builtInSections.filter((s) => s.id === sectionName)[0],
      )
      .filter((s) => s);
  }, [config.sections, config.sectionDefinitions]);

  const onFormSubmit = async (submittedValues: FormValues) => {
    // React Hook Form keeps an `undefined` value for each field that was touched without a value. Remove those keys,
    // because the save treats every `obs` key as an obs to post.
    // Person attributes stay as they are: a saved attribute that loads without a value (for example a concept
    // attribute whose concept is gone) keeps its key, so the save deletes it.
    const values = {
      ...removeUndefinedLeaves(submittedValues),
      ...(submittedValues.attributes && { attributes: submittedValues.attributes }),
    };
    const updatedFormValues = { ...values, identifiers: filterOutUndefinedPatientIdentifiers(values.identifiers) };
    try {
      await savePatientForm(
        !inEditMode,
        updatedFormValues,
        patientUuidMap,
        capturePhotoProps,
        location,
        initialFormValues['identifiers'],
        currentSession,
        config,
        savePatientTransactionManager.current,
      );

      showSnackbar({
        subtitle: inEditMode
          ? t('updatePatientSuccessSnackbarSubtitle', "The patient's information has been successfully updated")
          : t(
              'registerPatientSuccessSnackbarSubtitle',
              'The patient can now be found by searching for them using their name or ID number',
            ),
        title: inEditMode
          ? t('updatePatientSuccessSnackbarTitle', 'Patient Details Updated')
          : t('registerPatientSuccessSnackbarTitle', 'New Patient Created'),
        kind: 'success',
        isLowContrast: true,
      });

      const afterUrl = new URLSearchParams(search).get('afterUrl');
      const redirectUrl = interpolateUrl(afterUrl || config.links.submitButton, { patientUuid: values.patientUuid });

      setTarget(redirectUrl);
    } catch (error) {
      // A validation failure can come back with only field errors and an empty `globalErrors` list.
      const validationMessages = uniq(
        [
          ...(error.responseBody?.error?.globalErrors ?? []),
          ...Object.values<Array<{ message: string }>>(error.responseBody?.error?.fieldErrors ?? {}).flat(),
        ].map(({ message }) => message),
      );
      if (validationMessages.length) {
        validationMessages.forEach((message) => {
          showSnackbar({
            title: inEditMode
              ? t('updatePatientErrorSnackbarTitle', 'Patient Details Update Failed')
              : t('registrationErrorSnackbarTitle', 'Patient Registration Failed'),
            subtitle: message,
            kind: 'error',
          });
        });
      } else if (error.responseBody?.error?.message) {
        showSnackbar({
          title: inEditMode
            ? t('updatePatientErrorSnackbarTitle', 'Patient Details Update Failed')
            : t('registrationErrorSnackbarTitle', 'Patient Registration Failed'),
          subtitle: error.responseBody.error.message,
          kind: 'error',
        });
      } else {
        createErrorHandler()(error);
      }
    }
  };

  const touchAllFields = () => {
    revalidation.pause();
    try {
      for (const path of getLeafPaths(getValues())) {
        const fieldPath = path as FieldPath<FormValues>;
        setValue(fieldPath, getValues(fieldPath), { shouldTouch: true });
      }
    } finally {
      revalidation.resume();
    }
  };

  // Mark every field touched, then validate and save. Native validation can block the submit event; the button's
  // click handler still marks the fields touched, validates and moves the focus.
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    touchAllFields();
    // React Hook Form rethrows errors from the submit handler. Log them instead.
    return handleSubmit(onFormSubmit)(event).catch((reason) => {
      console.warn('Warning: An unhandled error was caught from submitForm()', reason);
    });
  };

  const setValues = (newValues: FormValues) => {
    // Replaces all values and keeps the rest of the form state.
    reset(newValues, {
      keepDefaultValues: true,
      keepTouched: true,
      keepErrors: true,
      keepDirty: true,
      keepIsSubmitted: true,
      keepSubmitCount: true,
    });
    trigger();
  };

  const contextValue = {
    identifierTypes,
    inEditMode,
    setFieldValue,
    setFieldTouched,
    setCapturePhotoProps,
    currentPhoto: photo?.imageSrc,
    initialFormValues,
    setInitialFormValues,
    recordInitialFieldValue,
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} ref={formRef}>
      <UnsavedChangesPrompt
        baselineValues={baselineValuesRef}
        hasNewPhoto={Boolean(capturePhotoProps)}
        redirect={target}
      />
      <div className={styles.formContainer}>
        {/* Navigation Sidebar */}
        <div className={styles.stickyColumn}>
          <h4>
            {inEditMode ? t('editPatientDetails', 'Edit patient details') : t('createNewPatient', 'Create new patient')}
          </h4>
          {showDummyDataInput && <DummyDataInput setValues={setValues} />}
          <p className={styles.label01}>{t('jumpTo', 'Jump to')}</p>
          {sections.map((section) => (
            <div className={classNames(styles.space05, styles.touchTarget)} key={section.name}>
              <Link className={styles.linkName} onClick={() => scrollIntoView(section.id)}>
                <XAxis size={16} /> {t(`${section.id}Section`, section.name)}
              </Link>
            </div>
          ))}
          <hr className={styles.divider} />
          {submitAttempted && <FormErrorNotification formRef={formRef} inEditMode={inEditMode} />}
          <Button
            className={styles.submitButton}
            type="submit"
            onClick={() => {
              setSubmitAttempted(true);
              touchAllFields();
              // After the click handlers, the browser runs native validation, and it or the date picker focuses the
              // first natively invalid field. The timeout moves the focus after that.
              trigger().then(() =>
                setTimeout(() => formRef.current && focusFirstInvalidField(formRef.current, getFieldState)),
              );
            }}
            // Current session and identifiers are required for patient registration.
            // If currentSession or identifierTypes are not available, then the
            // user should be blocked to register the patient.
            disabled={!currentSession || !identifierTypes || isSubmitting}>
            {isSubmitting ? (
              <InlineLoading
                className={styles.spinner}
                description={`${t('submitting', 'Submitting')} ...`}
                iconDescription="submitting"
              />
            ) : inEditMode ? (
              t('updatePatient', 'Update patient')
            ) : (
              t('registerPatient', 'Register patient')
            )}
          </Button>
          <Button className={styles.cancelButton} kind="secondary" onClick={cancelRegistration}>
            {t('cancel', 'Cancel')}
          </Button>
        </div>
        {/* Registration Form */}
        <div className={styles.infoGrid}>
          <PatientRegistrationContextProvider value={contextValue}>
            <PatternRulesProvider registry={patternRules}>
              {sections.map((section, index) => (
                <SectionWrapper key={`registration-section-${section.id}`} sectionDefinition={section} index={index} />
              ))}
            </PatternRulesProvider>
          </PatientRegistrationContextProvider>
        </div>
      </div>
    </form>
  );
};

interface FormErrorNotificationProps {
  formRef: React.RefObject<HTMLFormElement>;
  inEditMode: boolean | undefined;
}

/**
 * Shows the error notification while the form has an error. It watches the values and errors itself, so only this
 * component re-renders when a value changes, not the whole form.
 */
const FormErrorNotification: React.FC<FormErrorNotificationProps> = ({ formRef, inEditMode }) => {
  const { t } = useTranslation();
  const { control } = useFormContext<FormValues>();
  const { errors } = useFormState({ control });
  const values = useStableFormValues();
  // Some fields are required only through their native `required` attribute, not through the schema. The browser
  // blocks the submit for them, so the form reads their state from the DOM.
  const [hasNativeErrors, setHasNativeErrors] = useState(false);

  useEffect(() => {
    // Not `checkValidity()`: it fires `invalid` events, and the date picker takes the focus on them. A custom error is
    // left out: the date picker sets one to show a schema error, which `errors` already has.
    setHasNativeErrors(
      Array.from(formRef.current.elements).some((element) => {
        const { validity } = element as HTMLInputElement;
        return validity?.valid === false && !validity.customError;
      }),
    );
  }, [formRef, values]);

  if (isEmpty(errors) && !hasNativeErrors) {
    return null;
  }

  return (
    <InlineNotification
      className={styles.errorNotification}
      kind="error"
      lowContrast
      hideCloseButton
      role="alert"
      title={
        inEditMode
          ? t('patientDetailsNotUpdated', 'Patient details not updated')
          : t('patientNotRegistered', 'Patient not registered')
      }
      subtitle={t('correctFieldsWithErrors', 'Correct the fields with errors, then try again.')}
    />
  );
};

/**
 * Focuses the first field in form order that shows itself invalid, fails native validation or has an error. Elements
 * that cannot take the focus, such as the hidden input of a date picker, are skipped.
 */
function focusFirstInvalidField(form: HTMLFormElement, getFieldState: UseFormGetFieldState<FormValues>) {
  const candidates = form.querySelectorAll<HTMLElement>('input, select, textarea, [aria-invalid="true"]');
  for (const element of Array.from(candidates)) {
    const name = (element.getAttribute('name') || element.id) as FieldPath<FormValues>;
    const isInvalid =
      element.getAttribute('aria-invalid') === 'true' || element.matches(':invalid') || !!getFieldState(name).error;
    if (isInvalid && !element.matches(':disabled')) {
      element.focus();
      if (element.ownerDocument.activeElement === element) {
        return;
      }
    }
  }
}

/**
 * The values without the blank ones: `undefined`, which React Hook Form stores for a field touched without a value,
 * `''`, which a field that started without a value holds once it is cleared, `null`, which the birthdate starts as
 * before a cleared date leaves `''`, and the empty groups such fields leave behind, for example `attributes: {}`.
 * List items are cleaned but kept, so adding or removing one still counts as a change; restoring a deleted
 * relationship, for example, leaves `action: undefined` on its item.
 */
function withoutEmptyValues<T>(values: T): T {
  if (Array.isArray(values)) {
    return values.map(withoutEmptyValues) as T;
  }
  if (!isPlainObject(values)) {
    return values;
  }

  const result = {};
  for (const [key, value] of Object.entries(values as object)) {
    const cleaned = withoutEmptyValues(value);
    if (cleaned !== undefined && cleaned !== null && cleaned !== '' && !(isPlainObject(cleaned) && isEmpty(cleaned))) {
      result[key] = cleaned;
    }
  }
  return result as T;
}

interface UnsavedChangesPromptProps {
  baselineValues: React.RefObject<FormValues | null>;
  hasNewPhoto: boolean;
  redirect: string | undefined;
}

/**
 * Arms the unsaved-changes prompt when the form values differ from the baseline. It watches the values itself, so
 * only this component re-renders when a value changes, not the whole form.
 */
const UnsavedChangesPrompt: React.FC<UnsavedChangesPromptProps> = ({ baselineValues, hasNewPhoto, redirect }) => {
  const values = useStableFormValues();
  const hasChanges = !isEqual(withoutEmptyValues(baselineValues.current), withoutEmptyValues(values));

  return <BeforeSavePrompt when={hasChanges || hasNewPhoto} redirect={redirect} />;
};

/**
 * @internal
 * Just exported for testing
 */
export { exportedInitialFormValuesForTesting as initialFormValues };
