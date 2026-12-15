import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Layer, Select, SelectItem } from '@carbon/react';
import { reportError } from '@openmrs/esm-framework';
import { useConceptAnswers } from '../field.resource';
import { useRequiredRule } from '../../validation/pattern-rules';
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
}

export function CodedPersonAttributeField({
  id,
  personAttributeType,
  answerConceptSetUuid,
  label,
  customConceptAnswers,
  required,
}: CodedPersonAttributeFieldProps) {
  const { data: conceptAnswers, isLoading: isLoadingConceptAnswers } = useConceptAnswers(
    customConceptAnswers.length ? '' : answerConceptSetUuid,
  );

  const { t } = useTranslation();
  const fieldName = `attributes.${personAttributeType.uuid}`;
  const {
    field: { value, onChange, onBlur, ref },
    fieldState: { error: fieldError, isTouched },
  } = useController<FormValues>({ name: fieldName as FieldPath<FormValues> });
  const [error, setError] = useState(false);
  // Not for a field without answers, which renders nothing and must not block the save. While the answers load the
  // rule holds the save, since the select is not there yet to hold it natively.
  useRequiredRule(
    required && !error
      ? {
          path: fieldName,
          required: true,
          label: label ?? personAttributeType?.display,
          message: t('fieldRequired', 'Required'),
        }
      : null,
  );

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
          <Select
            id={id}
            labelText={label ?? personAttributeType?.display}
            required={required}
            name={fieldName}
            value={value as string}
            invalid={!!(isTouched && fieldError)}
            invalidText={fieldError?.message}
            onChange={onChange}
            onBlur={onBlur}
            ref={ref}>
            <SelectItem value={''} text={t('selectAnOption', 'Select an option')} />
            {answers.map((answer) => (
              <SelectItem key={answer.uuid} value={answer.uuid} text={answer.label} />
            ))}
          </Select>
        </Layer>
      ) : null}
    </div>
  );
}
