import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultsFromConfigSchema, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { esmPatientRegistrationSchema, type RegistrationConfig } from '../config-schema';
import { unidentifiedPatientAttributeTypeUuid } from '../constants';
import { type FormValues, type SimilarPatient } from './patient-registration.types';
import {
  getSimilarPatientLookupParams,
  SIMILAR_PATIENTS_DEBOUNCE_MS,
  useSimilarPatients,
} from './use-similar-patients';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);

function makeSimilarPatient(uuid: string, givenName = 'Jane', familyName = 'Doe'): SimilarPatient {
  return {
    uuid,
    display: `10001V - ${givenName} ${familyName}`,
    voided: false,
    identifiers: [{ uuid: `id-${uuid}`, identifier: '10001V', preferred: true }],
    person: {
      gender: 'F',
      age: 30,
      birthdate: '1996-05-10T00:00:00.000+0000',
      birthdateEstimated: false,
      personName: {
        display: `${givenName} ${familyName}`,
        givenName,
        familyName,
      },
    },
  };
}

function createInitialFormValues(overrides: Partial<FormValues> = {}): FormValues {
  return {
    additionalFamilyName: '',
    additionalGivenName: '',
    additionalMiddleName: '',
    addNameInLocalLanguage: false,
    address: {},
    birthdate: null,
    birthdateEstimated: false,
    deathCause: '',
    deathDate: undefined,
    deathTime: undefined,
    deathTimeFormat: 'AM',
    familyName: '',
    gender: '',
    givenName: '',
    identifiers: {},
    isDead: false,
    middleName: '',
    monthsEstimated: 0,
    nonCodedCauseOfDeath: '',
    patientUuid: 'new-patient-uuid',
    relationships: [],
    telephoneNumber: '',
    yearsEstimated: 0,
    ...overrides,
  };
}

function setupHook(initialValues: Partial<FormValues> = {}, enabled = true) {
  let formMethods!: UseFormReturn<FormValues>;

  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const methods = useForm<FormValues>({
      defaultValues: createInitialFormValues(initialValues),
    });
    formMethods = methods;
    return <FormProvider {...methods}>{children}</FormProvider>;
  };

  const utils = renderHook(
    ({ isEnabled }: { isEnabled: boolean }) => useSimilarPatients({ control: formMethods.control, enabled: isEnabled }),
    {
      wrapper: Wrapper,
      initialProps: { isEnabled: enabled },
    },
  );

  return {
    ...utils,
    setValue: <K extends keyof FormValues>(name: K, value: FormValues[K]) => {
      act(() => {
        formMethods.setValue(name, value as never);
      });
    },
    setAttribute: (uuid: string, value: string) => {
      act(() => {
        formMethods.setValue(`attributes.${uuid}` as never, value as never);
      });
    },
  };
}

describe('getSimilarPatientLookupParams', () => {
  const defaultDobConfig =
    getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema).fieldConfigurations.dateOfBirth;

  it('returns null when any required demographic field is missing', () => {
    const complete = {
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1995, 4, 10),
      birthdateEstimated: false,
    };

    expect(getSimilarPatientLookupParams({ ...complete, givenName: '' }, defaultDobConfig)).toBeNull();
    expect(getSimilarPatientLookupParams({ ...complete, familyName: '   ' }, defaultDobConfig)).toBeNull();
    expect(getSimilarPatientLookupParams({ ...complete, gender: '' }, defaultDobConfig)).toBeNull();
    expect(getSimilarPatientLookupParams({ ...complete, birthdate: null }, defaultDobConfig)).toBeNull();
    expect(getSimilarPatientLookupParams({ ...complete, birthdate: new Date('invalid') }, defaultDobConfig)).toBeNull();
  });

  it('returns null when birthdateEstimated is true and no estimated age has been entered', () => {
    expect(
      getSimilarPatientLookupParams(
        {
          givenName: 'Jane',
          familyName: 'Doe',
          gender: 'female',
          birthdate: '',
          birthdateEstimated: true,
          yearsEstimated: 0,
          monthsEstimated: '',
        },
        defaultDobConfig,
      ),
    ).toBeNull();
  });

  it('computes lookup params from estimated years and months', () => {
    const params = getSimilarPatientLookupParams(
      {
        givenName: 'Jane',
        familyName: 'Doe',
        gender: 'other',
        birthdate: '',
        birthdateEstimated: true,
        yearsEstimated: 25,
        monthsEstimated: 0,
      },
      defaultDobConfig,
    );

    expect(params).not.toBeNull();
    expect(params?.gender).toBe('O');
    expect(params?.birthdate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns null for negative or >140 estimated years', () => {
    expect(
      getSimilarPatientLookupParams(
        {
          givenName: 'Jane',
          familyName: 'Doe',
          gender: 'female',
          birthdateEstimated: true,
          yearsEstimated: -1,
          monthsEstimated: 0,
        },
        defaultDobConfig,
      ),
    ).toBeNull();

    expect(
      getSimilarPatientLookupParams(
        {
          givenName: 'Jane',
          familyName: 'Doe',
          gender: 'female',
          birthdateEstimated: true,
          yearsEstimated: 141,
          monthsEstimated: 0,
        },
        defaultDobConfig,
      ),
    ).toBeNull();
  });
});

describe('useSimilarPatients', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema));
    mockOpenmrsFetch.mockReset();
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [] } } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires only once given name, family name, sex, and DOB are present', async () => {
    const match = makeSimilarPatient('patient-1');
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [match] } } as never);

    const { result, setValue } = setupHook();

    setValue('givenName', 'Jane');
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    setValue('familyName', 'Doe');
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    setValue('gender', 'female');
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    setValue('birthdate', new Date(1996, 4, 10));
    // Should not fire before debounce completes
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, fetchInit] = mockOpenmrsFetch.mock.calls[0];
    const parsedUrl = new URL(calledUrl, 'http://localhost');
    expect(parsedUrl.pathname).toBe(`${restBaseUrl}/patient`);
    expect(parsedUrl.searchParams.get('matchSimilar')).toBe('true');
    expect(parsedUrl.searchParams.get('givenname')).toBe('Jane');
    expect(parsedUrl.searchParams.get('familyname')).toBe('Doe');
    expect(parsedUrl.searchParams.get('gender')).toBe('F');
    expect(parsedUrl.searchParams.get('birthdate')).toBe('1996-05-10');
    expect(fetchInit?.signal).toBeInstanceOf(AbortSignal);
    expect(result.current.similarPatients).toEqual([match]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);
  });

  it('fires with estimated age (years or months) without requiring a DOB date picker value', async () => {
    const match = makeSimilarPatient('patient-est');
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [match] } } as never);

    const { result, setValue } = setupHook({
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdateEstimated: true,
      yearsEstimated: 0,
      monthsEstimated: '',
      birthdate: '',
    });

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    setValue('monthsEstimated', 6);
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    expect(result.current.similarPatients).toEqual([match]);

    // Blurring DobField updates `birthdate` to the same computed date; should NOT trigger a duplicate request
    const urlCalled = new URL(mockOpenmrsFetch.mock.calls[0][0], 'http://localhost');
    const expectedBirthdate = urlCalled.searchParams.get('birthdate')!;
    setValue('birthdate', new Date(`${expectedBirthdate}T00:00:00`));
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });

  it('debounces rapid demographic edits and does not re-fire on unrelated fields or trailing whitespace', async () => {
    const { setValue } = setupHook({
      givenName: 'J',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1996, 4, 10),
    });

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    setValue('givenName', 'Ja');
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    setValue('givenName', 'Jane');
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('givenname=Jane');

    // Trailing whitespace produces the same normalized query
    setValue('givenName', 'Jane   ');
    // Unrelated fields should not trigger a lookup
    setValue('telephoneNumber', '555-0199');
    setValue('address', { cityVillage: 'Eldoret' });
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });

    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });

  it('aborts in-flight requests when inputs change and ignores stale responses', async () => {
    let resolveFirst!: (val: unknown) => void;
    let resolveSecond!: (val: unknown) => void;
    const signals: Array<AbortSignal> = [];

    mockOpenmrsFetch
      .mockImplementationOnce((_url, init) => {
        signals.push(init?.signal as AbortSignal);
        return new Promise((resolve) => {
          resolveFirst = resolve;
        }) as never;
      })
      .mockImplementationOnce((_url, init) => {
        signals.push(init?.signal as AbortSignal);
        return new Promise((resolve) => {
          resolveSecond = resolve;
        }) as never;
      });

    const staleMatch = makeSimilarPatient('stale-uuid', 'Jane', 'Doe');
    const newerMatch = makeSimilarPatient('newer-uuid', 'Janet', 'Doe');

    const { result, setValue } = setupHook({
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1996, 4, 10),
    });

    // Fire first request
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    expect(result.current.isSearchingSimilarPatients).toBe(true);
    expect(signals[0].aborted).toBe(false);

    // Change givenName while first request is still in flight
    setValue('givenName', 'Janet');
    expect(signals[0].aborted).toBe(true);

    // Fire second request
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(signals[1].aborted).toBe(false);

    // Second request resolves first with newer results
    await act(async () => {
      resolveSecond({ data: { results: [newerMatch] } });
      await Promise.resolve();
    });
    expect(result.current.similarPatients).toEqual([newerMatch]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);

    // First (stale) request resolves afterward; must NOT overwrite newer results
    await act(async () => {
      resolveFirst({ data: { results: [staleMatch] } });
      await Promise.resolve();
    });
    expect(result.current.similarPatients).toEqual([newerMatch]);
  });

  it('aborts in-flight request and clears results immediately when a required field is cleared', async () => {
    const signals: Array<AbortSignal> = [];
    mockOpenmrsFetch.mockImplementation((_url, init) => {
      signals.push(init?.signal as AbortSignal);
      return Promise.resolve({ data: { results: [makeSimilarPatient('p-1')] } }) as never;
    });

    const { result, setValue } = setupHook({
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1996, 4, 10),
    });

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });
    expect(result.current.similarPatients).toHaveLength(1);

    setValue('familyName', '');
    expect(result.current.similarPatients).toEqual([]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);
  });

  it('filters out voided or malformed patients and ignores AbortError', async () => {
    const valid = makeSimilarPatient('valid-1');
    const voided = { ...makeSimilarPatient('voided-1'), voided: true };
    const missingPerson = { uuid: 'broken-1', voided: false } as unknown as SimilarPatient;

    mockOpenmrsFetch.mockResolvedValueOnce({
      data: { results: [null, voided, missingPerson, valid] },
    } as never);

    const { result, setValue } = setupHook({
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1996, 4, 10),
    });

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(result.current.similarPatients).toEqual([valid]);

    const abortError = new DOMException('Aborted', 'AbortError');
    mockOpenmrsFetch.mockRejectedValueOnce(abortError);
    setValue('givenName', 'Janet');

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(result.current.similarPatientsError).toBeNull();
  });

  it('skips lookup for unidentified patients', async () => {
    const { setAttribute } = setupHook({
      givenName: 'UNKNOWN',
      familyName: 'UNKNOWN',
      gender: 'male',
      birthdate: new Date(1996, 4, 10),
    });

    setAttribute(unidentifiedPatientAttributeTypeUuid, 'true');

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });

  it('never runs any lookup when disabled (edit-patient mode)', async () => {
    const { result, setValue } = setupHook(
      {
        givenName: 'Jane',
        familyName: 'Doe',
        gender: 'female',
        birthdate: new Date(1996, 4, 10),
      },
      false,
    );

    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });

    setValue('givenName', 'Updated');
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
    expect(result.current.similarPatients).toEqual([]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);
  });

  it('clears previous matches immediately when demographics change to another valid query', async () => {
    const firstMatch = makeSimilarPatient('first-uuid', 'Jane', 'Doe');
    const secondMatch = makeSimilarPatient('second-uuid', 'John', 'Doe');

    let resolveSecond!: (val: unknown) => void;

    mockOpenmrsFetch.mockResolvedValueOnce({ data: { results: [firstMatch] } } as never).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSecond = resolve;
        }) as never,
    );

    const { result, setValue } = setupHook({
      givenName: 'Jane',
      familyName: 'Doe',
      gender: 'female',
      birthdate: new Date(1996, 4, 10),
    });

    // Complete the first lookup
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(result.current.similarPatients).toEqual([firstMatch]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);

    // Change demographics to another valid query: previous matches must clear immediately during debounce
    setValue('givenName', 'John');
    expect(result.current.similarPatients).toEqual([]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);

    // Debounce fires: still empty while the new request is in flight
    await act(async () => {
      vi.advanceTimersByTime(SIMILAR_PATIENTS_DEBOUNCE_MS);
    });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(result.current.similarPatients).toEqual([]);
    expect(result.current.isSearchingSimilarPatients).toBe(true);

    // New request resolves with updated matches
    await act(async () => {
      resolveSecond({ data: { results: [secondMatch] } });
      await Promise.resolve();
    });
    expect(result.current.similarPatients).toEqual([secondMatch]);
    expect(result.current.isSearchingSimilarPatients).toBe(false);
  });
});
