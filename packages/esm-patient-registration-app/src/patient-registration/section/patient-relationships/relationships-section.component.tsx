import React, { useCallback, useEffect, useId, useState } from 'react';
import { get } from 'lodash-es';
import { useFieldArray, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { v4 } from 'uuid';
import { ActionableNotification, Button, Layer, Select, SelectItem, SkeletonText } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { Autosuggest } from '../../input/custom-input/autosuggest/autosuggest.component';
import { getMessage, useFormHelpers } from '../../form-adapter';
import { fetchPerson } from '../../patient-registration.resource';
import { useResourcesContext } from '../../../resources-context';
import type { FieldPath } from 'react-hook-form';
import type { FormValues, RelationshipValue } from '../../patient-registration.types';
import sectionStyles from '../section.scss';
import styles from './relationships.scss';

interface RelationshipType {
  display: string;
  uuid: string;
  direction: string;
}

interface RelationshipViewProps {
  relationship: RelationshipValue;
  index: number;
  displayRelationshipTypes: RelationshipType[];
  remove: (index: number) => void;
}

const RelationshipView: React.FC<RelationshipViewProps> = ({
  relationship,
  index,
  displayRelationshipTypes,
  remove,
}) => {
  const { t } = useTranslation();
  const { setFieldValue } = useFormHelpers();
  const [isInvalid, setIsInvalid] = useState(false);
  const newRelationship = !relationship.uuid;
  const selectId = useId();
  const relatedPersonField = `relationships[${index}].relatedPersonUuid`;
  const relationshipTypeField = `relationships[${index}].relationshipType`;
  const { errors, touchedFields } = useFormState<FormValues>({
    name: [relatedPersonField, relationshipTypeField] as Array<FieldPath<FormValues>>,
  });
  const relatedPersonError = get(touchedFields, relatedPersonField) && getMessage(get(errors, relatedPersonField));
  const relationshipTypeError = getMessage(get(errors, relationshipTypeField));

  const handleRelationshipTypeChange = useCallback(
    (event) => {
      const { target } = event;
      const field = target.name;
      const value = target.options[target.selectedIndex].value;
      // The schema does not check the action, so only the type write validates the form.
      if (!relationship?.action) {
        setFieldValue(`relationships[${index}].action`, 'UPDATE', false);
      }
      setFieldValue(field, value);
    },
    [index, relationship?.action, setFieldValue],
  );

  const handleSuggestionSelected = useCallback(
    (field: string, selectedSuggestion: string) => {
      setIsInvalid(!selectedSuggestion);
      setFieldValue(field, selectedSuggestion);
    },
    [setFieldValue],
  );

  const searchPerson = async (query: string) => {
    const abortController = new AbortController();
    return await fetchPerson(query, abortController);
  };

  const deleteRelationship = useCallback(() => {
    if (relationship.action === 'ADD') {
      remove(index);
    } else {
      setFieldValue(`relationships[${index}].action`, 'DELETE');
    }
  }, [relationship, index, remove, setFieldValue]);

  const restoreRelationship = useCallback(() => {
    setFieldValue(`relationships[${index}]`, {
      ...relationship,
      action: undefined,
      relationshipType: relationship.initialrelationshipTypeValue,
    });
  }, [index, setFieldValue, relationship]);

  return relationship.action !== 'DELETE' ? (
    <div className={styles.relationship}>
      <div className={styles.searchBox}>
        <div className={styles.relationshipHeader}>
          <h4 className={styles.productiveHeading}>{t('relationshipPlaceholder', 'Relationship')}</h4>
          <Button
            kind="ghost"
            iconDescription={t('deleteRelationshipTooltipText', 'Delete')}
            hasIconOnly
            onClick={deleteRelationship}>
            <TrashCan size={16} className={styles.trashCan} />
          </Button>
        </div>
        <div>
          {newRelationship ? (
            <Autosuggest
              id={`relationships[${index}].relatedPersonUuid`}
              labelText={t('relativeFullNameLabelText', 'Full name')}
              placeholder={t('relativeNamePlaceholder', 'Firstname Familyname')}
              defaultValue={relationship.relatedPersonName}
              onSuggestionSelected={handleSuggestionSelected}
              invalid={isInvalid || !!relatedPersonError}
              invalidText={
                isInvalid
                  ? t('relationshipPersonMustExist', 'Related person must be an existing person')
                  : relatedPersonError
              }
              getSearchResults={searchPerson}
              getDisplayValue={(item) => item.display}
              getFieldValue={(item) => item.uuid}
            />
          ) : (
            <>
              <span className={styles.labelText}>{t('relativeFullNameLabelText', 'Full name')}</span>
              <p className={styles.bodyShort02}>{relationship.relatedPersonName}</p>
            </>
          )}
        </div>
      </div>
      <div className={styles.selectRelationshipType} style={{ marginBottom: '1rem' }}>
        <Layer>
          <Select
            id={selectId}
            labelText={t('relationship', 'Relationship')}
            onChange={handleRelationshipTypeChange}
            name={relationshipTypeField}
            invalid={!!(get(touchedFields, relationshipTypeField) && relationshipTypeError)}
            invalidText={relationshipTypeError}
            value={relationship.relationshipType || 'placeholder-item'}>
            <SelectItem
              disabled
              hidden
              value="placeholder-item"
              text={t('relationshipToPatient', 'Relationship to patient')}
            />
            {displayRelationshipTypes.map((relationshipType, index) => (
              <SelectItem
                text={relationshipType.display}
                value={`${relationshipType.uuid}/${relationshipType.direction}`}
                key={`relationship-${relationshipType.uuid}-${index}`}
              />
            ))}
          </Select>
        </Layer>
      </div>
    </div>
  ) : (
    <ActionableNotification
      kind="info"
      title={t('relationshipRemovedText', 'Relationship removed')}
      actionButtonLabel={t('restoreRelationshipActionButton', 'Undo')}
      onActionButtonClick={restoreRelationship}
    />
  );
};

export const RelationshipsSection = () => {
  const { relationshipTypes } = useResourcesContext();
  const [displayRelationshipTypes, setDisplayRelationshipTypes] = useState<RelationshipType[]>([]);
  const { t } = useTranslation();
  // The rows come from the form values: the rows change nested values with `setFieldValue`, which `fields` of
  // `useFieldArray` does not follow. `useFieldArray` only adds and removes rows.
  const relationships = useWatch<FormValues, 'relationships'>({ name: 'relationships' });
  const { append, remove } = useFieldArray<FormValues, 'relationships'>({ name: 'relationships' });

  useEffect(() => {
    if (relationshipTypes) {
      const tmp: RelationshipType[] = [];
      relationshipTypes.results.forEach((type) => {
        const aIsToB = {
          display: type.displayAIsToB ? type.displayAIsToB : type.displayBIsToA,
          uuid: type.uuid,
          direction: 'aIsToB',
        };
        const bIsToA = {
          display: type.displayBIsToA ? type.displayBIsToA : type.displayAIsToB,
          uuid: type.uuid,
          direction: 'bIsToA',
        };
        if (aIsToB.display === bIsToA.display) {
          tmp.push(aIsToB);
        } else if (bIsToA.display === 'Patient') {
          tmp.push(aIsToB, { display: `Patient (${aIsToB.display})`, uuid: type.uuid, direction: 'bIsToA' });
        } else {
          tmp.push(aIsToB, bIsToA);
        }
      });
      setDisplayRelationshipTypes(tmp);
    }
  }, [relationshipTypes]);

  if (!relationshipTypes) {
    return (
      <section aria-label={t('loadingRelationshipsSectionLabel', 'Loading relationships section')}>
        <div role="progressbar" aria-label={t('loading', 'Loading')}>
          <SkeletonText />
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t('relationshipsSectionLabel', 'Relationships section')}>
      <div>
        {relationships && relationships.length > 0
          ? relationships.map((relationship: RelationshipValue, index) => {
              return (
                <div key={relationship.uuid ?? relationship.clientId} className={sectionStyles.formSection}>
                  <RelationshipView
                    relationship={relationship}
                    index={index}
                    displayRelationshipTypes={displayRelationshipTypes}
                    remove={remove}
                  />
                </div>
              );
            })
          : null}
        <div className={styles.actions}>
          <Button
            kind="ghost"
            onClick={() =>
              append(
                {
                  clientId: v4(),
                  relatedPersonUuid: '',
                  // An empty value, so a submit touches the select and shows its error
                  relationshipType: '',
                  action: 'ADD',
                } as RelationshipValue,
                { shouldFocus: false },
              )
            }>
            {t('addRelationshipButtonText', 'Add Relationship')}
          </Button>
        </div>
      </div>
    </section>
  );
};
