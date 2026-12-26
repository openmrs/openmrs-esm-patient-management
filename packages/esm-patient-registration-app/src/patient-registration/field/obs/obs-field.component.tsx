import React, { useMemo } from 'react';
import classNames from 'classnames';
import { get } from 'lodash-es';
import { useController, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { InlineNotification, Layer, Select, SelectItem } from '@carbon/react';
import { OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import { getMessage, useFieldHandlers, useFormHelpers } from '../../form-adapter';
import { Input } from '../../input/basic-input/input/input.component';
import { useConcept, useConceptAnswers } from '../field.resource';
import { hasBadInput, hasValue, requiredRule, usePatternRule } from '../../validation/pattern-rules';
import { useDateFieldRules } from '../../validation/date-field-rules';
import type { FieldPath } from 'react-hook-form';
import type { ConceptResponse, FormValues } from '../../patient-registration.types';
import type { FieldDefinition, RegistrationConfig } from '../../../config-schema';
import type { PatternRule, ValueRule } from '../../validation/pattern-rules';
import styles from './../field.scss';

export interface ObsFieldProps {
  fieldDefinition: FieldDefinition;
}

export function ObsField({ fieldDefinition }: ObsFieldProps) {
  const { t } = useTranslation();
  const { data: concept, isLoading } = useConcept(fieldDefinition.uuid);
  const config = useConfig<RegistrationConfig>();

  if (!config.registrationObs.encounterTypeUuid) {
    console.error(
      'The registration form has been configured to have obs fields, ' +
        'but no registration encounter type has been configured. Obs fields ' +
        'will not be displayed.',
    );
    return null;
  }

  if (isLoading) {
    return null;
  }

  switch (concept.datatype.display) {
    case 'Text':
      return (
        <TextObsField
          concept={concept}
          validationRegex={fieldDefinition.validation.matches}
          label={fieldDefinition.label}
          required={fieldDefinition.validation.required}
        />
      );
    case 'Numeric':
      return (
        <NumericObsField
          concept={concept}
          label={fieldDefinition.label}
          required={fieldDefinition.validation.required}
        />
      );
    case 'Date':
      return (
        <DateObsField
          concept={concept}
          label={fieldDefinition.label}
          required={fieldDefinition.validation.required}
          allowPastDates={fieldDefinition.allowPastDates}
          allowFutureDates={fieldDefinition.allowFutureDates}
        />
      );
    case 'Coded':
      return (
        <CodedObsField
          concept={concept}
          answerConceptSetUuid={fieldDefinition.answerConceptSetUuid}
          label={fieldDefinition.label}
          required={fieldDefinition.validation.required}
          customConceptAnswers={fieldDefinition.customConceptAnswers}
        />
      );
    default:
      return (
        <InlineNotification kind="error" title={t('error', 'Error')}>
          {t(
            'obsFieldUnknownDatatype',
            `Concept for obs field '{{fieldDefinitionId}}' has unknown datatype '{{datatypeName}}'`,
            { fieldDefinitionId: fieldDefinition.id, datatypeName: concept.datatype.display },
          )}
        </InlineNotification>
      );
  }
}

interface TextObsFieldProps {
  concept: ConceptResponse;
  validationRegex: string;
  label: string;
  required?: boolean;
}

function TextObsField({ concept, validationRegex, label, required }: TextObsFieldProps) {
  const { t } = useTranslation();

  const fieldName = `obs.${concept.uuid}`;
  const invalidInputMessage = t('invalidInput', 'Invalid Input');
  const regexRule: PatternRule | null =
    validationRegex && typeof validationRegex === 'string'
      ? { path: fieldName, pattern: validationRegex, message: invalidInputMessage, onInvalidPattern: 'throw' }
      : null;
  usePatternRule(regexRule);
  const labelText = label || concept.display;
  usePatternRule(
    requiredRule(
      fieldName,
      !!required,
      t('fieldRequired', '{{fieldName}} is required', { fieldName: labelText, interpolation: { escapeValue: false } }),
    ),
  );

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      <Input id={fieldName} name={fieldName} labelText={labelText} required={required} />
    </div>
  );
}

interface NumericObsFieldProps {
  concept: ConceptResponse;
  label: string;
  required?: boolean;
}

function NumericObsField({ concept, label, required }: NumericObsFieldProps) {
  const { t } = useTranslation();
  const fieldName = `obs.${concept.uuid}`;
  const labelText = label || concept.display;
  // Before the required rule, so a required field with `1e` shows this error
  usePatternRule({
    path: fieldName,
    message: t('obsInvalidNumber', '{{fieldName}} must be a number', {
      fieldName: labelText,
      interpolation: { escapeValue: false },
    }),
    isValid: () => !hasBadInput(fieldName),
  });
  usePatternRule(
    requiredRule(
      fieldName,
      !!required,
      t('fieldRequired', '{{fieldName}} is required', { fieldName: labelText, interpolation: { escapeValue: false } }),
    ),
  );
  // Only when the concept says no decimals; a missing `allowDecimal` blocks nothing
  const wholeNumberRule: ValueRule | null =
    concept.allowDecimal === false
      ? {
          path: fieldName,
          message: t('obsWholeNumber', '{{fieldName}} must be a whole number', {
            fieldName: labelText,
            interpolation: { escapeValue: false },
          }),
          isValid: (value) => !hasValue(value) || Number.isInteger(Number(value)),
        }
      : null;
  usePatternRule(wholeNumberRule);

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      <Input id={fieldName} name={fieldName} labelText={labelText} required={required} type="number" />
    </div>
  );
}

interface DateObsFieldProps {
  concept: ConceptResponse;
  label: string;
  required?: boolean;
  allowPastDates?: boolean;
  allowFutureDates?: boolean;
}

function DateObsField({ concept, label, required, allowPastDates, allowFutureDates }: DateObsFieldProps) {
  const { t } = useTranslation();
  const fieldName = `obs.${concept.uuid}`;
  // Not `useController`: a cleared picker writes `undefined`, and `useController` would then show the date the field
  // had when it mounted, such as a saved date in edit mode.
  const value = useWatch<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const { errors, touchedFields } = useFormState<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const error = getMessage(get(errors, fieldName));
  const { onBlur } = useFieldHandlers(fieldName);
  const { setFieldValue } = useFormHelpers();
  const futureDatesAllowed = allowFutureDates ?? true;
  const pastDatesAllowed = allowPastDates ?? true;
  const labelText = label || concept.display;
  useDateFieldRules(
    fieldName,
    { required, allowPastDates, allowFutureDates },
    {
      required: t('fieldRequired', '{{fieldName}} is required', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      inThePast: t('dateInThePast', '{{fieldName}} cannot be in the past', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      inTheFuture: t('dateInTheFuture', '{{fieldName}} cannot be in the future', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
      beforeMinimum: t('dateBeforeMinimum', '{{fieldName}} cannot be before 1793', {
        fieldName: labelText,
        interpolation: { escapeValue: false },
      }),
    },
  );

  const onDateChange = (date: Date) => {
    setFieldValue(fieldName, date);
  };

  return (
    <Layer>
      <div className={styles.dobField}>
        <OpenmrsDatePicker
          id={fieldName}
          name={fieldName}
          // Without the event, so the blur touches this field and not the blurred date segment
          onBlur={() => onBlur()}
          isRequired={required}
          onChange={onDateChange}
          labelText={labelText}
          invalid={!!(get(touchedFields, fieldName) && error)}
          // An empty text keeps react-aria's own range message hidden; the form shows its own.
          invalidText={error ?? ''}
          value={value as Date}
          minDate={!pastDatesAllowed ? new Date() : undefined}
          maxDate={!futureDatesAllowed ? new Date() : undefined}
        />
      </div>
    </Layer>
  );
}

interface CodedObsFieldProps {
  concept: ConceptResponse;
  answerConceptSetUuid?: string;
  label?: string;
  required?: boolean;
  customConceptAnswers: Array<{ uuid: string; label?: string }>;
}

function CodedObsField({ concept, answerConceptSetUuid, label, required, customConceptAnswers }: CodedObsFieldProps) {
  const { t } = useTranslation();
  const fieldName = `obs.${concept.uuid}`;
  const {
    field: { value, onChange, onBlur, ref },
    fieldState: { error, isTouched },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });

  const {
    data: conceptAnswers,
    isLoading: isLoadingConceptAnswers,
    error: answersError,
  } = useConceptAnswers(customConceptAnswers.length ? '' : (answerConceptSetUuid ?? concept.uuid));
  const labelText = label || concept?.display;

  const answers = useMemo(
    () =>
      customConceptAnswers.length
        ? customConceptAnswers
        : // No answers while loading or after a failed request
          (conceptAnswers?.map((answer) => ({ ...answer, label: answer.display })) ?? []),
    [customConceptAnswers, conceptAnswers],
  );
  // Registered only while the select is shown, so the save is never blocked by a field the user cannot see. A saved
  // answer that is not in the answers, for example after `customConceptAnswers` changes, shows "Select an option", so
  // it does not count as a value.
  usePatternRule(
    required && !isLoadingConceptAnswers
      ? {
          path: fieldName,
          message: t('fieldRequired', '{{fieldName}} is required', {
            fieldName: labelText,
            interpolation: { escapeValue: false },
          }),
          isValid: (value) => hasValue(value) && (!!answersError || answers.some((answer) => answer.uuid === value)),
        }
      : null,
  );

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      {!isLoadingConceptAnswers ? (
        <Layer>
          <Select
            id={fieldName}
            labelText={labelText}
            required={required}
            invalid={!!(isTouched && error)}
            invalidText={error?.message}
            name={fieldName}
            value={value as string}
            onChange={onChange}
            onBlur={onBlur}
            ref={ref}>
            <SelectItem
              key={`no-answer-select-item-${fieldName}`}
              value={''}
              text={t('selectAnOption', 'Select an option')}
            />
            {answers.map((answer) => (
              <SelectItem key={answer.uuid} value={answer.uuid} text={answer.label} />
            ))}
          </Select>
        </Layer>
      ) : null}
    </div>
  );
}
