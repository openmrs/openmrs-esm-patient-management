import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button, Layer, RadioButton, RadioButtonGroup, Select, SelectItem } from '@carbon/react';
import { reportError } from '@openmrs/esm-framework';
import { useConceptAnswers } from '../field.resource';
import { usePatternRule } from '../../validation/pattern-rules';
import type { FieldPath } from 'react-hook-form';
import type { FormValues, PersonAttributeTypeResponse } from '../../patient-registration.types';
import styles from './../field.scss';

export interface CodedPersonAttributeFieldProps {
  id: string;
  personAttributeType: PersonAttributeTypeResponse;
  answerConceptSetUuid: string;
  label?: string;
  customConceptAnswers: Array<{ uuid: string; label?: string }>;
  required: boolean;
  displayStyle?: 'dropdown' | 'radio';
}

export function CodedPersonAttributeField({
  id,
  personAttributeType,
  answerConceptSetUuid,
  label,
  customConceptAnswers,
  required,
  displayStyle,
}: CodedPersonAttributeFieldProps) {
  const { data: conceptAnswers, isLoading: isLoadingConceptAnswers } = useConceptAnswers(
    customConceptAnswers.length ? '' : answerConceptSetUuid,
  );

  const { t } = useTranslation();
  const fieldName = `attributes.${personAttributeType.uuid}`;
  const {
    field: { value, onChange, onBlur, ref },
    fieldState: { error: fieldError },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });
  usePatternRule(
    required
      ? { path: fieldName, required: true, message: t('attributeFieldRequired', 'This field is required') }
      : null,
  );
  const errorMessage = fieldError?.message;
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!answerConceptSetUuid && !customConceptAnswers.length) {
      reportError(
        t(
          'codedPersonAttributeNoAnswerSet',
          `The person attribute field '{{codedPersonAttributeFieldId}}' is of type 'coded' but has been defined without an answer concept set UUID. The 'answerConceptSetUuid' key is required.`,
          { codedPersonAttributeFieldId: id },
        ),
      );
      setError(true);
    }
  }, [answerConceptSetUuid, customConceptAnswers, id, t]);

  useEffect(() => {
    if (!isLoadingConceptAnswers && !customConceptAnswers.length) {
      if (!conceptAnswers) {
        reportError(
          t(
            'codedPersonAttributeAnswerSetInvalid',
            `The coded person attribute field '{{codedPersonAttributeFieldId}}' has been defined with an invalid answer concept set UUID '{{answerConceptSetUuid}}'.`,
            { codedPersonAttributeFieldId: id, answerConceptSetUuid },
          ),
        );
        setError(true);
      }
      if (conceptAnswers?.length === 0) {
        reportError(
          t(
            'codedPersonAttributeAnswerSetEmpty',
            `The coded person attribute field '{{codedPersonAttributeFieldId}}' has been defined with an answer concept set UUID '{{answerConceptSetUuid}}' that does not have any concept answers.`,
            {
              codedPersonAttributeFieldId: id,
              answerConceptSetUuid,
            },
          ),
        );
        setError(true);
      }
    }
  }, [isLoadingConceptAnswers, conceptAnswers, customConceptAnswers, t, id, answerConceptSetUuid]);

  const answers = useMemo(() => {
    if (customConceptAnswers.length) {
      return customConceptAnswers;
    }
    return isLoadingConceptAnswers || !conceptAnswers
      ? []
      : conceptAnswers
          .map((answer) => ({ ...answer, label: answer.display }))
          .sort((a, b) => a.label.localeCompare(b.label));
  }, [customConceptAnswers, conceptAnswers, isLoadingConceptAnswers]);

  if (error) {
    return null;
  }

  return (
    <div className={classNames(styles.customField, styles.halfWidthInDesktopView)}>
      {!isLoadingConceptAnswers ? (
        <Layer>
          {displayStyle === 'radio' ? (
            <>
              <RadioButtonGroup
                name={fieldName}
                legendText={label ?? personAttributeType?.display}
                orientation="horizontal"
                invalid={Boolean(errorMessage)}
                invalidText={errorMessage}
                required={required}
                valueSelected={(value as string) ?? ''}
                onChange={(selected) => {
                  onChange(selected);
                  onBlur();
                }}>
                {answers.map((answer) => (
                  <RadioButton
                    key={answer.uuid}
                    id={`${id}-${answer.uuid}`}
                    labelText={answer.label}
                    value={answer.uuid}
                  />
                ))}
              </RadioButtonGroup>
              {!required && value ? (
                <Button
                  kind="ghost"
                  size="sm"
                  onClick={() => {
                    onChange('');
                    onBlur();
                  }}>
                  {t('clearSelection', 'Clear selection')}
                </Button>
              ) : null}
            </>
          ) : (
            <Select
              id={id}
              labelText={label ?? personAttributeType?.display}
              invalid={Boolean(errorMessage)}
              invalidText={errorMessage}
              required={required}
              name={fieldName}
              value={value as string}
              onChange={onChange}
              onBlur={onBlur}
              ref={ref}>
              <SelectItem value={''} text={t('selectAnOption', 'Select an option')} />
              {answers.map((answer) => (
                <SelectItem key={answer.uuid} value={answer.uuid} text={answer.label} />
              ))}
            </Select>
          )}
        </Layer>
      ) : null}
    </div>
  );
}
