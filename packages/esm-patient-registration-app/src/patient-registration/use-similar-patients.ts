import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { type Control, type FieldPath, useWatch } from 'react-hook-form';
import { useConfig } from '@openmrs/esm-framework';
import { type RegistrationConfig } from '../config-schema';
import { unidentifiedPatientAttributeTypeUuid } from '../constants';
import { type FormValues, type SimilarPatient } from './patient-registration.types';
import {
  buildSimilarPatientsUrl,
  fetchSimilarPatients,
  type SimilarPatientLookupParams,
} from './patient-registration.resource';
import { calcBirthdate } from './patient-registration-utils';

export const SIMILAR_PATIENTS_DEBOUNCE_MS = 300;
const MAX_ESTIMATED_YEARS = 140;
const EMPTY_SIMILAR_PATIENTS: Array<SimilarPatient> = [];
const IDLE_SIMILAR_PATIENTS_STATE: SimilarPatientsState = {
  similarPatients: EMPTY_SIMILAR_PATIENTS,
  isSearchingSimilarPatients: false,
  similarPatientsError: null,
};

interface InternalSimilarPatientsState extends SimilarPatientsState {
  forUrl: string | null;
}

const INITIAL_INTERNAL_STATE: InternalSimilarPatientsState = {
  forUrl: null,
  ...IDLE_SIMILAR_PATIENTS_STATE,
};

const DEMOGRAPHIC_WATCH_FIELDS = [
  'givenName',
  'middleName',
  'familyName',
  'gender',
  'birthdate',
  'birthdateEstimated',
  'yearsEstimated',
  'monthsEstimated',
  `attributes.${unidentifiedPatientAttributeTypeUuid}`,
] as unknown as Array<FieldPath<FormValues>>;

function formatBirthdate(birthdate: Date | string | null | undefined): string | null {
  if (birthdate instanceof Date) {
    return !isNaN(birthdate.getTime()) ? dayjs(birthdate).format('YYYY-MM-DD') : null;
  }
  if (typeof birthdate === 'string' && birthdate.trim().length > 0) {
    const parsed = dayjs(birthdate);
    return parsed.isValid() ? parsed.format('YYYY-MM-DD') : null;
  }
  return null;
}

function resolveLookupBirthdate(
  birthdate: FormValues['birthdate'] | undefined,
  birthdateEstimated: boolean | undefined,
  yearsEstimated: number | string | undefined,
  monthsEstimated: number | string | undefined,
  dateOfBirthConfig: RegistrationConfig['fieldConfigurations']['dateOfBirth'] | undefined,
): string | null {
  if (!birthdateEstimated) {
    return formatBirthdate(birthdate);
  }

  const hasYearsInput = yearsEstimated !== '' && yearsEstimated !== null && yearsEstimated !== undefined;
  const hasMonthsInput = monthsEstimated !== '' && monthsEstimated !== null && monthsEstimated !== undefined;
  const yearsNum = hasYearsInput ? Number(yearsEstimated) : 0;
  const monthsNum = hasMonthsInput ? Number(monthsEstimated) : 0;

  if (!Number.isFinite(yearsNum) || !Number.isFinite(monthsNum) || yearsNum < 0 || monthsNum < 0) {
    return null;
  }

  const normalizedMonths = monthsNum % 12;
  const normalizedYears = yearsNum + Math.floor(monthsNum / 12);

  if (normalizedYears > MAX_ESTIMATED_YEARS) {
    return null;
  }

  if (normalizedYears > 0 || normalizedMonths > 0) {
    return dayjs(calcBirthdate(normalizedYears, normalizedMonths, dateOfBirthConfig)).format('YYYY-MM-DD');
  }

  // Zero years and zero months can be either the untouched default after toggling "DOB known? -> No"
  // or a newborn confirmed on blur (which populates `birthdate`).
  if (hasYearsInput && yearsNum === 0) {
    return formatBirthdate(birthdate);
  }

  return null;
}

export interface DemographicsLookupInput {
  givenName?: string;
  middleName?: string;
  familyName?: string;
  gender?: string;
  birthdate?: FormValues['birthdate'];
  birthdateEstimated?: boolean;
  yearsEstimated?: number | string;
  monthsEstimated?: number | string;
  isPatientUnknown?: string;
}

/**
 * Extracts normalized query parameters for similar-patient lookup, or returns `null` when
 * required demographics (given name, family name, sex, and DOB or estimated age) are missing.
 */
export function getSimilarPatientLookupParams(
  demographics: DemographicsLookupInput,
  dateOfBirthConfig: RegistrationConfig['fieldConfigurations']['dateOfBirth'] | undefined,
): SimilarPatientLookupParams | null {
  if (demographics.isPatientUnknown === 'true') {
    return null;
  }

  const givenName = typeof demographics.givenName === 'string' ? demographics.givenName.trim() : '';
  const familyName = typeof demographics.familyName === 'string' ? demographics.familyName.trim() : '';
  const middleName = typeof demographics.middleName === 'string' ? demographics.middleName.trim() : '';
  const gender = typeof demographics.gender === 'string' ? demographics.gender.trim() : '';

  if (!givenName || !familyName || !gender) {
    return null;
  }

  const birthdate = resolveLookupBirthdate(
    demographics.birthdate,
    demographics.birthdateEstimated,
    demographics.yearsEstimated,
    demographics.monthsEstimated,
    dateOfBirthConfig,
  );

  if (!birthdate) {
    return null;
  }

  return {
    givenName,
    familyName,
    ...(middleName ? { middleName } : {}),
    gender: gender.charAt(0).toUpperCase(),
    birthdate,
  };
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: string }).name === 'AbortError';
}

export interface UseSimilarPatientsOptions {
  control: Control<FormValues>;
  enabled: boolean;
  debounceMs?: number;
}

export interface SimilarPatientsState {
  similarPatients: Array<SimilarPatient>;
  isSearchingSimilarPatients: boolean;
  similarPatientsError: Error | null;
}

/**
 * Watches demographic fields in new-patient mode and runs a debounced, abortable lookup for
 * potential duplicate patients once given name, family name, sex, and DOB/estimated age are present.
 */
export function useSimilarPatients({
  control,
  enabled,
  debounceMs = SIMILAR_PATIENTS_DEBOUNCE_MS,
}: UseSimilarPatientsOptions): SimilarPatientsState {
  const config = useConfig<RegistrationConfig>();
  const dateOfBirthConfig = config?.fieldConfigurations?.dateOfBirth;

  const [
    givenName,
    middleName,
    familyName,
    gender,
    birthdate,
    birthdateEstimated,
    yearsEstimated,
    monthsEstimated,
    isPatientUnknown,
  ] = useWatch({
    control,
    name: DEMOGRAPHIC_WATCH_FIELDS,
    disabled: !enabled,
    exact: true,
  });

  const requestUrl = useMemo(() => {
    if (!enabled) {
      return null;
    }

    const params = getSimilarPatientLookupParams(
      {
        givenName: givenName as string | undefined,
        middleName: middleName as string | undefined,
        familyName: familyName as string | undefined,
        gender: gender as string | undefined,
        birthdate: birthdate as FormValues['birthdate'] | undefined,
        birthdateEstimated: birthdateEstimated as boolean | undefined,
        yearsEstimated: yearsEstimated as number | string | undefined,
        monthsEstimated: monthsEstimated as number | string | undefined,
        isPatientUnknown: isPatientUnknown as string | undefined,
      },
      dateOfBirthConfig,
    );

    return params ? buildSimilarPatientsUrl(params) : null;
  }, [
    enabled,
    givenName,
    middleName,
    familyName,
    gender,
    birthdate,
    birthdateEstimated,
    yearsEstimated,
    monthsEstimated,
    isPatientUnknown,
    dateOfBirthConfig,
  ]);

  const [state, setState] = useState<InternalSimilarPatientsState>(INITIAL_INTERNAL_STATE);

  const latestRequestIdRef = useRef(0);

  useEffect(() => {
    if (!requestUrl) {
      latestRequestIdRef.current += 1;
      setState((prev) => (prev.forUrl === null ? prev : INITIAL_INTERNAL_STATE));
      return;
    }

    const requestId = ++latestRequestIdRef.current;
    let abortController: AbortController | null = null;

    const timerId = setTimeout(() => {
      abortController = new AbortController();
      const { signal } = abortController;

      setState({
        forUrl: requestUrl,
        similarPatients: EMPTY_SIMILAR_PATIENTS,
        isSearchingSimilarPatients: true,
        similarPatientsError: null,
      });

      fetchSimilarPatients(requestUrl, signal)
        .then((results) => {
          if (signal.aborted || latestRequestIdRef.current !== requestId) {
            return;
          }
          setState({
            forUrl: requestUrl,
            similarPatients: results.length > 0 ? results : EMPTY_SIMILAR_PATIENTS,
            isSearchingSimilarPatients: false,
            similarPatientsError: null,
          });
        })
        .catch((error: unknown) => {
          if (signal.aborted || latestRequestIdRef.current !== requestId || isAbortError(error)) {
            return;
          }
          setState({
            forUrl: requestUrl,
            similarPatients: EMPTY_SIMILAR_PATIENTS,
            isSearchingSimilarPatients: false,
            similarPatientsError: error instanceof Error ? error : new Error(String(error)),
          });
        });
    }, debounceMs);

    return () => {
      clearTimeout(timerId);
      abortController?.abort();
    };
  }, [requestUrl, debounceMs]);

  return useMemo(
    () =>
      state.forUrl === requestUrl
        ? {
            similarPatients: state.similarPatients,
            isSearchingSimilarPatients: state.isSearchingSimilarPatients,
            similarPatientsError: state.similarPatientsError,
          }
        : IDLE_SIMILAR_PATIENTS_STATE,
    [state, requestUrl],
  );
}
