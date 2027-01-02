import {
  filterOutUndefinedPatientIdentifiers,
  getFormValuesFromFhirPatient,
  getPatientUuidMapFromFhirPatient,
} from './patient-registration-utils';
import { describe, it, expect } from 'vitest';

describe('filterOutUndefinedPatientIdentifiers', () => {
  const getIdentifiers = (autoGeneration = true, manualEntryEnabled = false) => ({
    OpenMRSId: {
      autoGeneration: autoGeneration,
      identifierName: 'OpenMRS ID',
      identifierTypeUuid: '05a29f94-c0ed-11e2-94be-8c13b969e334',
      identifierValue: undefined,
      initialValue: '100GEJ',
      preferred: true,
      required: true,
      selectedSource: {
        uuid: '01af8526-cea4-4175-aa90-340acb411771',
        name: 'Generator for OpenMRS ID',
        autoGenerationOption: {
          manualEntryEnabled: manualEntryEnabled,
          automaticGenerationEnabled: autoGeneration,
        },
      },
    },
  });

  it('should filter out undefined identifiers', () => {
    const filteredIdentifiers = filterOutUndefinedPatientIdentifiers(getIdentifiers());
    expect(filteredIdentifiers.OpenMRSId).not.toBeDefined();
  });

  it('should retain auto-generated identifiers with manual entry', () => {
    const filteredIdentifiers = filterOutUndefinedPatientIdentifiers(getIdentifiers(true, true));
    expect(filteredIdentifiers.OpenMRSId).toBeDefined();
  });
});

describe('FHIR patient identifier mapping', () => {
  const mockPatient = {
    id: 'patient-1',
    name: [{ id: 'name-1', given: ['Jane'], family: 'Doe' }],
    gender: 'female',
    birthDate: '1990-01-01',
    identifier: [
      { id: 'id-1', system: 'OpenMRS ID', value: '100GEJ' },
      { id: 'id-2', type: { text: 'Legacy ID' }, value: 'LEG-1' },
    ],
  } as fhir.Patient;

  it('keys form values by identifier name rather than numeric index', () => {
    const formValues = getFormValuesFromFhirPatient(mockPatient);
    expect(formValues['openmrsId']).toBe('100GEJ');
    expect(formValues['legacyId']).toBe('LEG-1');
    expect(formValues['0']).toBeUndefined();
    expect(formValues['1']).toBeUndefined();
  });

  it('keys patient uuid map by identifier name rather than numeric index', () => {
    const uuidMap = getPatientUuidMapFromFhirPatient(mockPatient);
    expect(uuidMap['openmrsId']).toEqual({ uuid: 'id-1', value: '100GEJ' });
    expect(uuidMap['legacyId']).toEqual({ uuid: 'id-2', value: 'LEG-1' });
    expect(uuidMap['0']).toBeUndefined();
    expect(uuidMap['1']).toBeUndefined();
  });
});
