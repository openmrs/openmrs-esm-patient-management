import { FormManager, SavePatientTransactionManager } from './form-manager';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { type FetchResponse, getConfig, openmrsFetch, type Session } from '@openmrs/esm-framework';
import { type RegistrationConfig } from '../config-schema';
import { type FormValues, type PatientUuidMapType } from './patient-registration.types';
import { mutate } from 'swr';
import { getRegistrationEncountersKey } from './patient-registration-utils';
import {
  addPatientIdentifier,
  deletePatientIdentifier,
  deletePersonName,
  generateIdentifier,
  saveEncounter,
  savePatient,
  updateEncounterObs,
} from './patient-registration.resource';

vi.mock('swr', async () => ({
  ...((await vi.importActual('swr')) as object),
  mutate: vi.fn(),
}));

vi.mock('./patient-registration.resource', async () => ({
  ...((await vi.importActual('./patient-registration.resource')) as object),
  addPatientIdentifier: vi.fn(),
  deletePatientIdentifier: vi.fn(),
  deletePersonName: vi.fn(),
  generateIdentifier: vi.fn(),
  saveEncounter: vi.fn(),
  savePatient: vi.fn(),
  updateEncounterObs: vi.fn(),
}));

const mockAddPatientIdentifier = vi.mocked(addPatientIdentifier);
const mockDeletePatientIdentifier = vi.mocked(deletePatientIdentifier);
const mockDeletePersonName = vi.mocked(deletePersonName);
const mockGenerateIdentifier = vi.mocked(generateIdentifier);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockSavePatient = vi.mocked(savePatient);
const mockSaveEncounter = vi.mocked(saveEncounter);
const mockUpdateEncounterObs = vi.mocked(updateEncounterObs);

function createDeferred<T>() {
  let resolve: (value: T) => void;
  let reject: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve: resolve!, reject: reject! };
}

const formValues: FormValues = {
  patientUuid: '',
  givenName: '',
  middleName: '',
  familyName: '',
  additionalGivenName: '',
  additionalMiddleName: '',
  additionalFamilyName: '',
  addNameInLocalLanguage: false,
  gender: '',
  birthdate: '',
  yearsEstimated: 1000,
  monthsEstimated: 11,
  birthdateEstimated: false,
  telephoneNumber: '',
  isDead: false,
  deathDate: 'string',
  deathTime: '',
  deathTimeFormat: 'AM',
  deathCause: 'string',
  nonCodedCauseOfDeath: '',
  relationships: [],
  address: {
    address1: '',
    address2: '',
    cityVillage: '',
    stateProvince: 'New York',
    country: 'string',
    postalCode: 'string',
  },
  identifiers: {
    foo: {
      identifierUuid: 'aUuid',
      identifierName: 'Foo',
      required: false,
      initialValue: 'foo',
      identifierValue: 'foo',
      identifierTypeUuid: 'identifierType',
      preferred: true,
      autoGeneration: false,
      selectedSource: {
        uuid: 'some-uuid',
        name: 'unique',
        autoGenerationOption: { manualEntryEnabled: true, automaticGenerationEnabled: false },
      },
    },
  },
};

describe('FormManager', () => {
  const successfulResponse = { data: {}, ok: true } as FetchResponse;
  const savedPatientResponse = { data: { uuid: 'patient-uuid' }, ok: true } as FetchResponse;

  beforeEach(() => {
    mockAddPatientIdentifier.mockReset().mockResolvedValue(successfulResponse);
    mockDeletePatientIdentifier.mockReset().mockResolvedValue(successfulResponse);
    mockDeletePersonName.mockReset().mockResolvedValue(successfulResponse);
    mockOpenmrsFetch.mockReset().mockResolvedValue(successfulResponse);
    mockSavePatient.mockReset().mockResolvedValue(savedPatientResponse);
  });

  describe('createIdentifiers', () => {
    it('uses the uuid of a field name if it exists', async () => {
      const result = await FormManager.savePatientIdentifiers(
        true,
        undefined,
        formValues.identifiers,
        {},
        'Nyc',
        new SavePatientTransactionManager(),
      );
      expect(result).toEqual([
        {
          uuid: 'aUuid',
          identifier: 'foo',
          identifierType: 'identifierType',
          location: 'Nyc',
          preferred: true,
        },
      ]);
    });

    it('should generate identifier if it has autoGeneration and manual entry disabled', async () => {
      formValues.identifiers.foo.autoGeneration = true;
      formValues.identifiers.foo.selectedSource.autoGenerationOption.manualEntryEnabled = false;
      mockGenerateIdentifier.mockResolvedValue({ data: { identifier: '10001V' } } as any);
      await FormManager.savePatientIdentifiers(
        true,
        undefined,
        formValues.identifiers,
        {},
        'Nyc',
        new SavePatientTransactionManager(),
      );
      expect(mockGenerateIdentifier.mock.calls).toHaveLength(1);
    });

    it('should not generate identifiers if manual entry enabled and identifier value given', async () => {
      formValues.identifiers.foo.autoGeneration = true;
      formValues.identifiers.foo.selectedSource.autoGenerationOption.manualEntryEnabled = true;
      await FormManager.savePatientIdentifiers(
        true,
        undefined,
        formValues.identifiers,
        {},
        'Nyc',
        new SavePatientTransactionManager(),
      );
      expect(mockGenerateIdentifier.mock.calls).toHaveLength(0);
    });

    it('should generate identifier if manual entry enabled and the value is left empty', async () => {
      formValues.identifiers.foo.autoGeneration = true;
      formValues.identifiers.foo.selectedSource.autoGenerationOption.manualEntryEnabled = true;
      formValues.identifiers.foo.identifierValue = '';
      mockGenerateIdentifier.mockResolvedValue({ data: { identifier: '10001V' } } as any);
      const identifiers = await FormManager.savePatientIdentifiers(
        true,
        undefined,
        formValues.identifiers,
        {},
        'Nyc',
        new SavePatientTransactionManager(),
      );
      expect(mockGenerateIdentifier.mock.calls).toHaveLength(1);
      expect(identifiers).toEqual([expect.objectContaining({ identifier: '10001V' })]);
    });
  });

  describe('changing the preferred identifier of an existing patient', () => {
    const existingIdentifier = (uuid: string, value: string, preferred: boolean) => ({
      identifierUuid: uuid,
      identifierName: value,
      required: false,
      initialValue: value,
      identifierValue: value,
      identifierTypeUuid: `${value}-type`,
      preferred,
      autoGeneration: false,
      selectedSource: null,
    });

    const updateRequests = () =>
      mockOpenmrsFetch.mock.calls.filter(([url]) => url.includes('/patient/patient-uuid/identifier/'));

    it('marks only the newly preferred identifier as preferred', async () => {
      const initialIdentifiers = {
        arv: existingIdentifier('arv-uuid', 'arv', true),
        pdc: existingIdentifier('pdc-uuid', 'pdc', false),
      };

      await FormManager.savePatientIdentifiers(
        false,
        'patient-uuid',
        {
          arv: { ...initialIdentifiers.arv, preferred: false },
          pdc: { ...initialIdentifiers.pdc, preferred: true },
        },
        initialIdentifiers,
        'Nyc',
        new SavePatientTransactionManager(),
      );

      expect(updateRequests()).toEqual([
        [
          expect.stringContaining('/identifier/pdc-uuid'),
          expect.objectContaining({ body: { identifier: 'pdc', preferred: true } }),
        ],
      ]);
    });

    it('waits for each identifier write before sending the next one', async () => {
      const initialIdentifiers = {
        arv: existingIdentifier('arv-uuid', 'arv', true),
        pdc: existingIdentifier('pdc-uuid', 'pdc', false),
      };
      const firstUpdate = createDeferred<FetchResponse>();
      mockOpenmrsFetch.mockReturnValueOnce(firstUpdate.promise);

      const savePromise = FormManager.savePatientIdentifiers(
        false,
        'patient-uuid',
        {
          arv: { ...initialIdentifiers.arv, identifierValue: 'arv-2', preferred: false },
          pdc: { ...initialIdentifiers.pdc, preferred: true },
        },
        initialIdentifiers,
        'Nyc',
        new SavePatientTransactionManager(),
      );

      await vi.waitFor(() => expect(updateRequests()).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(updateRequests()).toHaveLength(1);

      firstUpdate.resolve(successfulResponse);
      await savePromise;
      expect(updateRequests()).toHaveLength(2);
    });

    it('does not update identifiers whose value and preferred flag are unchanged', async () => {
      const initialIdentifiers = {
        arv: existingIdentifier('arv-uuid', 'arv', true),
        pdc: existingIdentifier('pdc-uuid', 'pdc', false),
      };

      await FormManager.savePatientIdentifiers(
        false,
        'patient-uuid',
        { ...initialIdentifiers },
        initialIdentifiers,
        'Nyc',
        new SavePatientTransactionManager(),
      );

      expect(updateRequests()).toEqual([]);
    });

    it('sends only the identifier value when just the value changed', async () => {
      const initialIdentifiers = { arv: existingIdentifier('arv-uuid', 'arv', true) };

      await FormManager.savePatientIdentifiers(
        false,
        'patient-uuid',
        { arv: { ...initialIdentifiers.arv, identifierValue: 'arv-2' } },
        initialIdentifiers,
        'Nyc',
        new SavePatientTransactionManager(),
      );

      expect(updateRequests()).toEqual([
        [expect.stringContaining('/identifier/arv-uuid'), expect.objectContaining({ body: { identifier: 'arv-2' } })],
      ]);
    });
  });

  describe('getPatientDeathInfo', () => {
    const config = { freeTextFieldConceptUuid: 'free-text-uuid' } as RegistrationConfig;

    it('explicitly clears the death metadata when the patient is marked as alive', () => {
      const values: FormValues = {
        ...formValues,
        isDead: false,
        deathDate: '2024-01-01',
        deathCause: 'cause-uuid',
        nonCodedCauseOfDeath: 'Hit by a bus',
      };

      expect(FormManager.getPatientDeathInfo(values, config)).toEqual({
        dead: false,
        deathDate: null,
        causeOfDeath: null,
        causeOfDeathNonCoded: null,
      });
    });

    it('sends a coded cause of death and clears the non-coded one', () => {
      const values: FormValues = {
        ...formValues,
        isDead: true,
        deathDate: '2024-01-01',
        deathTime: '10:30',
        deathTimeFormat: 'AM',
        deathCause: 'cause-uuid',
        nonCodedCauseOfDeath: '',
      };

      const deathInfo = FormManager.getPatientDeathInfo(values, config);

      expect(deathInfo.dead).toBe(true);
      expect(deathInfo.causeOfDeath).toBe('cause-uuid');
      expect(deathInfo.causeOfDeathNonCoded).toBeNull();
      expect(deathInfo.deathDate).toBeTruthy();
    });

    it('sends a non-coded cause of death and clears the coded one', () => {
      const values: FormValues = {
        ...formValues,
        isDead: true,
        deathDate: '2024-01-01',
        deathTime: '10:30',
        deathTimeFormat: 'AM',
        deathCause: 'free-text-uuid',
        nonCodedCauseOfDeath: 'Hit by a bus',
      };

      const deathInfo = FormManager.getPatientDeathInfo(values, config);

      expect(deathInfo.dead).toBe(true);
      expect(deathInfo.causeOfDeathNonCoded).toBe('Hit by a bus');
      expect(deathInfo.causeOfDeath).toBeNull();
    });
  });

  describe('savePatientFormOnline death metadata payload', () => {
    const config = { freeTextFieldConceptUuid: 'free-text-uuid' } as RegistrationConfig;

    it('sends explicit nulls so the REST API clears the stored death metadata', async () => {
      mockSavePatient.mockResolvedValue({ ok: false, data: { uuid: 'patient-uuid' } } as never);

      const values: FormValues = {
        ...formValues,
        patientUuid: 'patient-uuid',
        identifiers: {},
        isDead: false,
        deathDate: '2024-01-01',
        deathCause: 'cause-uuid',
        nonCodedCauseOfDeath: 'Hit by a bus',
      };

      await FormManager.savePatientFormOnline(
        false,
        values,
        {},
        undefined,
        'Nyc',
        {},
        undefined,
        config,
        new SavePatientTransactionManager(),
      );

      expect(mockSavePatient).toHaveBeenCalledTimes(1);
      const [payload] = mockSavePatient.mock.calls[0];

      expect(payload.person).toMatchObject({
        dead: false,
        deathDate: null,
        causeOfDeath: null,
        causeOfDeathNonCoded: null,
      });
    });
  });

  describe('getPatientAttributes', () => {
    it('sends the uuid of a saved location attribute rather than its REST reference', () => {
      const values: FormValues = {
        ...formValues,
        attributes: {
          'health-center-uuid': { uuid: 'site-23-uuid', display: 'Site 23' } as unknown as string,
          'referred-by-uuid': 'Kisumu Clinic',
          // Boolean and number attributes load from the REST API as JSON booleans and numbers
          'test-patient-uuid': true as unknown as string,
          'household-size-uuid': 5 as unknown as string,
          'cleared-attribute-uuid': null,
        },
      };

      expect(FormManager.getPatientAttributes(values)).toEqual([
        { attributeType: 'health-center-uuid', value: 'site-23-uuid' },
        { attributeType: 'referred-by-uuid', value: 'Kisumu Clinic' },
        { attributeType: 'test-patient-uuid', value: true },
        { attributeType: 'household-size-uuid', value: 5 },
      ]);
    });
  });

  describe('getDeletedNames', () => {
    const patientUuid = 'patient-uuid';
    const patientUuidMap = { additionalNameUuid: 'additional-name-uuid' };

    it('does not delete the local-language name when the option is still enabled', () => {
      const values: FormValues = { ...formValues, patientUuid, addNameInLocalLanguage: true };

      expect(FormManager.getDeletedNames(values, patientUuidMap)).toEqual([]);
    });

    it('deletes the local-language name when the option has been disabled', () => {
      const values: FormValues = { ...formValues, patientUuid, addNameInLocalLanguage: false };

      expect(FormManager.getDeletedNames(values, patientUuidMap)).toEqual([
        { nameUuid: 'additional-name-uuid', personUuid: patientUuid },
      ]);
    });

    it('updates the local-language name rather than deleting it when it is edited', () => {
      const values: FormValues = {
        ...formValues,
        patientUuid,
        addNameInLocalLanguage: true,
        additionalGivenName: 'Wanjiru',
        additionalMiddleName: '',
        additionalFamilyName: 'Kamau',
      };

      expect(FormManager.getDeletedNames(values, patientUuidMap)).toEqual([]);
      expect(FormManager.getNames(values, patientUuidMap)).toContainEqual({
        uuid: 'additional-name-uuid',
        preferred: false,
        givenName: 'Wanjiru',
        middleName: '',
        familyName: 'Kamau',
      });
    });

    it('returns no deletions when the patient has no local-language name', () => {
      const values: FormValues = { ...formValues, patientUuid, addNameInLocalLanguage: false };

      expect(FormManager.getDeletedNames(values, {})).toEqual([]);
    });
  });

  describe('awaiting patient data deletions', () => {
    const config = {
      registrationObs: {
        encounterTypeUuid: null,
        encounterProviderRoleUuid: '',
        registrationFormUuid: null,
      },
      freeTextFieldConceptUuid: '',
    } as RegistrationConfig;
    const currentUser = {} as Session;

    const saveExistingPatient = (
      values: Partial<FormValues>,
      patientUuidMap: PatientUuidMapType,
      initialIdentifierValues: FormValues['identifiers'] = {},
    ) =>
      FormManager.savePatientFormOnline(
        false,
        {
          ...formValues,
          patientUuid: 'patient-uuid',
          identifiers: {},
          relationships: [],
          ...values,
        },
        patientUuidMap,
        { imageData: '', dateTime: '' },
        'location-uuid',
        initialIdentifierValues,
        currentUser,
        config,
        new SavePatientTransactionManager(),
      );

    it('waits for name deletion before saving the patient', async () => {
      const deletion = createDeferred<FetchResponse>();
      mockDeletePersonName.mockReturnValue(deletion.promise);

      const savePromise = saveExistingPatient({}, { additionalNameUuid: 'additional-name-uuid' });

      await vi.waitFor(() => expect(mockDeletePersonName).toHaveBeenCalled());
      expect(mockSavePatient).not.toHaveBeenCalled();

      deletion.resolve(successfulResponse);
      await savePromise;

      expect(mockSavePatient).toHaveBeenCalledOnce();
    });

    it('waits for identifier deletion before saving the patient', async () => {
      const deletion = createDeferred<FetchResponse>();
      mockDeletePatientIdentifier.mockReturnValue(deletion.promise);

      const savePromise = saveExistingPatient({}, {}, { foo: formValues.identifiers.foo });

      await vi.waitFor(() => expect(mockDeletePatientIdentifier).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockSavePatient).not.toHaveBeenCalled();

      deletion.resolve(successfulResponse);
      await savePromise;

      expect(mockSavePatient).toHaveBeenCalledOnce();
    });

    it('waits for attribute deletion before saving the patient', async () => {
      const deletion = createDeferred<FetchResponse>();
      mockOpenmrsFetch.mockReturnValue(deletion.promise);
      const patientUuidMap = {
        preferredNameUuid: 'preferred-name-uuid',
        'attribute.attribute-type-uuid': 'attribute-uuid',
      } as PatientUuidMapType;

      const savePromise = saveExistingPatient({ attributes: { 'attribute-type-uuid': '' } }, patientUuidMap);

      await vi.waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalled());
      expect(mockSavePatient).not.toHaveBeenCalled();

      deletion.resolve(successfulResponse);
      await savePromise;

      expect(mockSavePatient).toHaveBeenCalledOnce();
    });

    it('rejects the save when name deletion fails', async () => {
      const error = new Error('Name deletion failed');
      mockDeletePersonName.mockRejectedValue(error);

      await expect(saveExistingPatient({}, { additionalNameUuid: 'additional-name-uuid' })).rejects.toBe(error);
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('rejects the save when identifier deletion fails', async () => {
      const error = new Error('Identifier deletion failed');
      mockDeletePatientIdentifier.mockRejectedValue(error);

      await expect(saveExistingPatient({}, {}, { foo: formValues.identifiers.foo })).rejects.toBe(error);
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('rejects the save when attribute deletion fails', async () => {
      const error = new Error('Attribute deletion failed');
      mockOpenmrsFetch.mockRejectedValue(error);
      const patientUuidMap = {
        preferredNameUuid: 'preferred-name-uuid',
        'attribute.attribute-type-uuid': 'attribute-uuid',
      } as PatientUuidMapType;

      await expect(saveExistingPatient({ attributes: { 'attribute-type-uuid': '' } }, patientUuidMap)).rejects.toBe(
        error,
      );
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('waits for attribute deletion to settle before rejecting a name deletion failure', async () => {
      const error = new Error('Name deletion failed');
      const attributeDeletion = createDeferred<FetchResponse>();
      mockDeletePersonName.mockRejectedValue(error);
      mockOpenmrsFetch.mockReturnValue(attributeDeletion.promise);
      const patientUuidMap = {
        additionalNameUuid: 'additional-name-uuid',
        'attribute.attribute-type-uuid': 'attribute-uuid',
      } as PatientUuidMapType;

      const savePromise = saveExistingPatient({ attributes: { 'attribute-type-uuid': '' } }, patientUuidMap);
      let saveSettled = false;
      void savePromise.then(
        () => {
          saveSettled = true;
        },
        () => {
          saveSettled = true;
        },
      );

      await vi.waitFor(() => {
        expect(mockDeletePersonName).toHaveBeenCalled();
        expect(mockOpenmrsFetch).toHaveBeenCalled();
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saveSettled).toBe(false);
      expect(mockSavePatient).not.toHaveBeenCalled();

      attributeDeletion.resolve(successfulResponse);
      await expect(savePromise).rejects.toBe(error);
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('waits for every attribute deletion to settle before rejecting', async () => {
      const error = new Error('Attribute deletion failed');
      const pendingDeletion = createDeferred<FetchResponse>();
      mockOpenmrsFetch.mockRejectedValueOnce(error).mockReturnValueOnce(pendingDeletion.promise);
      const patientUuidMap = {
        'attribute.first-attribute-type-uuid': 'first-attribute-uuid',
        'attribute.second-attribute-type-uuid': 'second-attribute-uuid',
      } as PatientUuidMapType;

      const savePromise = saveExistingPatient(
        { attributes: { 'first-attribute-type-uuid': '', 'second-attribute-type-uuid': '' } },
        patientUuidMap,
      );
      let saveSettled = false;
      void savePromise.then(
        () => {
          saveSettled = true;
        },
        () => {
          saveSettled = true;
        },
      );

      await vi.waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saveSettled).toBe(false);
      expect(mockSavePatient).not.toHaveBeenCalled();

      pendingDeletion.resolve(successfulResponse);
      await expect(savePromise).rejects.toBe(error);
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('waits for identifier writes to settle before rejecting a deletion failure', async () => {
      const error = new Error('Identifier deletion failed');
      const identifierCreation = createDeferred<FetchResponse>();
      mockAddPatientIdentifier.mockReturnValue(identifierCreation.promise);
      mockDeletePatientIdentifier.mockRejectedValue(error);
      const newIdentifier = {
        ...formValues.identifiers.foo,
        identifierUuid: '',
        initialValue: '',
        identifierValue: 'new-identifier',
        autoGeneration: false,
      };
      const removedIdentifier = {
        ...formValues.identifiers.foo,
        identifierUuid: 'removed-identifier-uuid',
        initialValue: 'removed-identifier',
        identifierValue: 'removed-identifier',
      };

      const savePromise = saveExistingPatient({ identifiers: { newIdentifier } }, {}, { removedIdentifier });
      let saveSettled = false;
      void savePromise.then(
        () => {
          saveSettled = true;
        },
        () => {
          saveSettled = true;
        },
      );

      await vi.waitFor(() => expect(mockAddPatientIdentifier).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockDeletePatientIdentifier).not.toHaveBeenCalled();
      expect(saveSettled).toBe(false);
      expect(mockSavePatient).not.toHaveBeenCalled();

      identifierCreation.resolve(successfulResponse);
      await expect(savePromise).rejects.toBe(error);
      expect(mockDeletePatientIdentifier).toHaveBeenCalled();
      expect(mockSavePatient).not.toHaveBeenCalled();
    });

    it('does not delete identifiers when an identifier write fails', async () => {
      const error = new Error('Identifier creation failed');
      mockAddPatientIdentifier.mockRejectedValue(error);
      const newIdentifier = {
        ...formValues.identifiers.foo,
        identifierUuid: '',
        initialValue: '',
        identifierValue: 'new-identifier',
        autoGeneration: false,
      };
      const removedIdentifier = {
        ...formValues.identifiers.foo,
        identifierUuid: 'removed-identifier-uuid',
        initialValue: 'removed-identifier',
        identifierValue: 'removed-identifier',
      };

      await expect(saveExistingPatient({ identifiers: { newIdentifier } }, {}, { removedIdentifier })).rejects.toBe(
        error,
      );
      expect(mockDeletePatientIdentifier).not.toHaveBeenCalled();
      expect(mockSavePatient).not.toHaveBeenCalled();
    });
  });

  describe('retrying a partially completed save', () => {
    const config = {
      registrationObs: {
        encounterTypeUuid: null,
        encounterProviderRoleUuid: '',
        registrationFormUuid: null,
      },
      freeTextFieldConceptUuid: '',
    } as RegistrationConfig;
    const currentUser = {} as Session;
    const autoGeneratedIdentifier: FormValues['identifiers'] = {
      openMrsId: {
        identifierName: 'OpenMRS ID',
        identifierTypeUuid: 'openmrs-id-type-uuid',
        initialValue: '',
        identifierValue: 'auto-generated',
        preferred: true,
        required: true,
        autoGeneration: true,
        selectedSource: {
          uuid: 'source-uuid',
          name: 'Generator',
          autoGenerationOption: { manualEntryEnabled: false, automaticGenerationEnabled: true },
        },
      },
    };

    const save = (
      isNewPatient: boolean,
      savePatientTransactionManager: SavePatientTransactionManager,
      identifiers: FormValues['identifiers'] = autoGeneratedIdentifier,
    ) =>
      FormManager.savePatientFormOnline(
        isNewPatient,
        { ...formValues, patientUuid: 'patient-uuid', identifiers, relationships: [] },
        {},
        { imageData: '', dateTime: '' },
        'location-uuid',
        {},
        currentUser,
        config,
        savePatientTransactionManager,
      );

    beforeEach(() => {
      mockGenerateIdentifier
        .mockReset()
        .mockResolvedValueOnce({ data: { identifier: '10001V' } } as never)
        .mockResolvedValueOnce({ data: { identifier: '10002X' } } as never);
    });

    it('reuses the generated identifier when a new patient save is retried', async () => {
      const error = new Error('Patient save failed');
      const savePatientTransactionManager = new SavePatientTransactionManager();
      mockSavePatient.mockRejectedValueOnce(error);

      await expect(save(true, savePatientTransactionManager)).rejects.toBe(error);
      await save(true, savePatientTransactionManager);

      expect(mockGenerateIdentifier).toHaveBeenCalledOnce();
      expect(mockSavePatient).toHaveBeenCalledTimes(2);
      expect(mockSavePatient.mock.calls[0][0].identifiers).toEqual([expect.objectContaining({ identifier: '10001V' })]);
      expect(mockSavePatient.mock.calls[1][0].identifiers).toEqual([expect.objectContaining({ identifier: '10001V' })]);
    });

    it('does not repeat an identifier addition that already succeeded for an existing patient', async () => {
      const error = new Error('Patient save failed');
      const savePatientTransactionManager = new SavePatientTransactionManager();
      mockSavePatient.mockRejectedValueOnce(error);

      await expect(save(false, savePatientTransactionManager)).rejects.toBe(error);
      await save(false, savePatientTransactionManager);

      expect(mockGenerateIdentifier).toHaveBeenCalledOnce();
      expect(mockAddPatientIdentifier).toHaveBeenCalledOnce();
      expect(mockAddPatientIdentifier).toHaveBeenCalledWith(
        'patient-uuid',
        expect.objectContaining({ identifier: '10001V' }),
      );
      expect(mockSavePatient).toHaveBeenCalledTimes(2);
    });

    it('retries a failed identifier addition with the same generated value', async () => {
      const error = new Error('Identifier addition failed');
      const savePatientTransactionManager = new SavePatientTransactionManager();
      mockAddPatientIdentifier.mockRejectedValueOnce(error);

      await expect(save(false, savePatientTransactionManager)).rejects.toBe(error);
      expect(mockSavePatient).not.toHaveBeenCalled();

      await save(false, savePatientTransactionManager);

      expect(mockGenerateIdentifier).toHaveBeenCalledOnce();
      expect(mockAddPatientIdentifier).toHaveBeenCalledTimes(2);
      expect(mockAddPatientIdentifier.mock.calls[1][1]).toEqual(expect.objectContaining({ identifier: '10001V' }));
      expect(mockSavePatient).toHaveBeenCalledOnce();
    });

    it('generates a new identifier when the source changed between attempts', async () => {
      const error = new Error('Patient save failed');
      const savePatientTransactionManager = new SavePatientTransactionManager();
      mockSavePatient.mockRejectedValueOnce(error);

      await expect(save(true, savePatientTransactionManager)).rejects.toBe(error);
      await save(true, savePatientTransactionManager, {
        openMrsId: {
          ...autoGeneratedIdentifier.openMrsId,
          selectedSource: { ...autoGeneratedIdentifier.openMrsId.selectedSource, uuid: 'other-source-uuid' },
        },
      });

      expect(mockGenerateIdentifier).toHaveBeenCalledTimes(2);
      expect(mockGenerateIdentifier).toHaveBeenLastCalledWith('other-source-uuid');
      expect(mockSavePatient.mock.calls[1][0].identifiers).toEqual([expect.objectContaining({ identifier: '10002X' })]);
    });
  });

  describe('getPatientToCreate addresses', () => {
    it('includes preferredAddressUuid on the address when editing an existing patient', () => {
      const patient = FormManager.getPatientToCreate(
        { ...formValues, address: { cityVillage: 'Kisumu' } },
        { preferredNameUuid: 'name-uuid', preferredAddressUuid: 'address-uuid' },
        [],
      );

      expect(patient.person.addresses).toEqual([{ uuid: 'address-uuid', cityVillage: 'Kisumu' }]);
    });

    it('omits uuid from the address when there is no existing address uuid', () => {
      const patient = FormManager.getPatientToCreate({ ...formValues, address: { cityVillage: 'Kisumu' } }, {}, []);

      expect(patient.person.addresses).toEqual([{ cityVillage: 'Kisumu' }]);
      expect('uuid' in patient.person.addresses[0]).toBe(false);
    });
  });

  describe('saveObservations', () => {
    const savePatientResponse = { data: { uuid: 'patient-uuid' } } as FetchResponse;
    const currentUser = { currentProvider: { uuid: 'provider-uuid' } } as Session;
    const config = {
      registrationObs: {
        encounterTypeUuid: 'registration-encounter-type-uuid',
        encounterProviderRoleUuid: 'encounter-role-uuid',
        registrationFormUuid: null,
      },
    } as RegistrationConfig;
    const registrationEncounter = {
      uuid: 'registration-encounter-uuid',
      obs: {
        'chief-complaint-uuid': { uuid: 'chief-complaint-obs-uuid', value: 'Headache' },
        'weight-uuid': { uuid: 'weight-obs-uuid', value: '70' },
        'nationality-uuid': { uuid: 'nationality-obs-uuid', value: 'usa' },
      },
    };

    // The REST API answers with the encounter as saved; changed obs get new uuids, voided obs are left out
    let savedEncounterObs: Record<string, { uuid: string; value: string }>;
    const encounterResponse = (uuid: string) =>
      ({
        data: {
          uuid,
          encounterDatetime: '2026-11-13T10:00:00.000+0000',
          obs: Object.entries(savedEncounterObs).map(([concept, obs]) => ({
            uuid: obs.uuid,
            concept: { uuid: concept },
            value: obs.value,
          })),
        },
      }) as never;

    beforeEach(() => {
      savedEncounterObs = { ...registrationEncounter.obs };
      mockSaveEncounter.mockReset().mockImplementation(async (encounter) => {
        savedEncounterObs = Object.fromEntries(
          encounter.obs.map(({ concept, value }) => [concept, { uuid: `new-${concept}`, value: String(value) }]),
        );
        return encounterResponse('new-encounter-uuid');
      });
      mockUpdateEncounterObs.mockReset().mockImplementation(async (encounterUuid, updates) => {
        updates.forEach((update) => {
          const concept =
            'concept' in update
              ? update.concept
              : Object.keys(savedEncounterObs).find((key) => savedEncounterObs[key].uuid === update.uuid);
          if ('voided' in update) {
            delete savedEncounterObs[concept];
          } else {
            savedEncounterObs[concept] = { uuid: `new-${concept}`, value: update.value };
          }
        });
        return encounterResponse(encounterUuid);
      });
    });

    it('creates a registration encounter with only the obs that have values', async () => {
      await FormManager.saveObservations(
        { 'chief-complaint-uuid': 'Headache', 'weight-uuid': '' },
        savePatientResponse,
        'location-uuid',
        currentUser,
        config,
      );

      expect(mockSaveEncounter).toHaveBeenCalledOnce();
      expect(mockSaveEncounter.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          patient: 'patient-uuid',
          encounterType: 'registration-encounter-type-uuid',
          obs: [{ concept: 'chief-complaint-uuid', value: 'Headache' }],
        }),
      );
    });

    it('does not create an encounter when every obs is empty', async () => {
      await FormManager.saveObservations(
        { 'chief-complaint-uuid': '', 'weight-uuid': '' },
        savePatientResponse,
        'location-uuid',
        currentUser,
        config,
      );

      expect(mockSaveEncounter).not.toHaveBeenCalled();
    });

    it('updates the existing registration encounter when editing a patient', async () => {
      await FormManager.saveObservations(
        { 'chief-complaint-uuid': '', 'weight-uuid': '72', 'nationality-uuid': 'usa', 'height-uuid': '180' },
        savePatientResponse,
        'location-uuid',
        currentUser,
        config,
        registrationEncounter,
      );

      expect(mockSaveEncounter).not.toHaveBeenCalled();
      expect(mockUpdateEncounterObs).toHaveBeenCalledOnce();
      expect(mockUpdateEncounterObs).toHaveBeenCalledWith('registration-encounter-uuid', [
        // A cleared value voids its obs
        { uuid: 'chief-complaint-obs-uuid', voided: true },
        // A changed value updates its obs
        { uuid: 'weight-obs-uuid', value: '72' },
        // A new value is added to the encounter; the unchanged nationality is not sent
        { concept: 'height-uuid', value: '180' },
      ]);
    });

    it('returns the encounter as saved, with the new obs uuids', async () => {
      const savedEncounter = await FormManager.saveObservations(
        { 'chief-complaint-uuid': '', 'weight-uuid': '72', 'nationality-uuid': 'usa' },
        savePatientResponse,
        'location-uuid',
        currentUser,
        config,
        registrationEncounter,
      );

      expect(savedEncounter).toEqual({
        uuid: 'registration-encounter-uuid',
        obs: {
          'weight-uuid': { uuid: 'new-weight-uuid', value: '72' },
          'nationality-uuid': { uuid: 'nationality-obs-uuid', value: 'usa' },
        },
      });
    });

    describe('when the save is retried after the obs were saved', () => {
      const patientValues = (obs: FormValues['obs']) => ({
        ...formValues,
        patientUuid: 'patient-uuid',
        identifiers: {},
        relationships: [],
        obs,
      });
      const save = (isNewPatient: boolean, obs: FormValues['obs'], manager: SavePatientTransactionManager) =>
        FormManager.savePatientFormOnline(
          isNewPatient,
          patientValues(obs),
          isNewPatient ? {} : { registrationEncounter },
          { imageData: '', dateTime: '' },
          'location-uuid',
          {},
          currentUser,
          config,
          manager,
        );

      beforeEach(() => {
        mockSavePatient.mockResolvedValue({ ok: true, data: { uuid: 'patient-uuid' } } as never);
      });

      it('saves a value restored after it was cleared and voided', async () => {
        const manager = new SavePatientTransactionManager();
        // The obs are saved, then a later step fails
        vi.mocked(getConfig).mockRejectedValueOnce(new Error('Photo upload failed'));
        await expect(save(false, { 'chief-complaint-uuid': '' }, manager)).rejects.toThrow('Photo upload failed');

        await save(false, { 'chief-complaint-uuid': 'Headache' }, manager);

        expect(mockUpdateEncounterObs).toHaveBeenCalledTimes(2);
        expect(mockUpdateEncounterObs.mock.calls[1][1]).toEqual([
          { concept: 'chief-complaint-uuid', value: 'Headache' },
        ]);
      });

      it('does not send a changed value again', async () => {
        const manager = new SavePatientTransactionManager();
        vi.mocked(getConfig).mockRejectedValueOnce(new Error('Photo upload failed'));
        await expect(save(false, { 'weight-uuid': '72' }, manager)).rejects.toThrow('Photo upload failed');

        await save(false, { 'weight-uuid': '72' }, manager);

        expect(mockUpdateEncounterObs).toHaveBeenCalledOnce();
      });

      it('does not create a second encounter for a new patient', async () => {
        const manager = new SavePatientTransactionManager();
        vi.mocked(getConfig).mockRejectedValueOnce(new Error('Photo upload failed'));
        await expect(save(true, { 'weight-uuid': '70' }, manager)).rejects.toThrow('Photo upload failed');

        await save(true, { 'weight-uuid': '70' }, manager);

        expect(mockSaveEncounter).toHaveBeenCalledOnce();
        expect(mockUpdateEncounterObs).not.toHaveBeenCalled();
      });
    });

    describe('a date obs', () => {
      const savedDate = new Date(2026, 0, 15, 0, 0).toISOString();
      const encounterWithDate = {
        uuid: 'registration-encounter-uuid',
        obs: { 'visit-date-uuid': { uuid: 'visit-date-obs-uuid', value: savedDate } },
      };
      const saveDate = (value: Date | string) =>
        FormManager.saveObservations(
          { 'visit-date-uuid': value as string },
          savePatientResponse,
          'location-uuid',
          currentUser,
          config,
          encounterWithDate,
        );

      it('is not sent when it was left as loaded', async () => {
        await saveDate(savedDate);

        expect(mockUpdateEncounterObs).not.toHaveBeenCalled();
      });

      it('is not sent when the same day is picked again', async () => {
        await saveDate(new Date(2026, 0, 15));

        expect(mockUpdateEncounterObs).not.toHaveBeenCalled();
      });

      it('is sent when another day is picked', async () => {
        const newDate = new Date(2026, 0, 16);
        await saveDate(newDate);

        expect(mockUpdateEncounterObs).toHaveBeenCalledWith('registration-encounter-uuid', [
          { uuid: 'visit-date-obs-uuid', value: newDate },
        ]);
      });
    });

    describe('the cached registration encounters', () => {
      const encountersKey = getRegistrationEncountersKey('patient-uuid', 'registration-encounter-type-uuid');

      beforeEach(() => {
        vi.mocked(mutate).mockClear();
      });

      it('are reloaded after the encounter is updated', async () => {
        await FormManager.saveObservations(
          { 'weight-uuid': '72' },
          savePatientResponse,
          'location-uuid',
          currentUser,
          config,
          registrationEncounter,
        );

        expect(mutate).toHaveBeenCalledWith(encountersKey);
      });

      it('are reloaded after an encounter is created', async () => {
        await FormManager.saveObservations(
          { 'weight-uuid': '72' },
          savePatientResponse,
          'location-uuid',
          currentUser,
          config,
        );

        expect(mutate).toHaveBeenCalledWith(encountersKey);
      });

      it('are not reloaded when nothing was saved', async () => {
        await FormManager.saveObservations(
          { 'weight-uuid': '70' },
          savePatientResponse,
          'location-uuid',
          currentUser,
          config,
          registrationEncounter,
        );

        expect(mutate).not.toHaveBeenCalled();
      });
    });

    it('does not send anything when no obs changed while editing a patient', async () => {
      await FormManager.saveObservations(
        { 'chief-complaint-uuid': 'Headache', 'weight-uuid': '70', 'nationality-uuid': 'usa' },
        savePatientResponse,
        'location-uuid',
        currentUser,
        config,
        registrationEncounter,
      );

      expect(mockSaveEncounter).not.toHaveBeenCalled();
      expect(mockUpdateEncounterObs).not.toHaveBeenCalled();
    });
  });
});
