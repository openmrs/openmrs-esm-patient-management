import { type OpenmrsResource } from '@openmrs/esm-framework';

interface NameValue {
  uuid: string;
  preferred: boolean;
  givenName: string;
  middleName: string;
  familyName: string;
}

export interface AttributeValue {
  attributeType: string;
  value: string;
}

/**
 * Patient Identifier data as it is fetched and composed from the APIs.
 */
export interface FetchedPatientIdentifierType {
  name: string;
  required: boolean;
  uuid: string;
  fieldName: string;
  format: string;
  formatDescription?: string;
  isPrimary: boolean;
  /** See: https://github.com/openmrs/openmrs-core/blob/e3fb1ac0a052aeff0f957a150731757dd319693b/api/src/main/java/org/openmrs/PatientIdentifierType.java#L41 */
  uniquenessBehavior: undefined | null | 'UNIQUE' | 'NON_UNIQUE' | 'LOCATION';
}

export interface PatientIdentifierValue {
  identifierUuid?: string;
  identifierTypeUuid: string;
  initialValue: string;
  identifierValue: string;
  identifierName: string;
  selectedSource: IdentifierSource;
  autoGeneration?: boolean;
  preferred: boolean;
  required: boolean;
}

/**
 * Extends the `FetchedPatientIdentifierType` with aggregated data.
 */
export interface PatientIdentifierType extends FetchedPatientIdentifierType {
  identifierSources: Array<IdentifierSource>;
  autoGenerationSource?: IdentifierSource;
  checked?: boolean;
  source?: IdentifierSource;
}

export interface IdentifierSource {
  uuid: string;
  name: string;
  autoGenerationOption?: IdentifierSourceAutoGenerationOption;
}

export interface IdentifierSourceAutoGenerationOption {
  manualEntryEnabled: boolean;
  automaticGenerationEnabled: boolean;
}

export interface PatientIdentifier {
  uuid?: string;
  identifier: string;
  identifierType?: string;
  location?: string;
  preferred?: boolean;
}

export type Relationship = {
  relationshipType: string;
  personA: string;
  personB: string;
};

export type Patient = {
  uuid: string;
  identifiers: Array<PatientIdentifier>;
  person: {
    uuid: string;
    names: Array<NameValue>;
    gender: string;
    birthdate: string;
    birthdateEstimated: boolean;
    attributes: Array<AttributeValue>;
    addresses: Array<Record<string, string>>;
    dead: boolean;
    deathDate?: string | null;
    causeOfDeath?: string | null;
    causeOfDeathNonCoded?: string | null;
  };
};

export interface Encounter {
  encounterDatetime: Date;
  patient: string;
  encounterType: string;
  location: string;
  encounterProviders: Array<{
    provider: string;
    encounterRole: string;
  }>;
  form: string;
  obs: Array<{
    concept: string | OpenmrsResource;
    value: string | number | OpenmrsResource;
  }>;
}

export interface RelationshipValue {
  relatedPersonName?: string;
  relatedPersonUuid: string;
  relation?: string;
  relationshipType: string;
  /**
   * Defines the action to be taken on the existing relationship
   * @kind ADD -> adds a new relationship
   * @kind UPDATE -> updates an existing relationship
   * @kind DELETE -> deletes an existing relationship
   * @kind undefined -> no operation on the existing relationship
   */
  action?: 'ADD' | 'UPDATE' | 'DELETE';
  /**
   * Value kept for restoring initial relationshipType value
   */
  initialrelationshipTypeValue?: string;
  uuid?: string;
  /**
   * Client-side identifier for a relationship that has not been saved yet.
   * Used as a stable React key until the server assigns a uuid. Never sent to the server.
   */
  clientId?: string;
}

export interface FormValues {
  additionalFamilyName: string;
  additionalGivenName: string;
  additionalMiddleName: string;
  addNameInLocalLanguage: boolean;
  address: {
    [addressField: string]: string;
  };
  attributes?: {
    [attributeTypeUuid: string]: string;
  };
  birthdate: Date | string;
  birthdateEstimated: boolean;
  deathCause: string;
  deathDate: string | Date;
  deathTime: string;
  deathTimeFormat: 'AM' | 'PM';
  familyName: string;
  gender: string;
  givenName: string;
  identifiers: {
    [identifierFieldName: string]: PatientIdentifierValue;
  };
  isDead: boolean;
  middleName: string;
  monthsEstimated: number;
  nonCodedCauseOfDeath: string;
  obs?: {
    [conceptUuid: string]: string;
  };
  patientUuid: string;
  relationships: Array<RelationshipValue>;
  telephoneNumber: string;
  yearsEstimated: number;
}

export interface PatientUuidMapType {
  additionalNameUuid?: string;
  preferredNameUuid?: string;
  preferredAddressUuid?: string;
  registrationEncounter?: RegistrationEncounter;
}

/** The latest registration encounter of a patient being edited, so its obs can be updated rather than duplicated. */
export interface RegistrationEncounter {
  uuid: string;
  /** Each obs of the encounter, keyed by its concept uuid */
  obs: Record<string, { uuid: string; value: string }>;
}

/** A registration encounter as loaded with `REGISTRATION_ENCOUNTER_REPRESENTATION`. */
export interface RegistrationEncounterResponse {
  uuid: string;
  encounterDatetime: string;
  obs: Array<{ uuid: string; concept: OpenmrsResource; value: string | number | OpenmrsResource }>;
}

/** An obs change sent when updating an encounter: a new obs, a changed value, or a voided obs. */
export type EncounterObsUpdate =
  { concept: string; value: string } | { uuid: string; value: string } | { uuid: string; voided: true };

export interface CapturePhotoProps {
  imageData: string;
  dateTime: string;
}

export interface PatientIdentifierResponse {
  uuid: string;
  identifier: string;
  preferred: boolean;
  identifierType: {
    uuid: string;
    required: boolean;
    name: string;
  };
}
export interface PersonAttributeTypeResponse {
  uuid: string;
  display: string;
  name: string;
  description: string;
  format: string;
}

export interface PersonAttributeResponse {
  display: string;
  uuid: string;
  value:
    | string
    | {
        uuid: string;
        display: string;
      };
  attributeType: {
    display: string;
    uuid: string;
    format: 'org.openmrs.Concept' | string;
  };
}

export interface ConceptAnswers {
  display: string;
  uuid: string;
}

export interface ConceptResponse {
  uuid: string;
  display: string;
  datatype: {
    uuid: string;
    display: string;
  };
  /** Set for numeric concepts only. `false` means the value must be a whole number. */
  allowDecimal?: boolean | null;
  answers: Array<ConceptAnswers>;
  setMembers: Array<ConceptAnswers>;
}

export interface RelationshipType {
  uuid: string;
  display: string;
  aIsToB: string;
  bIsToA: string;
  displayAIsToB?: string;
  displayBIsToA?: string;
  description?: string;
}

export interface RelationshipTypesResponse {
  results: Array<RelationshipType>;
}

export type AddressProperties =
  | 'cityVillage'
  | 'stateProvince'
  | 'countyDistrict'
  | 'postalCode'
  | 'country'
  | 'address1'
  | 'address2'
  | 'address3'
  | 'address4'
  | 'address5'
  | 'address6'
  | 'address7'
  | 'address8'
  | 'address9'
  | 'address10'
  | 'address11'
  | 'address12'
  | 'address13'
  | 'address14'
  | 'address15';

export type ExtensibleAddressProperties = { [p in AddressProperties]?: string } | null;

export interface AddressTemplate {
  displayName: string | null;
  codeName: string | null;
  country: string | null;
  lines: Array<
    Array<{
      isToken: 'IS_NOT_ADDR_TOKEN' | 'IS_ADDR_TOKEN';
      displayText: string;
      codeName?: AddressProperties;
      displaySize?: string;
    }>
  > | null;
  lineByLineFormat: Array<string> | null;
  nameMappings: ExtensibleAddressProperties;
  sizeMappings: ExtensibleAddressProperties;
  elementDefaults: ExtensibleAddressProperties;
  elementRegex: ExtensibleAddressProperties;
  elementRegexFormats: ExtensibleAddressProperties;
  requiredElements: Array<AddressProperties> | null;
}
