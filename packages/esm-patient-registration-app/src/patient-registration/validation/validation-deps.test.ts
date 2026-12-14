import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloneDeep, set } from 'lodash-es';
import { type RegistrationConfig } from '../../config-schema';
import { type FormValues } from '../patient-registration.types';
import { unidentifiedPatientAttributeTypeUuid } from '../field/name/name-field.component';
import { getLeafPaths } from '../form-values-utils';
import { getValidationSchema } from './patient-registration-validation';
import { validateRegistrationForm } from './validate-registration-form';
import { validationDeps } from './validation-deps';
import { type PatternRule } from './pattern-rules';

const config = {
  freeTextFieldConceptUuid: 'free-text-uuid',
  fieldConfigurations: {
    gender: [
      { label: 'M', value: 'male' },
      { label: 'F', value: 'female' },
    ],
    identifier: { allowPreferredSelection: false },
  },
} as unknown as RegistrationConfig;

const validValues = {
  givenName: 'John',
  middleName: '',
  familyName: 'Doe',
  additionalGivenName: '',
  additionalFamilyName: '',
  addNameInLocalLanguage: false,
  gender: 'male',
  birthdate: new Date('1990-01-01'),
  birthdateEstimated: false,
  yearsEstimated: 0,
  monthsEstimated: '',
  isDead: false,
  deathDate: null,
  attributes: { [unidentifiedPatientAttributeTypeUuid]: 'false' },
  identifiers: {},
};

async function errorPaths(
  values: Record<string, unknown>,
  patternRules: Array<PatternRule> = [],
): Promise<Array<string>> {
  const schema = getValidationSchema(
    config,
    (_key: string, defaultValue: string) => defaultValue,
    () => patternRules,
  );
  return getLeafPaths(await validateRegistrationForm(schema, values as unknown as FormValues));
}

/**
 * Each case makes the writes of one user action, each through a field's own controller. Any other field whose error
 * appears or goes away must be in the deps of a written field, or React Hook Form shows that error late. A written
 * field validates itself.
 */
const requiredIdentifier = {
  identifierTypeUuid: 'openmrs-id-uuid',
  identifierName: 'OpenMRS ID',
  required: true,
  preferred: true,
  autoGeneration: false,
  initialValue: '',
};

const formattedIdentifier = {
  identifierTypeUuid: 'ssn-uuid',
  identifierName: 'SSN',
  required: false,
  preferred: false,
  autoGeneration: false,
  initialValue: '',
};

const ssnFormatRule: PatternRule = {
  path: 'identifiers.ssn.identifierValue',
  pattern: '^[A-Z]-[0-9]{7}$',
  message: 'SSN must look like A-1234567',
  onInvalidPattern: 'pass',
};

const phonePatternRule: PatternRule = {
  path: 'attributes.phone-uuid',
  pattern: '^[0-9]+$',
  message: 'Invalid Input',
  onInvalidPattern: 'throw',
};

const commentPatternRule: PatternRule = {
  path: 'obs.comment-uuid',
  pattern: '^[a-z]+$',
  message: 'Invalid Input',
  onInvalidPattern: 'throw',
};

const cases: Array<{
  name: string;
  start: Record<string, unknown>;
  writes: Record<string, unknown>;
  patternRules?: Array<PatternRule>;
}> = [
  {
    name: 'a birthdate after the death date',
    start: { ...validValues, deathDate: new Date('2000-01-01') },
    writes: { birthdate: new Date('2010-01-01') },
  },
  {
    name: 'a birthdate before the death date again',
    start: { ...validValues, birthdate: new Date('2010-01-01'), deathDate: new Date('2000-01-01') },
    writes: { birthdate: new Date('1990-01-01') },
  },
  {
    // The date of birth toggle writes the four birth fields together.
    name: 'the date of birth toggle to unknown',
    start: { ...validValues, birthdate: null, deathDate: new Date('2000-01-01') },
    writes: { birthdateEstimated: true, birthdate: '', yearsEstimated: 0, monthsEstimated: '' },
  },
  {
    name: 'the date of birth toggle to known',
    start: { ...validValues, birthdateEstimated: true, birthdate: null, yearsEstimated: null },
    writes: { birthdateEstimated: false, birthdate: '', yearsEstimated: 0, monthsEstimated: '' },
  },
  { name: 'an empty given name', start: validValues, writes: { givenName: '' } },
  { name: 'an empty family name', start: validValues, writes: { familyName: '' } },
  { name: 'an empty sex', start: validValues, writes: { gender: '' } },
  {
    name: 'negative estimated years',
    start: { ...validValues, birthdateEstimated: true },
    writes: { yearsEstimated: -1 },
  },
  {
    name: 'negative estimated months',
    start: { ...validValues, birthdateEstimated: true },
    writes: { monthsEstimated: -1 },
  },
  { name: 'marking the patient dead', start: validValues, writes: { isDead: true } },
  {
    name: 'unmarking the patient dead',
    start: { ...validValues, isDead: true, deathCause: 'free-text-uuid' },
    writes: { isDead: false },
  },
  {
    name: 'a death date before the birthdate',
    start: { ...validValues, isDead: true },
    writes: { deathDate: new Date('1980-01-01') },
  },
  {
    name: 'a death time later today',
    start: {
      ...validValues,
      isDead: true,
      deathDate: new Date('2026-06-15'),
      deathTime: '09:00',
      deathTimeFormat: 'AM',
    },
    writes: { deathTime: '11:00' },
  },
  {
    name: 'a death time earlier today again',
    start: {
      ...validValues,
      isDead: true,
      deathDate: new Date('2026-06-15'),
      deathTime: '11:00',
      deathTimeFormat: 'AM',
    },
    writes: { deathTime: '09:00' },
  },
  {
    name: 'a death time format that makes the time later today',
    start: {
      ...validValues,
      isDead: true,
      deathDate: new Date('2026-06-15'),
      deathTime: '09:00',
      deathTimeFormat: 'AM',
    },
    writes: { deathTimeFormat: 'PM' },
  },
  {
    name: 'the free-text cause of death',
    start: { ...validValues, isDead: true, deathCause: 'coded-cause-uuid' },
    writes: { deathCause: 'free-text-uuid' },
  },
  {
    name: 'a coded cause of death after the free-text one',
    start: { ...validValues, isDead: true, deathCause: 'free-text-uuid' },
    writes: { deathCause: 'coded-cause-uuid' },
  },
  {
    name: 'an empty non-coded cause of death',
    start: { ...validValues, isDead: true, deathCause: 'free-text-uuid', nonCodedCauseOfDeath: 'Fall' },
    writes: { nonCodedCauseOfDeath: '' },
  },
  {
    name: 'an empty required identifier value',
    start: { ...validValues, identifiers: { openMrsId: { ...requiredIdentifier, identifierValue: '100GEJ' } } },
    writes: { 'identifiers.openMrsId.identifierValue': '' },
  },
  {
    name: 'a value for an empty required identifier',
    start: { ...validValues, identifiers: { openMrsId: { ...requiredIdentifier, identifierValue: '' } } },
    writes: { 'identifiers.openMrsId.identifierValue': '100GEJ' },
  },
  {
    name: 'an identifier value that does not match its format',
    start: { ...validValues, identifiers: { ssn: { ...formattedIdentifier, identifierValue: 'A-1234567' } } },
    writes: { 'identifiers.ssn.identifierValue': 'B' },
    patternRules: [ssnFormatRule],
  },
  {
    name: 'a text attribute value that does not match its pattern',
    start: { ...validValues, attributes: { ...validValues.attributes, 'phone-uuid': '0712345678' } },
    writes: { 'attributes.phone-uuid': 'abc' },
    patternRules: [phonePatternRule],
  },
  {
    name: 'a text attribute value that matches its pattern again',
    start: { ...validValues, attributes: { ...validValues.attributes, 'phone-uuid': 'abc' } },
    writes: { 'attributes.phone-uuid': '0712345678' },
    patternRules: [phonePatternRule],
  },
  {
    name: 'a text obs value that does not match its pattern',
    start: { ...validValues, obs: { 'comment-uuid': 'fine' } },
    writes: { 'obs.comment-uuid': 'NOT FINE' },
    patternRules: [commentPatternRule],
  },
  { name: 'a date attribute', start: validValues, writes: { 'attributes.birthplace-uuid': '2020-06-15' } },
  { name: 'a cleared date attribute', start: validValues, writes: { 'attributes.birthplace-uuid': '' } },
  { name: 'a numeric obs', start: validValues, writes: { 'obs.weight-uuid': 70 } },
  { name: 'a coded obs answer', start: validValues, writes: { 'obs.alcohol-uuid': 'never-uuid' } },
  { name: 'a coded attribute answer', start: validValues, writes: { 'attributes.civil-status-uuid': 'married-uuid' } },
  {
    name: 'a location attribute',
    start: validValues,
    writes: { 'attributes.health-center-uuid': { uuid: 'clinic-uuid', display: 'Clinic' } },
  },
  { name: 'a cleared location attribute', start: validValues, writes: { 'attributes.health-center-uuid': null } },
  { name: 'an address field', start: { ...validValues, address: {} }, writes: { 'address.cityVillage': 'Nairobi' } },
  {
    name: 'a cleared address field',
    start: { ...validValues, address: { cityVillage: 'Nairobi' } },
    writes: { 'address.cityVillage': '' },
  },
  { name: 'a custom address field', start: validValues, writes: { landmark: 'Next to the market' } },
];

describe('validationDeps', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T10:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(cases)('lists every other field whose error changes with $name', async ({ start, writes, patternRules }) => {
    const written = cloneDeep(start);
    for (const [path, value] of Object.entries(writes)) {
      set(written, path, value);
    }
    const before = await errorPaths(start, patternRules);
    const after = await errorPaths(written, patternRules);
    const writtenFields = Object.keys(writes);
    const changedOtherFields = [
      ...before.filter((path) => !after.includes(path)),
      ...after.filter((path) => !before.includes(path)),
    ].filter((path) => !writtenFields.includes(path));

    const deps = writtenFields.flatMap((field) => validationDeps[field] ?? []);
    expect(deps).toEqual(expect.arrayContaining(changedOtherFields));
  });
});
