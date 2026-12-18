import { describe, expect, it } from 'vitest';
import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import {
  defaultDuplicatePatientCheckConfig,
  esmPatientRegistrationSchema,
  normalizeDuplicatePatientCheckConfig,
  type FieldDefinition,
  type RegistrationConfig,
} from './config-schema';

const obsFieldDefinition: FieldDefinition = {
  id: 'chief-complaint',
  type: 'obs',
  label: 'Chief complaint',
  placeholder: '',
  showHeading: false,
  uuid: 'chief-complaint-uuid',
  validation: {
    required: false,
    matches: null,
  },
  answerConceptSetUuid: null,
  customConceptAnswers: [],
};

const personAttributeFieldDefinition: FieldDefinition = {
  ...obsFieldDefinition,
  id: 'referred-by',
  type: 'person attribute',
  label: 'Referred by',
  uuid: 'referred-by-uuid',
};

function buildConfig(overrides: Partial<RegistrationConfig> = {}): RegistrationConfig {
  return {
    ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
    ...overrides,
  } as RegistrationConfig;
}

/**
 * Runs every top-level schema validator and returns the messages that failed.
 * Indexing into `_validators` directly would break if validators are reordered.
 */
function validationErrors(config: RegistrationConfig): Array<string> {
  return esmPatientRegistrationSchema._validators
    .map((validate) => validate(config))
    .filter((message): message is string => typeof message === 'string');
}

function encounterTypeErrors(config: RegistrationConfig): Array<string> {
  return validationErrors(config).filter((message) => message.includes('registrationObs.encounterTypeUuid'));
}

describe('esmPatientRegistrationSchema registrationObs.encounterTypeUuid validator', () => {
  describe('when obs fields are configured', () => {
    it.each([
      ['an empty string', ''],
      ['a whitespace-only string', '   '],
      ['null', null],
      ['undefined', undefined],
    ])('reports an error when the encounter type is %s', (_label, encounterTypeUuid) => {
      const config = buildConfig({
        fieldDefinitions: [obsFieldDefinition],
        registrationObs: {
          encounterTypeUuid,
          encounterProviderRoleUuid: 'provider-role-uuid',
          registrationFormUuid: null,
        },
      } as Partial<RegistrationConfig>);

      expect(encounterTypeErrors(config)).toHaveLength(1);
      expect(encounterTypeErrors(config)[0]).toMatch(/non-empty/i);
    });

    it('accepts a valid encounter type', () => {
      const config = buildConfig({
        fieldDefinitions: [obsFieldDefinition],
        registrationObs: {
          encounterTypeUuid: 'registration-encounter-type-uuid',
          encounterProviderRoleUuid: 'provider-role-uuid',
          registrationFormUuid: null,
        },
      });

      expect(encounterTypeErrors(config)).toEqual([]);
    });
  });

  describe('when no obs fields are configured', () => {
    it.each([
      ['an empty string', ''],
      ['null', null],
    ])('allows the encounter type to be %s', (_label, encounterTypeUuid) => {
      const config = buildConfig({
        fieldDefinitions: [personAttributeFieldDefinition],
        registrationObs: {
          encounterTypeUuid,
          encounterProviderRoleUuid: 'provider-role-uuid',
          registrationFormUuid: null,
        },
      } as Partial<RegistrationConfig>);

      expect(encounterTypeErrors(config)).toEqual([]);
    });

    it('allows the encounter type to be omitted when there are no field definitions at all', () => {
      const config = buildConfig({ fieldDefinitions: [] });

      expect(encounterTypeErrors(config)).toEqual([]);
    });
  });
});

describe('esmPatientRegistrationSchema fieldDefinitions type validator', () => {
  const [validateType] = esmPatientRegistrationSchema.fieldDefinitions._elements.type._validators;

  it.each(['person attribute', 'obs', 'text'])('accepts %s', (type) => {
    expect(validateType(type)).toBeUndefined();
  });

  it('rejects an unknown type', () => {
    expect(validateType('textarea')).toMatch(/one of/i);
  });
});

describe('duplicate patient check configuration', () => {
  const [validateMaxSuggestions] = esmPatientRegistrationSchema.duplicatePatientCheck.maxSuggestions._validators;
  const [validateDebounceDelay] = esmPatientRegistrationSchema.duplicatePatientCheck.debounceDelay._validators;

  it('defaults to disabled, five suggestions, and a 300 ms debounce', () => {
    const config = buildConfig();

    expect(config.duplicatePatientCheck).toEqual(defaultDuplicatePatientCheckConfig);
  });

  it.each([1, 5, 20])('accepts %i as a maximum suggestion count', (value) => {
    expect(validateMaxSuggestions(value)).toBeUndefined();
  });

  it.each([0, -1, 1.5])('rejects %s as a maximum suggestion count', (value) => {
    expect(validateMaxSuggestions(value)).toMatch(/positive integer/i);
  });

  it.each([0, 300, 1500])('accepts %i as a debounce delay', (value) => {
    expect(validateDebounceDelay(value)).toBeUndefined();
  });

  it.each([-1, 1.5])('rejects %s as a debounce delay', (value) => {
    expect(validateDebounceDelay(value)).toMatch(/non-negative integer/i);
  });

  it('accepts valid configured values', () => {
    expect(normalizeDuplicatePatientCheckConfig({ enabled: true, maxSuggestions: 8, debounceDelay: 500 })).toEqual({
      enabled: true,
      maxSuggestions: 8,
      debounceDelay: 500,
    });
  });

  it('falls back to defaults for invalid values and preserves valid values', () => {
    expect(
      normalizeDuplicatePatientCheckConfig({
        enabled: 'yes' as unknown as boolean,
        maxSuggestions: 0,
        debounceDelay: -1,
      }),
    ).toEqual(defaultDuplicatePatientCheckConfig);
    expect(normalizeDuplicatePatientCheckConfig({ enabled: true, maxSuggestions: 3 })).toEqual({
      enabled: true,
      maxSuggestions: 3,
      debounceDelay: defaultDuplicatePatientCheckConfig.debounceDelay,
    });
  });
});
