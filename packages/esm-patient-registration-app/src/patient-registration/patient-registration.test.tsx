/**
 * @vitest-environment jsdom
 *
 * The form-submit flow under test does not fire its callback under happy-dom
 * (likely a DOM-event-dispatch divergence). Run this file under jsdom.
 */
import React from 'react';
import { vi, describe, it, expect, test, afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { useParams } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  OpenmrsDatePicker,
  showModal,
  showSnackbar,
  useConfig,
  usePatient,
} from '@openmrs/esm-framework';
import { mockedAddressTemplate } from '__mocks__';
import { mockPatient, renderWithContext } from 'tools';
import { saveEncounter, savePatient } from './patient-registration.resource';
import { esmPatientRegistrationSchema, type RegistrationConfig } from '../config-schema';
import { FormManager, SavePatientTransactionManager, type SavePatientForm } from './form-manager';
import { PatientRegistration } from './patient-registration.component';
import { useInitialFormValues } from './patient-registration-hooks';
import { useConcept } from './field/field.resource';
import { ResourcesContextProvider } from '../resources-context';
import type { AddressTemplate, Encounter, FormValues } from './patient-registration.types';

const mockSaveEncounter = vi.mocked(saveEncounter);
const mockSavePatient = vi.mocked(savePatient);
const mockShowModal = vi.mocked(showModal);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockUsePatient = vi.mocked(usePatient);
const mockUseParams = vi.mocked(useParams);
const mockUseInitialFormValues = vi.mocked(useInitialFormValues);

// The real date picker imports `useConfig` from esm-react-utils. This makes it the same mock as the framework's.
vi.mock('@openmrs/esm-react-utils', async () => await vi.importActual('@openmrs/esm-react-utils/mock'));

vi.mock('./field/field.resource', () => ({
  useConcept: vi.fn().mockImplementation((uuid: string) => {
    let data;
    if (uuid === 'weight-uuid') {
      data = {
        uuid: 'weight-uuid',
        display: 'Weight (kg)',
        datatype: { display: 'Numeric', uuid: 'num' },
        answers: [],
        setMembers: [],
      };
    } else if (uuid === 'chief-complaint-uuid') {
      data = {
        uuid: 'chief-complaint-uuid',
        display: 'Chief Complaint',
        datatype: { display: 'Text', uuid: 'txt' },
        answers: [],
        setMembers: [],
      };
    } else if (uuid === 'nationality-uuid') {
      data = {
        uuid: 'nationality-uuid',
        display: 'Nationality',
        datatype: { display: 'Coded', uuid: 'cdd' },
        answers: [
          { display: 'USA', uuid: 'usa' },
          { display: 'Mexico', uuid: 'mex' },
        ],
        setMembers: [],
      };
    } else if (uuid === 'vaccination-date-uuid') {
      data = {
        uuid: 'vaccination-date-uuid',
        display: 'Vaccination Date',
        datatype: { display: 'Date', uuid: 'date' },
        answers: [],
        setMembers: [],
      };
    }
    return {
      data: data ?? null,
      isLoading: !data,
    };
  }),
  useConceptAnswers: vi.fn().mockImplementation((uuid: string) => {
    if (uuid === 'nationality-uuid') {
      return {
        data: [
          { display: 'USA', uuid: 'usa' },
          { display: 'Mexico', uuid: 'mex' },
        ],
        isLoading: false,
      };
    } else if (uuid === 'other-countries-uuid') {
      return {
        data: [
          { display: 'Kenya', uuid: 'ke' },
          { display: 'Uganda', uuid: 'ug' },
        ],
        isLoading: false,
      };
    }
  }),
}));

const personAttributeTypeGate = vi.hoisted(() => {
  let released = false;
  const listeners = new Set<() => void>();
  return {
    isReleased: () => released,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    release: () => {
      released = true;
      listeners.forEach((listener) => listener());
    },
    reset: () => {
      released = false;
    },
  };
});

vi.mock('./field/person-attributes/person-attributes.resource', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    // Like the real hook, the type is not available on the first render. Tests make it available with
    // `personAttributeTypeGate.release()`.
    usePersonAttributeType: (uuid: string) => {
      const released = useSyncExternalStore(personAttributeTypeGate.subscribe, personAttributeTypeGate.isReleased);
      const formats = {
        'civil-status-uuid': 'org.openmrs.Concept',
        'health-center-uuid': 'org.openmrs.Location',
        'date-attribute-uuid': 'java.util.Date',
        'arrival-date-uuid': 'org.openmrs.util.AttributableDate',
      };
      return released
        ? {
            data: { uuid, display: 'Nickname', format: formats[uuid] ?? 'java.lang.String' },
            isLoading: false,
            error: null,
          }
        : { data: undefined, isLoading: true, error: null };
    },
  };
});

vi.mock('./field/person-attributes/location-person-attribute-field.resource', () => ({
  useLocations: () => ({
    locations: [{ resource: { id: 'clinic-uuid', name: 'Clinic' } }],
    isLoading: false,
    loadingNewData: false,
  }),
}));

vi.mock('react-router-dom', async () => ({
  ...((await vi.importActual('react-router-dom')) as object),
  useLocation: () => ({
    pathname: 'openmrs/spa/patient-registration',
  }),
  useHistory: () => [],
  useParams: vi.fn().mockReturnValue({ patientUuid: undefined }),
}));

vi.mock('./patient-registration.resource', async () => ({
  ...((await vi.importActual('./patient-registration.resource')) as object),
  saveEncounter: vi.fn(),
  savePatient: vi.fn(),
}));

vi.mock('./patient-registration-hooks', async () => {
  const actual = (await vi.importActual('./patient-registration-hooks')) as object;
  const defaultInitialFormValues = {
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
  } as FormValues;

  return {
    ...actual,
    useInitialFormValues: vi.fn().mockReturnValue([defaultInitialFormValues, vi.fn()]),
    usePatientUuidMap: vi.fn().mockReturnValue([{}, vi.fn()]),
  };
});

const mockResourcesContextValue = {
  addressTemplate: mockedAddressTemplate as AddressTemplate,
  currentSession: {
    authenticated: true,
    sessionId: 'JSESSION',
    currentProvider: { uuid: 'provider-uuid', identifier: 'PRO-123' },
  },
  relationshipTypes: { results: [] },
  identifierTypes: [],
};

const mockOpenmrsConfig: RegistrationConfig = {
  duplicatePatientCheck: {
    enabled: false,
    maxSuggestions: 5,
    debounceDelay: 300,
  },
  sections: ['demographics', 'contact'],
  sectionDefinitions: [
    { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob'] },
    { id: 'contact', name: 'Contact Info', fields: ['address'] },
    { id: 'relationships', name: 'Relationships', fields: ['relationship'] },
  ],
  fieldDefinitions: [],
  fieldConfigurations: {
    phone: {
      personAttributeUuid: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
    },
    dateOfBirth: {
      allowEstimatedDateOfBirth: true,
      useEstimatedDateOfBirth: {
        enabled: true,
        dayOfMonth: new Date().getDate(),
        month: new Date().getMonth(),
      },
    },
    name: {
      displayMiddleName: true,
      allowUnidentifiedPatients: true,
      defaultUnknownGivenName: 'UNKNOWN',
      defaultUnknownFamilyName: 'UNKNOWN',
      displayReverseFieldOrder: false,
      displayCapturePhoto: true,
    },
    gender: [
      {
        value: 'male',
        label: 'Male',
      },
      {
        value: 'female',
        label: 'Female',
      },
    ],
    address: {
      useAddressHierarchy: {
        enabled: true,
        useQuickSearch: true,
        searchAddressByLevel: true,
      },
    },
    causeOfDeath: {
      conceptUuid: 'cause-of-death-concept-uuid',
    },
  },
  links: {
    submitButton: '#',
  },
  defaultPatientIdentifierTypes: [],
  registrationObs: {
    encounterTypeUuid: null,
    encounterProviderRoleUuid: 'asdf',
    registrationFormUuid: null,
  },
  freeTextFieldConceptUuid: '',
};
const configWithObs = JSON.parse(JSON.stringify(mockOpenmrsConfig));

configWithObs.fieldDefinitions = [
  {
    id: 'weight',
    type: 'obs',
    label: null,
    uuid: 'weight-uuid',
    placeholder: '',
    validation: { required: false, matches: null },
    answerConceptSetUuid: null,
    customConceptAnswers: [],
  },
  {
    id: 'chief complaint',
    type: 'obs',
    label: null,
    uuid: 'chief-complaint-uuid',
    placeholder: '',
    validation: { required: false, matches: null },
    answerConceptSetUuid: null,
    customConceptAnswers: [],
  },
  {
    id: 'nationality',
    type: 'obs',
    label: null,
    uuid: 'nationality-uuid',
    placeholder: '',
    validation: { required: false, matches: null },
    answerConceptSetUuid: null,
    customConceptAnswers: [],
  },
];
configWithObs.sectionDefinitions?.push({
  id: 'custom',
  name: 'Custom',
  fields: ['weight', 'chief complaint', 'nationality'],
});
configWithObs.sections.push('custom');
configWithObs.registrationObs.encounterTypeUuid = 'reg-enc-uuid';

const fillRequiredFields = async () => {
  const user = userEvent.setup();

  const demographicsSection = await screen.findByLabelText('Demographics Section');
  const givenNameInput = within(demographicsSection).getByLabelText(/first/i) as HTMLInputElement;
  const familyNameInput = within(demographicsSection).getByLabelText(/family/i) as HTMLInputElement;

  await user.type(givenNameInput, 'Paul');
  await user.type(familyNameInput, 'Gaihre');

  // Set birthdate using the date picker's public API
  let dateOfBirthInput: HTMLInputElement;
  const birthDateString = '1993-08-02';

  try {
    // Approach 1: Find as textbox (like appointments test)
    dateOfBirthInput = within(demographicsSection).getByRole('textbox', { name: /date of birth/i }) as HTMLInputElement;
  } catch (e) {
    // Approach 2: Find by label
    dateOfBirthInput = within(demographicsSection).getByLabelText(/date of birth/i) as HTMLInputElement;
  }

  fireEvent.change(dateOfBirthInput, { target: { value: birthDateString } });
  fireEvent.blur(dateOfBirthInput);

  const genderInput = within(demographicsSection).getByLabelText(/Male/) as HTMLSelectElement;
  await user.click(genderInput);
};

/** The form error notification. Carbon text inputs also have empty `alert` regions, so it is found by its text. */
const queryErrorNotification = () =>
  screen.queryAllByRole('alert').find((alert) => /correct the fields with errors/i.test(alert.textContent)) ?? null;
const findErrorNotification = () =>
  waitFor(() => {
    const notification = queryErrorNotification();
    expect(notification).not.toBeNull();
    return notification;
  });

/** Asks the form to let the user leave the page, as single-spa does before a route change. */
const navigateAway = () => {
  const cancelNavigation = vi.fn();
  act(() => {
    window.dispatchEvent(
      new CustomEvent('single-spa:before-routing-event', {
        detail: { navigationIsCanceled: false, cancelNavigation, newUrl: '/elsewhere' },
      }),
    );
  });
  return cancelNavigation;
};

const renderWithOptionalPreferredSsn = (
  savePatientForm: SavePatientForm = vi.fn(),
  ssnFormat: { format: string; formatDescription: string } = { format: null, formatDescription: null },
) => {
  const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
  mockUseConfig.mockReturnValue({
    ...defaultConfig,
    ...mockOpenmrsConfig,
    sectionDefinitions: [
      { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'id'] },
      { id: 'contact', name: 'Contact Info', fields: ['address'] },
    ],
    defaultPatientIdentifierTypes: ['ssn-uuid'],
    fieldConfigurations: {
      ...defaultConfig.fieldConfigurations,
      ...mockOpenmrsConfig.fieldConfigurations,
      identifier: { allowPreferredSelection: true },
    },
  });
  renderWithContext(<PatientRegistration savePatientForm={savePatientForm} />, ResourcesContextProvider, {
    ...mockResourcesContextValue,
    identifierTypes: [
      {
        uuid: 'ssn-uuid',
        name: 'SSN',
        fieldName: 'ssn',
        ...ssnFormat,
        isPrimary: false,
        required: false,
        uniquenessBehavior: null,
        identifierSources: [],
      },
    ],
  });
};

describe('Registering a new patient', () => {
  beforeEach(() => {
    personAttributeTypeGate.reset();
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
    });
    mockSavePatient.mockResolvedValue({ data: { uuid: 'new-pt-uuid' }, ok: true } as any);
  });

  it('should render all the required fields and sections', async () => {
    renderWithContext(
      <PatientRegistration savePatientForm={vi.fn()} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /create new patient/i });

    const demographicSection = screen.getByRole('region', { name: /demographics section/i });
    const contactSection = screen.getByRole('region', { name: /contact info section/i });

    expect(demographicSection).toBeInTheDocument();
    expect(contactSection).toBeInTheDocument();
    expect(screen.getByText(/jump to/i)).toBeInTheDocument();
    expect(within(demographicSection).getByLabelText(/first name/i)).toBeInTheDocument();
    expect(within(demographicSection).getByLabelText(/middle name \(optional\)/i)).toBeInTheDocument();
    expect(within(demographicSection).getByLabelText(/family name/i)).toBeInTheDocument();
    const dateOfBirthInput = within(demographicSection).getByLabelText(/date of birth/i);
    expect(dateOfBirthInput).toBeInTheDocument();
    expect(within(demographicSection).getByRole('radio', { name: /^male$/i })).toBeInTheDocument();
    expect(within(demographicSection).getByRole('radio', { name: /^female$/i })).toBeInTheDocument();
    expect(within(demographicSection).getByText(/date of birth known\?/i)).toBeInTheDocument();

    expect(within(contactSection).getByRole('heading', { name: /address/i })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /register patient/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('saves the patient without extra info', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const registerButton = await screen.findByRole('button', { name: /register patient/i });
    await user.click(registerButton);
    expect(mockSavePatient).toHaveBeenCalledWith(
      expect.objectContaining({
        identifiers: [], // Note: Identifier story may need test data update when complete
        person: {
          addresses: expect.arrayContaining([expect.any(Object)]),
          attributes: [],
          birthdate: '1993-8-2',
          birthdateEstimated: false,
          gender: expect.stringMatching(/^M$/),
          names: [{ givenName: 'Paul', middleName: '', familyName: 'Gaihre', preferred: true, uuid: undefined }],
          dead: false,
          deathDate: null,
          causeOfDeath: null,
          causeOfDeathNonCoded: null,
          uuid: expect.anything(),
        },
        uuid: expect.anything(),
      }),
      undefined,
    );
  });

  it('saves an unidentified patient with the default names and the unidentified patient attribute', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const demographicsSection = screen.getByLabelText('Demographics Section');
    const [nameKnownToggle] = within(demographicsSection).getAllByRole('tablist');
    await user.click(within(nameKnownToggle).getByRole('tab', { name: 'No' }));
    await user.click(await screen.findByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatient).toHaveBeenCalled());
    const savedPerson = mockSavePatient.mock.lastCall[0].person;
    expect(savedPerson.names).toEqual([
      { givenName: 'UNKNOWN', middleName: '', familyName: 'UNKNOWN', preferred: true, uuid: undefined },
    ]);
    expect(savedPerson.attributes).toEqual([{ attributeType: '8b56eac7-5c76-4b9c-8c6f-1deab8d3fc47', value: 'true' }]);
  });

  it('saves the birthdate from the estimated years as estimated', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const demographicsSection = screen.getByLabelText('Demographics Section');
    const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
    await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
    await user.type(within(demographicsSection).getByLabelText(/estimated age in years/i), '30');
    await user.tab();
    await user.click(await screen.findByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatient).toHaveBeenCalled());
    // The config estimates the birthdate on today's day and month, 30 years ago.
    const today = new Date();
    const savedPerson = mockSavePatient.mock.lastCall[0].person;
    expect(savedPerson.birthdateEstimated).toBe(true);
    expect(savedPerson.birthdate).toBe(`${today.getFullYear() - 30}-${today.getMonth() + 1}-${today.getDate()}`);
  });

  it('saves the birthdate from the estimated years that changed while the months held an invalid number', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const demographicsSection = screen.getByLabelText('Demographics Section');
    const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
    await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
    const years = within(demographicsSection).getByLabelText(/estimated age in years/i);
    const months = within(demographicsSection).getByLabelText(/estimated age in months/i);
    // jsdom does not set `badInput`, so the test sets it as a browser does for `1e`
    let monthsBadInput = false;
    Object.defineProperty(months, 'validity', { get: () => ({ badInput: monthsBadInput }) });

    await user.clear(years);
    await user.type(years, '25');
    await user.click(months);
    monthsBadInput = true;
    await user.type(months, '1e');
    await user.clear(years);
    await user.type(years, '30');
    await user.clear(months);
    monthsBadInput = false;
    await user.tab();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatient).toHaveBeenCalled());
    // The config estimates the birthdate on today's day and month, 30 years ago.
    const today = new Date();
    const savedPerson = mockSavePatient.mock.lastCall[0].person;
    expect(savedPerson.birthdate).toBe(`${today.getFullYear() - 30}-${today.getMonth() + 1}-${today.getDate()}`);
  });

  it('should not save the patient if validation fails', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /create new patient/i });
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('shows an error notification above the register and cancel buttons when an empty form is submitted', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    await screen.findByRole('heading', { name: /create new patient/i });
    expect(queryErrorNotification()).not.toBeInTheDocument();
    const registerButton = screen.getByRole('button', { name: /register patient/i });
    await user.click(registerButton);

    const notification = await findErrorNotification();
    expect(notification).toHaveTextContent('Patient not registered');
    const cancelButton = screen.getByRole('button', { name: /cancel/i });
    expect(notification.compareDocumentPosition(registerButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(registerButton.compareDocumentPosition(cancelButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('shows the inline error of each invalid field after an empty form is submitted', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    await screen.findByRole('heading', { name: /create new patient/i });
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Given name is required')).toBeInTheDocument();
    expect(screen.getByText('Family name is required')).toBeInTheDocument();
    expect(screen.getByText('Gender is required')).toBeInTheDocument();
    expect(screen.getByText('Birthday is required')).toBeInTheDocument();
    expect(screen.getByLabelText(/first name/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the notification when only a required config field blocks the submit', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
    mockUseConfig.mockReturnValue({
      ...defaultConfig,
      ...mockOpenmrsConfig,
      sectionDefinitions: [
        { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'mother name'] },
      ],
      fieldDefinitions: [
        {
          id: 'mother name',
          type: 'person attribute',
          label: 'Mother name',
          uuid: 'mother-name-uuid',
          placeholder: '',
          validation: { required: true, matches: null },
          answerConceptSetUuid: null,
          customConceptAnswers: [],
        },
      ],
    } as RegistrationConfig);
    renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    act(() => personAttributeTypeGate.release());
    await screen.findByRole('textbox', { name: /mother name/i });
    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await findErrorNotification()).toHaveTextContent('Patient not registered');
    expect(mockSavePatientForm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('textbox', { name: /mother name/i })).toHaveFocus());

    await user.type(screen.getByRole('textbox', { name: /mother name/i }), 'Mary');

    await waitFor(() => expect(queryErrorNotification()).not.toBeInTheDocument());
  });

  it('does not show the notification when the form is valid', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    expect(queryErrorNotification()).not.toBeInTheDocument();
  });

  it('hides the notification when the last error is fixed', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    // Fill every required field except the sex.
    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByLabelText(/date of birth/i));
    await user.paste('1993-08-02');
    await user.click(screen.getByRole('button', { name: /register patient/i }));
    expect(await findErrorNotification()).toBeInTheDocument();

    await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));

    await waitFor(() => expect(queryErrorNotification()).not.toBeInTheDocument());
  });

  it('shows the attribute and identifier pattern errors inline after the submit click', async () => {
    const user = userEvent.setup();
    const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
    mockUseConfig.mockReturnValue({
      ...defaultConfig,
      ...mockOpenmrsConfig,
      sectionDefinitions: [
        { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'nickname', 'id'] },
        { id: 'contact', name: 'Contact Info', fields: ['address'] },
      ],
      fieldDefinitions: [
        {
          id: 'nickname',
          type: 'person attribute',
          label: 'Nickname',
          uuid: 'nickname-uuid',
          placeholder: '',
          validation: { required: false, matches: '^\\d+$' },
          answerConceptSetUuid: null,
          customConceptAnswers: [],
        },
      ],
      defaultPatientIdentifierTypes: ['ssn-uuid'],
    } as RegistrationConfig);
    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      identifierTypes: [
        {
          uuid: 'ssn-uuid',
          name: 'SSN',
          fieldName: 'ssn',
          format: '^A-\\d+$',
          formatDescription: 'SSN must look like A-123',
          isPrimary: false,
          required: false,
          uniquenessBehavior: null,
          identifierSources: [],
        },
      ],
    });

    // The nickname is placed before the identifier in the form but loads after it, so it registers its pattern
    // rule later.
    await user.type(await screen.findByRole('textbox', { name: /ssn/i }), 'B');
    act(() => personAttributeTypeGate.release());
    await user.type(await screen.findByRole('textbox', { name: /nickname/i }), 'abc');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await findErrorNotification()).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /nickname/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /ssn/i })).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the obs, attribute and identifier pattern errors inline after the submit click', async () => {
    const user = userEvent.setup();
    const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
    mockUseConfig.mockReturnValue({
      ...defaultConfig,
      ...mockOpenmrsConfig,
      sectionDefinitions: [
        {
          id: 'demographics',
          name: 'Demographics',
          fields: ['name', 'gender', 'dob', 'chief complaint', 'nickname', 'id'],
        },
        { id: 'contact', name: 'Contact Info', fields: ['address'] },
      ],
      fieldDefinitions: [
        {
          id: 'chief complaint',
          type: 'obs',
          label: null,
          uuid: 'chief-complaint-uuid',
          placeholder: '',
          validation: { required: false, matches: '^[A-Z]+$' },
          answerConceptSetUuid: null,
          customConceptAnswers: [],
        },
        {
          id: 'nickname',
          type: 'person attribute',
          label: 'Nickname',
          uuid: 'nickname-uuid',
          placeholder: '',
          validation: { required: false, matches: '^\\d+$' },
          answerConceptSetUuid: null,
          customConceptAnswers: [],
        },
      ],
      defaultPatientIdentifierTypes: ['ssn-uuid'],
      registrationObs: { ...mockOpenmrsConfig.registrationObs, encounterTypeUuid: 'reg-enc-uuid' },
    } as RegistrationConfig);
    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      identifierTypes: [
        {
          uuid: 'ssn-uuid',
          name: 'SSN',
          fieldName: 'ssn',
          format: '^A-\\d+$',
          formatDescription: 'SSN must look like A-123',
          isPrimary: false,
          required: false,
          uniquenessBehavior: null,
          identifierSources: [],
        },
      ],
    });

    await user.type(await screen.findByRole('textbox', { name: /chief complaint/i }), 'abc');
    await user.type(await screen.findByRole('textbox', { name: /ssn/i }), 'B');
    act(() => personAttributeTypeGate.release());
    await user.type(await screen.findByRole('textbox', { name: /nickname/i }), 'abc');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await findErrorNotification()).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /chief complaint/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /nickname/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /ssn/i })).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the missing-value error as soon as an empty identifier is marked as preferred', async () => {
    const user = userEvent.setup();
    renderWithOptionalPreferredSsn();

    await user.click(await screen.findByRole('radio', { name: /mark ssn as preferred/i }));

    const ssnInput = screen.getByRole('textbox', { name: 'SSN' });
    expect(await screen.findByText('Identifier value is required')).toBeInTheDocument();
    expect(ssnInput).toHaveAttribute('aria-invalid', 'true');

    await user.type(ssnInput, '123-45-6789');

    await waitFor(() => expect(screen.queryByText('Identifier value is required')).not.toBeInTheDocument());
    expect(ssnInput).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps unsaved identifier selections while another field changes', async () => {
    const user = userEvent.setup();
    const identifierType = {
      format: null,
      formatDescription: null,
      isPrimary: false,
      required: false,
      uniquenessBehavior: null,
      identifierSources: [],
    };
    const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
    mockUseConfig.mockReturnValue({
      ...defaultConfig,
      ...mockOpenmrsConfig,
      sectionDefinitions: [
        { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'id'] },
        { id: 'contact', name: 'Contact Info', fields: ['address'] },
      ],
      defaultPatientIdentifierTypes: ['ssn-uuid'],
    });
    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      identifierTypes: [
        { uuid: 'ssn-uuid', name: 'SSN', fieldName: 'ssn', ...identifierType },
        { uuid: 'passport-uuid', name: 'Passport', fieldName: 'passport', ...identifierType },
      ],
    });

    await user.click(await screen.findByRole('button', { name: /configure/i }));
    await user.click(screen.getByRole('checkbox', { name: 'Passport' }));
    expect(screen.getByRole('checkbox', { name: 'Passport' })).toBeChecked();

    await user.type(screen.getByLabelText(/first name/i), 'Paul');
    await user.tab();

    await waitFor(() => expect(screen.getByLabelText(/first name/i)).toHaveValue('Paul'));
    expect(screen.getByRole('checkbox', { name: 'Passport' })).toBeChecked();
  });

  it('explains on the field why an empty preferred identifier blocks registration', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    renderWithOptionalPreferredSsn(mockSavePatientForm);

    await fillRequiredFields();
    await user.click(await screen.findByRole('radio', { name: /mark ssn as preferred/i }));
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    const ssnInput = await screen.findByRole('textbox', { name: 'SSN' });
    expect(screen.queryByRole('textbox', { name: /ssn \(optional\)/i })).not.toBeInTheDocument();
    expect(await screen.findByText('Identifier value is required')).toBeInTheDocument();
    expect(ssnInput).toHaveAttribute('aria-invalid', 'true');
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('shows the identifier format error after submit', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    renderWithOptionalPreferredSsn(mockSavePatientForm, {
      format: '^A-\\d+$',
      formatDescription: 'SSN must look like A-123',
    });

    await fillRequiredFields();
    await user.type(await screen.findByRole('textbox', { name: /ssn/i }), 'B');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('SSN must look like A-123')).toBeInTheDocument();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('renders and saves registration obs', async () => {
    const user = userEvent.setup();

    mockSaveEncounter.mockResolvedValue({} as unknown as FetchResponse);
    mockUseConfig.mockReturnValue(configWithObs);

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const customSection = screen.getByLabelText('Custom Section');
    const weight = within(customSection).getByLabelText('Weight (kg) (optional)');
    await user.type(weight, '50');
    const complaint = within(customSection).getByLabelText('Chief Complaint (optional)');
    await user.type(complaint, 'sad');
    const nationality = within(customSection).getByLabelText('Nationality');
    await user.selectOptions(nationality, 'USA');

    const registerButton = await screen.findByRole('button', { name: /register patient/i });
    await user.click(registerButton);

    expect(mockSavePatient).toHaveBeenCalled();

    expect(mockSaveEncounter).toHaveBeenCalledWith(
      expect.objectContaining<Partial<Encounter>>({
        encounterType: 'reg-enc-uuid',
        patient: 'new-pt-uuid',
        obs: [
          { concept: 'weight-uuid', value: 50 },
          { concept: 'chief-complaint-uuid', value: 'sad' },
          { concept: 'nationality-uuid', value: 'usa' },
        ],
      }),
    );
  });

  it('shows and saves a numeric obs of 0', async () => {
    const user = userEvent.setup();

    mockSaveEncounter.mockResolvedValue({} as unknown as FetchResponse);
    mockUseConfig.mockReturnValue(configWithObs);

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const weight = within(screen.getByLabelText('Custom Section')).getByLabelText('Weight (kg) (optional)');
    await user.type(weight, '0');
    expect(weight).toHaveValue(0);

    await user.click(await screen.findByRole('button', { name: /register patient/i }));

    expect(mockSaveEncounter).toHaveBeenCalledWith(
      expect.objectContaining<Partial<Encounter>>({ obs: [{ concept: 'weight-uuid', value: 0 }] }),
    );
  });

  it.each([false, true])(
    'blocks the save and shows an inline error for an invalid number in a numeric obs (required: %s)',
    async (required) => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      const config = JSON.parse(JSON.stringify(configWithObs));
      config.fieldDefinitions[0].validation.required = required;
      mockUseConfig.mockReturnValue(config);

      renderWithContext(
        <PatientRegistration savePatientForm={mockSavePatientForm} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );

      await fillRequiredFields();
      const weight = within(screen.getByLabelText('Custom Section')).getByRole('spinbutton', { name: /^weight/i });
      // jsdom does not set `badInput`, so the test sets it as a browser does for `1e`
      Object.defineProperty(weight, 'validity', { get: () => ({ badInput: true }) });
      await user.type(weight, '1e');

      await user.click(await screen.findByRole('button', { name: /register patient/i }));

      expect(mockSavePatientForm).not.toHaveBeenCalled();
      expect(weight).toHaveAttribute('aria-invalid', 'true');
      expect(await screen.findByText('Weight (kg) must be a number')).toBeInTheDocument();
      expect(screen.queryByText('Weight (kg) is required')).not.toBeInTheDocument();
    },
  );

  it('retries saving registration obs after a failed attempt', async () => {
    const user = userEvent.setup();

    mockUseConfig.mockReturnValue(configWithObs);

    renderWithContext(
      <PatientRegistration savePatientForm={FormManager.savePatientFormOnline} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const customSection = screen.getByLabelText('Custom Section');
    const weight = within(customSection).getByLabelText('Weight (kg) (optional)');
    await user.type(weight, '-999');

    mockSaveEncounter.mockRejectedValue({ status: 400, responseBody: { error: { message: 'an error message' } } });

    const registerPatientButton = await screen.findByRole('button', { name: /register patient/i });

    await user.click(registerPatientButton);

    expect(mockSavePatient).toHaveBeenCalledTimes(1);
    expect(mockSaveEncounter).toHaveBeenCalledTimes(1);

    expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ subtitle: 'an error message' }));
    mockSaveEncounter.mockResolvedValue({} as FetchResponse);

    await user.click(registerPatientButton);
    expect(mockSavePatient).toHaveBeenCalledTimes(2);
    expect(mockSaveEncounter).toHaveBeenCalledTimes(2);

    expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
  });

  it('shows the field errors from a failed save', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn().mockRejectedValue({
      status: 400,
      responseBody: {
        error: {
          message: 'Invalid Submission',
          globalErrors: [],
          fieldErrors: {
            'names[0].givenName': [
              { code: 'Patient.names.required.given.family', message: 'You must define the Given Name' },
              { code: 'Patient.names.required.given.family', message: 'You must define the Given Name' },
            ],
            gender: [{ code: 'Person.gender.required', message: 'Gender is required' }],
          },
        },
      },
    });

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    const errorSnackbars = mockShowSnackbar.mock.calls
      .map(([snackbar]) => snackbar)
      .filter(({ kind }) => kind === 'error');
    expect(errorSnackbars).toEqual([
      expect.objectContaining({ title: 'Patient Registration Failed', subtitle: 'You must define the Given Name' }),
      expect.objectContaining({ title: 'Patient Registration Failed', subtitle: 'Gender is required' }),
    ]);
  });

  it('shows the global errors from a failed save', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn().mockRejectedValue({
      status: 400,
      responseBody: {
        error: {
          message: 'Invalid Submission',
          globalErrors: [{ code: 'error.duplicate', message: 'This patient already exists' }],
          fieldErrors: {},
        },
      },
    });

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    const errorSnackbars = mockShowSnackbar.mock.calls
      .map(([snackbar]) => snackbar)
      .filter(({ kind }) => kind === 'error');
    expect(errorSnackbars).toEqual([expect.objectContaining({ subtitle: 'This patient already exists' })]);
  });

  it('shows the error message from a failed save without global or field errors', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn().mockRejectedValue({
      status: 400,
      responseBody: {
        error: {
          message: 'Invalid Submission',
          globalErrors: [],
          fieldErrors: {},
        },
      },
    });

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    const errorSnackbars = mockShowSnackbar.mock.calls
      .map(([snackbar]) => snackbar)
      .filter(({ kind }) => kind === 'error');
    expect(errorSnackbars).toEqual([
      expect.objectContaining({ title: 'Patient Registration Failed', subtitle: 'Invalid Submission' }),
    ]);
  });

  it('does not send empty obs fields when saving', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    mockUseConfig.mockReturnValue(configWithObs);

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    // Visit an obs field and leave it empty.
    await user.click(within(screen.getByLabelText('Custom Section')).getByLabelText('Weight (kg) (optional)'));
    await user.tab();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    expect(Object.keys(mockSavePatientForm.mock.calls[0][1].obs ?? {})).toEqual([]);
  });

  it('does not arm the unsaved-changes prompt after an empty form is submitted', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /create new patient/i });
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Given name is required')).toBeInTheDocument();
    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('marks all fields touched after a failed submit', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    // Fill every required field except the sex.
    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    const dateOfBirthInput = within(demographicsSection).getByLabelText(/date of birth/i);
    fireEvent.change(dateOfBirthInput, { target: { value: '1993-08-02' } });
    fireEvent.blur(dateOfBirthInput);
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Gender is required')).toBeInTheDocument();
    navigateAway();
    expect(mockShowModal).toHaveBeenCalledWith('cancel-patient-edit-modal', expect.anything(), expect.anything());
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('moves focus to the first radio of an invalid radio group after a failed submit', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    const dateOfBirthInput = within(demographicsSection).getByLabelText(/date of birth/i);
    fireEvent.change(dateOfBirthInput, { target: { value: '1993-08-02' } });
    fireEvent.blur(dateOfBirthInput);
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Gender is required')).toBeInTheDocument();
    await waitFor(() => expect(within(demographicsSection).getAllByRole('radio')[0]).toHaveFocus());
  });

  it('moves focus to the related person search box of an empty relationship after a failed submit', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
      sections: ['demographics', 'contact', 'relationships'],
    });

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /add relationship/i }));
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await findErrorNotification()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('searchbox', { name: /full name/i })).toHaveFocus());
  });

  it('moves focus to an invalid estimated age after a failed submit', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));
    const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
    await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
    const yearsInput = within(demographicsSection).getByLabelText(/estimated age in years/i);
    await user.type(yearsInput, '200');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Estimated years cannot be more than 140')).toBeInTheDocument();
    await waitFor(() => expect(yearsInput).toHaveFocus());
  });

  it('blocks the save and shows an inline error while the estimated years are 0 and the months are empty', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));
    const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
    await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
    const monthsInput = within(demographicsSection).getByLabelText(/estimated age in months/i);
    await user.clear(monthsInput);
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Estimated months required')).toBeInTheDocument();
    await waitFor(() => expect(monthsInput).toHaveFocus());
    expect(mockSavePatientForm).not.toHaveBeenCalled();

    await user.type(monthsInput, '3');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
  });

  it.each([
    { field: 'years', years: '1e', months: '', message: 'Estimated years must be a number' },
    { field: 'months', years: '30', months: '1e', message: 'Estimated months must be a number' },
  ])(
    'blocks the save, shows an inline error and keeps the typed text for an invalid number in the estimated $field',
    async ({ field, years, months, message }) => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();

      renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
        ...mockResourcesContextValue,
      });

      const demographicsSection = await screen.findByLabelText('Demographics Section');
      await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
      await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
      await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));
      const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
      await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
      const inputs = {
        years: within(demographicsSection).getByLabelText(/estimated age in years/i),
        months: within(demographicsSection).getByLabelText(/estimated age in months/i),
      };
      // jsdom does not set `badInput`, so the test sets it as a browser does for `1e`
      Object.defineProperty(inputs[field], 'validity', { get: () => ({ badInput: true }) });
      await user.clear(inputs.years);
      await user.type(inputs.years, years);
      if (months) {
        await user.type(inputs.months, months);
      }
      await user.tab();
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByText('Estimated years required')).not.toBeInTheDocument();
      expect(mockSavePatientForm).not.toHaveBeenCalled();
      // Leaving the field does not replace the typed text with a calculated age
      expect(inputs.years).toHaveValue(field === 'years' ? null : 30);
    },
  );

  it('shows an inline error on the empty related person and relationship type after a failed submit', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
      sections: ['demographics', 'contact', 'relationships'],
    });

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /add relationship/i }));
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    const relationshipSelect = await screen.findByRole('combobox', { name: /^relationship$/i });
    await waitFor(() => expect(relationshipSelect).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Relationship type is required')).toBeInTheDocument();
    expect(screen.getByText('Related person is required')).toBeInTheDocument();
  });

  it('moves focus to the first invalid field in form order after a failed submit', async () => {
    const user = userEvent.setup();
    renderWithOptionalPreferredSsn(vi.fn(), { format: '^A-\\d+$', formatDescription: 'SSN must look like A-123' });

    // The sex comes before the identifier in the form; the identifier is the last field typed into.
    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByLabelText(/date of birth/i));
    await user.paste('1993-08-02');
    const ssnInput = await screen.findByRole('textbox', { name: /ssn/i });
    await user.type(ssnInput, 'B');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await findErrorNotification()).toBeInTheDocument();
    expect(ssnInput).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(within(demographicsSection).getAllByRole('radio')[0]).toHaveFocus());
  });

  it('moves focus to an empty date of birth before a later invalid field after a failed submit', async () => {
    const user = userEvent.setup();
    renderWithOptionalPreferredSsn(vi.fn(), { format: '^A-\\d+$', formatDescription: 'SSN must look like A-123' });

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));
    const ssnInput = await screen.findByRole('textbox', { name: /ssn/i });
    await user.type(ssnInput, 'B');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Birthday is required')).toBeInTheDocument();
    expect(ssnInput).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(within(demographicsSection).getByLabelText(/date of birth/i)).toHaveFocus());
  });

  // The framework mock renders the date picker as one text input. These tests render the real picker, with its date
  // segments and the hidden input that carries its native `required` check.
  describe('with the real date picker', () => {
    const mockDatePicker = vi.mocked(OpenmrsDatePicker);
    const mockDatePickerImplementation = mockDatePicker.getMockImplementation();

    /** Gives the registration form its config and the date picker its locale config. */
    const mockConfigs = (registrationConfig: RegistrationConfig) =>
      mockUseConfig.mockImplementation(((options?: { externalModuleName?: string }) =>
        options?.externalModuleName === '@openmrs/esm-styleguide'
          ? { preferredDateLocale: { en: 'en-GB' } }
          : registrationConfig) as typeof useConfig);

    beforeAll(async () => {
      window.i18next = { ...window.i18next, language: 'en' } as typeof window.i18next;
      const { OpenmrsDatePicker: RealOpenmrsDatePicker } = await import('@openmrs/esm-styleguide/src/public');
      mockDatePicker.mockImplementation((props) => <RealOpenmrsDatePicker {...props} />);
    });

    afterAll(() => {
      mockDatePicker.mockImplementation(mockDatePickerImplementation);
    });

    it('moves focus from an empty date of birth to an earlier invalid sex after a failed submit', async () => {
      const user = userEvent.setup();
      mockConfigs({ ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema), ...mockOpenmrsConfig });
      renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
        ...mockResourcesContextValue,
      });

      // The date picker focuses its own first segment on the `invalid` event; the form must move the focus up.
      const demographicsSection = await screen.findByLabelText('Demographics Section');
      await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
      await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      expect(await screen.findByText('Birthday is required')).toBeInTheDocument();
      expect(screen.getByText('Gender is required')).toBeInTheDocument();
      await waitFor(() => expect(within(demographicsSection).getAllByRole('radio')[0]).toHaveFocus());
    });

    it('shows the notification and blocks the save for an empty required date attribute', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
      mockConfigs({
        ...defaultConfig,
        ...mockOpenmrsConfig,
        sectionDefinitions: [
          { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'arrival date'] },
        ],
        fieldDefinitions: [
          {
            id: 'arrival date',
            type: 'person attribute',
            label: 'Arrival date',
            uuid: 'arrival-date-uuid',
            placeholder: '',
            validation: { required: true, matches: null },
            answerConceptSetUuid: null,
            customConceptAnswers: [],
          },
        ],
      } as RegistrationConfig);
      renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
        ...mockResourcesContextValue,
      });

      act(() => personAttributeTypeGate.release());
      const demographicsSection = await screen.findByLabelText('Demographics Section');
      await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
      await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
      await user.click(within(demographicsSection).getByRole('radio', { name: /^male$/i }));
      const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
      await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
      await user.type(within(demographicsSection).getByLabelText(/estimated age in years/i), '30');
      await within(demographicsSection).findByRole('spinbutton', { name: /day.*arrival date/i });
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      expect(await findErrorNotification()).toHaveTextContent('Patient not registered');
      expect(mockSavePatientForm).not.toHaveBeenCalled();
    });
  });

  it('moves focus to the first invalid field again on a second failed submit', async () => {
    const user = userEvent.setup();

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    await user.type(within(demographicsSection).getByLabelText(/first/i), 'Paul');
    await user.type(within(demographicsSection).getByLabelText(/family/i), 'Gaihre');
    await user.click(within(demographicsSection).getByLabelText(/date of birth/i));
    await user.paste('1993-08-02');
    const registerButton = screen.getByRole('button', { name: /register patient/i });
    await user.click(registerButton);
    const firstRadio = within(demographicsSection).getAllByRole('radio')[0];
    await waitFor(() => expect(firstRadio).toHaveFocus());

    // The click moves the focus to the button, so only a second focus pass brings it back to the radio.
    await user.click(registerButton);

    await waitFor(() => expect(firstRadio).toHaveFocus());
  });

  it('shows the error of an empty field after blur without typing', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={vi.fn()} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    const givenNameInput = await screen.findByLabelText(/first name/i);
    await user.click(givenNameInput);
    await user.tab();

    await waitFor(() => expect(givenNameInput).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Given name is required')).toBeInTheDocument();
  });

  it('shows the name errors at once after the name-known toggle goes back to yes', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={vi.fn()} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    const [nameKnownToggle] = within(demographicsSection).getAllByRole('tablist');
    await user.click(within(nameKnownToggle).getByRole('tab', { name: 'No' }));
    await user.click(within(nameKnownToggle).getByRole('tab', { name: 'Yes' }));

    expect(await screen.findByText('Given name is required')).toBeInTheDocument();
    expect(screen.getByText('Family name is required')).toBeInTheDocument();
  });

  it('marks the birthdate invalid at once after the birthdate-known toggle goes back to yes', async () => {
    const user = userEvent.setup();

    renderWithContext(
      <PatientRegistration savePatientForm={vi.fn()} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    const demographicsSection = await screen.findByLabelText('Demographics Section');
    const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
    await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
    await user.type(within(demographicsSection).getByLabelText(/estimated age in years/i), '30');
    await user.tab();
    await user.click(within(dobToggle).getByRole('tab', { name: 'Yes' }));

    await waitFor(() => expect(within(demographicsSection).getByLabelText(/date of birth/i)).toBeInTheDocument());
    expect(await screen.findByText('Birthday is required')).toBeInTheDocument();
  });

  describe('Unsaved-changes prompt', () => {
    it('does not open when focusing and leaving fields or date pickers without changing values', async () => {
      const user = userEvent.setup();

      renderWithContext(
        <PatientRegistration savePatientForm={vi.fn()} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );

      const givenNameInput = await screen.findByLabelText(/first name/i);
      await user.click(givenNameInput);
      await user.tab();

      const datePickerProps = vi.mocked(OpenmrsDatePicker).mock.lastCall?.[0];
      expect(datePickerProps?.onBlur).toEqual(expect.any(Function));
      act(() => {
        datePickerProps.onBlur({} as React.FocusEvent<HTMLInputElement>);
      });

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('does not open when a default identifier is added on load', async () => {
      const user = userEvent.setup();
      renderWithOptionalPreferredSsn();

      await screen.findByRole('textbox', { name: /ssn/i });
      await user.click(screen.getByLabelText(/first name/i));
      await user.tab();

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    const renderWithNicknameAttribute = () => {
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
        ...mockOpenmrsConfig,
        sections: ['demographics'],
        sectionDefinitions: [
          { id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'nickname'] },
        ],
        fieldDefinitions: [
          {
            id: 'nickname',
            type: 'person attribute',
            label: 'Nickname',
            uuid: 'nickname-uuid',
            placeholder: '',
            validation: { required: false, matches: null },
            answerConceptSetUuid: null,
            customConceptAnswers: [],
          },
        ],
      } as RegistrationConfig);

      renderWithContext(
        <PatientRegistration savePatientForm={vi.fn()} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );
      act(() => personAttributeTypeGate.release());
    };

    it('does not open when a person attribute field is focused and left without a value', async () => {
      const user = userEvent.setup();
      renderWithNicknameAttribute();

      await user.click(await screen.findByRole('textbox', { name: /nickname/i }));
      await user.tab();

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('does not open when a person attribute field that started empty is filled in and cleared', async () => {
      const user = userEvent.setup();
      renderWithNicknameAttribute();

      const nicknameInput = await screen.findByRole('textbox', { name: /nickname/i });
      await user.type(nicknameInput, 'Bob');
      await user.clear(nicknameInput);
      await user.tab();

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('does not open when the birthdate is switched to estimated and back without entering a value', async () => {
      const user = userEvent.setup();

      renderWithContext(
        <PatientRegistration savePatientForm={vi.fn()} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );

      const demographicsSection = await screen.findByLabelText('Demographics Section');
      const dobToggle = within(demographicsSection).getAllByRole('tablist')[1];
      await user.click(within(dobToggle).getByRole('tab', { name: 'No' }));
      await user.click(within(dobToggle).getByRole('tab', { name: 'Yes' }));

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('does not open when the name is marked unknown and then known again', async () => {
      const user = userEvent.setup();

      renderWithContext(
        <PatientRegistration savePatientForm={vi.fn()} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );

      const demographicsSection = await screen.findByLabelText('Demographics Section');
      const nameKnownToggle = within(demographicsSection).getAllByRole('tablist')[0];
      await user.click(within(nameKnownToggle).getByRole('tab', { name: 'No' }));
      await user.click(within(nameKnownToggle).getByRole('tab', { name: 'Yes' }));

      const cancelNavigation = navigateAway();
      expect(cancelNavigation).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('opens when a field value changes and disarms if the change is reverted', async () => {
      const user = userEvent.setup();

      renderWithContext(
        <PatientRegistration savePatientForm={vi.fn()} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );

      const givenNameInput = await screen.findByLabelText(/first name/i);
      await user.type(givenNameInput, 'John');

      const firstCancel = navigateAway();
      expect(firstCancel).toHaveBeenCalledTimes(1);
      expect(mockShowModal).toHaveBeenCalledWith('cancel-patient-edit-modal', expect.anything(), expect.anything());

      // Run BeforeSavePrompt's onClose callback so its internal modal-open guard resets before the second navigation.
      const onClose = mockShowModal.mock.calls[0][2];
      act(() => {
        onClose?.();
      });

      mockShowModal.mockClear();
      await user.clear(givenNameInput);

      const secondCancel = navigateAway();
      expect(secondCancel).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });
  });

  it('re-enables the submit button after a successful save', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn<SavePatientForm>().mockResolvedValue(undefined);

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await fillRequiredFields();
    const registerButton = screen.getByRole('button', { name: /register patient/i });
    await user.click(registerButton);

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: /register patient/i })).toBeEnabled());
  });
});

interface RequiredFieldCase {
  name: string;
  /** The error text and the start of the field label. */
  label: string;
  fieldDefinition?: Record<string, unknown>;
  addressTemplateRequiredElements?: Array<string>;
  findControl(): Promise<HTMLElement>;
  fill(user: ReturnType<typeof userEvent.setup>, control: HTMLElement): Promise<void>;
}

const fieldDefinitionDefaults = {
  placeholder: '',
  answerConceptSetUuid: null,
  customConceptAnswers: [],
  showHeading: false,
};

const requiredFieldCases: Array<RequiredFieldCase> = [
  {
    name: 'text person attribute',
    label: 'Nickname',
    fieldDefinition: { id: 'nickname', type: 'person attribute', label: 'Nickname', uuid: 'nickname-uuid' },
    findControl: () => screen.findByRole('textbox', { name: /^nickname/i }),
    fill: (user, control) => user.type(control, 'Nick'),
  },
  {
    name: 'coded person attribute',
    label: 'Civil status',
    fieldDefinition: {
      id: 'civil status',
      type: 'person attribute',
      label: 'Civil status',
      uuid: 'civil-status-uuid',
      answerConceptSetUuid: 'other-countries-uuid',
    },
    findControl: () => screen.findByRole('combobox', { name: /^civil status/i }),
    fill: (user, control) => user.selectOptions(control, 'ke'),
  },
  {
    name: 'location person attribute',
    label: 'Health center',
    fieldDefinition: {
      id: 'health center',
      type: 'person attribute',
      label: 'Health center',
      uuid: 'health-center-uuid',
    },
    findControl: () => screen.findByRole('combobox', { name: /^health center/i }),
    fill: async (user, control) => {
      await user.click(control);
      await user.click(await screen.findByRole('option', { name: 'Clinic' }));
    },
  },
  {
    name: 'date person attribute',
    label: 'Visit day',
    fieldDefinition: { id: 'visit day', type: 'person attribute', label: 'Visit day', uuid: 'date-attribute-uuid' },
    findControl: () => screen.findByLabelText(/^visit day/i),
    fill: async (user, control) => {
      // The mocked date picker reformats each keystroke, so the date is pasted as one change
      await user.click(control);
      await user.paste('2020-01-01');
    },
  },
  {
    name: 'text obs',
    label: 'Chief Complaint',
    fieldDefinition: { id: 'chief complaint', type: 'obs', label: null, uuid: 'chief-complaint-uuid' },
    findControl: () => screen.findByRole('textbox', { name: /^chief complaint/i }),
    fill: (user, control) => user.type(control, 'Cough'),
  },
  {
    name: 'numeric obs',
    label: 'Weight (kg)',
    fieldDefinition: { id: 'weight', type: 'obs', label: null, uuid: 'weight-uuid' },
    findControl: () => screen.findByRole('spinbutton', { name: /^weight/i }),
    fill: (user, control) => user.type(control, '60'),
  },
  {
    name: 'coded obs',
    label: 'Nationality',
    fieldDefinition: { id: 'nationality', type: 'obs', label: null, uuid: 'nationality-uuid' },
    findControl: () => screen.findByRole('combobox', { name: /^nationality/i }),
    fill: (user, control) => user.selectOptions(control, 'usa'),
  },
  {
    name: 'date obs',
    label: 'Vaccination Date',
    fieldDefinition: { id: 'vaccination date', type: 'obs', label: null, uuid: 'vaccination-date-uuid' },
    findControl: () => screen.findByLabelText(/^vaccination date/i),
    fill: async (user, control) => {
      // The mocked date picker reformats each keystroke, so the date is pasted as one change
      await user.click(control);
      await user.paste('2020-01-01');
    },
  },
  {
    name: 'custom address field',
    label: 'Landmark',
    fieldDefinition: { id: 'landmark', type: 'address', label: 'Landmark', uuid: '' },
    findControl: () => screen.findByRole('textbox', { name: /^landmark/i }),
    fill: (user, control) => user.type(control, 'Near the market'),
  },
  {
    name: 'address template field',
    label: 'Village',
    addressTemplateRequiredElements: ['cityVillage'],
    findControl: () => screen.findByRole('textbox', { name: /^village/i }),
    fill: (user, control) => user.type(control, 'Kigali'),
  },
];

describe('Required fields from the config', () => {
  const renderWithField = (fieldCase: RequiredFieldCase, required: boolean, savePatientForm: SavePatientForm) => {
    const defaultConfig = getDefaultsFromConfigSchema<RegistrationConfig>(esmPatientRegistrationSchema);
    const { fieldDefinition } = fieldCase;
    mockUseConfig.mockReturnValue({
      ...defaultConfig,
      ...mockOpenmrsConfig,
      sectionDefinitions: [
        {
          id: 'demographics',
          name: 'Demographics',
          fields: ['name', 'gender', 'dob', ...(fieldDefinition ? [fieldDefinition.id as string] : [])],
        },
        { id: 'contact', name: 'Contact Info', fields: ['address'] },
      ],
      fieldDefinitions: fieldDefinition
        ? [{ ...fieldDefinitionDefaults, ...fieldDefinition, validation: { required, matches: null } }]
        : [],
      fieldConfigurations: {
        ...defaultConfig.fieldConfigurations,
        ...mockOpenmrsConfig.fieldConfigurations,
        address: { useAddressHierarchy: { enabled: false, useQuickSearch: false, searchAddressByLevel: false } },
      },
      registrationObs: { ...mockOpenmrsConfig.registrationObs, encounterTypeUuid: 'reg-enc-uuid' },
    } as RegistrationConfig);
    const requiredElements = required ? fieldCase.addressTemplateRequiredElements : undefined;
    renderWithContext(<PatientRegistration savePatientForm={savePatientForm} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      addressTemplate: { ...mockedAddressTemplate, requiredElements } as AddressTemplate,
    });
    act(() => personAttributeTypeGate.release());
  };

  beforeEach(() => {
    personAttributeTypeGate.reset();
  });

  test.each(requiredFieldCases)(
    'blocks the save and shows an inline error while the required $name is empty',
    async (fieldCase) => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithField(fieldCase, true, mockSavePatientForm);

      const control = await fieldCase.findControl();
      await fillRequiredFields();
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      expect(await screen.findByText(`${fieldCase.label} is required`)).toBeInTheDocument();
      expect(await findErrorNotification()).toBeInTheDocument();
      expect(mockSavePatientForm).not.toHaveBeenCalled();

      await fieldCase.fill(user, control);
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
      expect(screen.queryByText(`${fieldCase.label} is required`)).not.toBeInTheDocument();
    },
  );

  test.each(requiredFieldCases)('saves while the optional $name is empty', async (fieldCase) => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    renderWithField(fieldCase, false, mockSavePatientForm);

    await fieldCase.findControl();
    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    expect(screen.queryByText(`${fieldCase.label} is required`)).not.toBeInTheDocument();
  });

  it('moves focus to an empty required field after a failed submit', async () => {
    const user = userEvent.setup();
    renderWithField(requiredFieldCases[0], true, vi.fn());

    const control = await requiredFieldCases[0].findControl();
    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    await waitFor(() => expect(control).toHaveFocus());
  });

  it('moves focus to an empty required location attribute after a failed submit', async () => {
    const user = userEvent.setup();
    renderWithField(requiredFieldCases[2], true, vi.fn());

    const control = await requiredFieldCases[2].findControl();
    await fillRequiredFields();
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Health center is required')).toBeInTheDocument();
    await waitFor(() => expect(control).toHaveFocus());
  });

  it('blocks the save while a date obs that does not allow past dates holds a past date', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    const fieldCase = requiredFieldCases[7];
    renderWithField(
      { ...fieldCase, fieldDefinition: { ...fieldCase.fieldDefinition, allowPastDates: false } },
      false,
      mockSavePatientForm,
    );

    const control = await fieldCase.findControl();
    await fillRequiredFields();
    await user.click(control);
    await user.paste('2020-01-01');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Vaccination Date cannot be in the past')).toBeInTheDocument();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('blocks the save while a date attribute that does not allow future dates holds a future date', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    const fieldCase = requiredFieldCases[3];
    renderWithField(
      { ...fieldCase, fieldDefinition: { ...fieldCase.fieldDefinition, allowFutureDates: false } },
      false,
      mockSavePatientForm,
    );

    const control = await fieldCase.findControl();
    await fillRequiredFields();
    await user.click(control);
    await user.paste('2999-01-01');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Visit day cannot be in the future')).toBeInTheDocument();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('blocks the save while a date obs holds a date before the date picker minimum', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    const fieldCase = requiredFieldCases[7];
    renderWithField(fieldCase, false, mockSavePatientForm);

    const control = await fieldCase.findControl();
    await fillRequiredFields();
    await user.click(control);
    await user.paste('1700-01-01');
    await user.click(screen.getByRole('button', { name: /register patient/i }));

    expect(await screen.findByText('Vaccination Date cannot be before 1793')).toBeInTheDocument();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  describe('a numeric obs whose concept sets allowDecimal', () => {
    const mockUseConcept = vi.mocked(useConcept);
    const defaultUseConcept = mockUseConcept.getMockImplementation();
    const numericObsCase = requiredFieldCases.find(({ name }) => name === 'numeric obs');

    const renderWithAllowDecimal = (allowDecimal: boolean, savePatientForm: SavePatientForm) => {
      mockUseConcept.mockImplementation((uuid: string) => {
        const result = defaultUseConcept(uuid);
        return uuid === 'weight-uuid' ? { ...result, data: { ...result.data, allowDecimal } } : result;
      });
      renderWithField(numericObsCase, false, savePatientForm);
    };

    afterEach(() => {
      mockUseConcept.mockImplementation(defaultUseConcept);
    });

    it('blocks the save and shows an inline error for a decimal when the concept does not allow decimals', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithAllowDecimal(false, mockSavePatientForm);

      const control = await numericObsCase.findControl();
      await fillRequiredFields();
      await user.type(control, '70.5');
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      expect(await screen.findByText('Weight (kg) must be a whole number')).toBeInTheDocument();
      expect(await findErrorNotification()).toBeInTheDocument();
      expect(mockSavePatientForm).not.toHaveBeenCalled();
    });

    it('saves a whole number when the concept does not allow decimals', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithAllowDecimal(false, mockSavePatientForm);

      const control = await numericObsCase.findControl();
      await fillRequiredFields();
      await user.type(control, '70');
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
      expect(mockSavePatientForm.mock.calls[0][1].obs['weight-uuid']).toBe(70);
      expect(screen.queryByText('Weight (kg) must be a whole number')).not.toBeInTheDocument();
    });

    it('saves a decimal when the concept allows decimals', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithAllowDecimal(true, mockSavePatientForm);

      const control = await numericObsCase.findControl();
      await fillRequiredFields();
      await user.type(control, '70.5');
      await user.click(screen.getByRole('button', { name: /register patient/i }));

      await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
      expect(mockSavePatientForm.mock.calls[0][1].obs['weight-uuid']).toBe(70.5);
      expect(screen.queryByText('Weight (kg) must be a whole number')).not.toBeInTheDocument();
    });
  });
});

describe('Updating an existing patient record', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
    });
    mockUsePatient.mockImplementation(() => {
      return {
        error: null,
        isLoading: false,
        patient: mockPatient,
        patientUuid: mockPatient.id,
      };
    });
    mockSavePatient.mockResolvedValue({ data: { uuid: 'new-pt-uuid' }, ok: true } as any);
    mockUseParams.mockReturnValue({ patientUuid: mockPatient.id });

    mockUseInitialFormValues.mockReturnValue([
      {
        additionalFamilyName: '',
        additionalGivenName: '',
        additionalMiddleName: '',
        addNameInLocalLanguage: false,
        address: {},
        birthdate: mockPatient.birthDate,
        birthdateEstimated: false,
        deathCause: '',
        deathDate: undefined,
        deathTime: undefined,
        deathTimeFormat: 'AM',
        familyName: mockPatient.name[0].family,
        gender: mockPatient.gender,
        givenName: mockPatient.name[0].given[0],
        identifiers: {
          openMrsId: {
            autoGeneration: false,
            identifierName: 'OpenMRS ID',
            identifierTypeUuid: '05a29f94-c0ed-11e2-94be-8c13b969e334',
            identifierUuid: '1f0ad7a1-430f-4397-b571-59ea654a52db',
            identifierValue: '100GEJ',
            initialValue: '100GEJ',
            preferred: true,
            required: true,
            selectedSource: null,
          },
          idCard: {
            autoGeneration: false,
            identifierName: 'ID Card',
            identifierTypeUuid: 'b4143563-16cd-4439-b288-f83d61670fc8',
            identifierUuid: '346d09b1-8509-43c6-9697-3b4d1ce06ad6',
            identifierValue: '1234567890',
            initialValue: '1234567890',
            preferred: false,
            required: false,
            selectedSource: null,
          },
        },
        isDead: false,
        middleName: '',
        monthsEstimated: 0,
        nonCodedCauseOfDeath: '',
        patientUuid: mockPatient.id,
        relationships: [],
        telephoneNumber: '',
        yearsEstimated: 0,
      } as FormValues,
      vi.fn(),
    ]);
  });

  it('edits patient demographics', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /edit patient details/i });

    expect(screen.queryByRole('button', { name: /register patient/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /update patient/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();

    expect(screen.getByLabelText(/first name/i)).toHaveValue(mockPatient.name[0].given[0]);
    expect(screen.getByLabelText(/family name/i)).toHaveValue(mockPatient.name[0].family);
    expect(
      screen.getByRole('radio', {
        name: /^male$/i,
      }),
    ).toBeChecked();
    expect(
      screen.getByRole('radio', {
        name: /^female$/i,
      }),
    ).not.toBeChecked();
    expect(screen.getAllByRole('tab', { name: /yes/i })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /update patient/i }));

    expect(mockSavePatientForm).toHaveBeenCalledWith(
      false,
      {
        addNameInLocalLanguage: false,
        additionalFamilyName: '',
        additionalGivenName: '',
        additionalMiddleName: '',
        address: {
          country: 'កម្ពុជា (Cambodia)',
        },
        birthdate: '1972-04-04',
        birthdateEstimated: false,
        deathCause: '',
        nonCodedCauseOfDeath: '',
        deathDate: undefined,
        deathTime: undefined,
        deathTimeFormat: 'AM',
        familyName: 'Wilson',
        gender: 'male',
        givenName: 'John',
        identifiers: {
          idCard: {
            autoGeneration: false,
            identifierName: 'ID Card',
            identifierTypeUuid: 'b4143563-16cd-4439-b288-f83d61670fc8',
            identifierUuid: '346d09b1-8509-43c6-9697-3b4d1ce06ad6',
            identifierValue: '1234567890',
            initialValue: '1234567890',
            preferred: false,
            required: false,
            selectedSource: null,
          },
          openMrsId: {
            autoGeneration: false,
            identifierName: 'OpenMRS ID',
            identifierTypeUuid: '05a29f94-c0ed-11e2-94be-8c13b969e334',
            identifierUuid: '1f0ad7a1-430f-4397-b571-59ea654a52db',
            identifierValue: '100GEJ',
            initialValue: '100GEJ',
            preferred: true,
            required: true,
            selectedSource: null,
          },
        },
        isDead: false,
        middleName: '',
        monthsEstimated: 0,
        patientUuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
        relationships: [],
        telephoneNumber: '',
        unidentifiedPatient: undefined,
        yearsEstimated: 0,
      },
      expect.anything(),
      null,
      undefined,
      expect.anything(),
      expect.anything(),
      expect.anything(),
      { patientSaved: false, generatedIdentifiers: {}, addedIdentifiers: {} },
    );
  });

  it('shows the field errors from a failed update', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn().mockRejectedValue({
      status: 400,
      responseBody: {
        error: {
          message: 'Invalid Submission',
          globalErrors: [],
          fieldErrors: {
            'names[0].givenName': [
              { code: 'Patient.names.required.given.family', message: 'You must define the Given Name' },
            ],
          },
        },
      },
    });

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /edit patient details/i });
    await user.click(screen.getByRole('button', { name: /update patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    const errorSnackbars = mockShowSnackbar.mock.calls
      .map(([snackbar]) => snackbar)
      .filter(({ kind }) => kind === 'error');
    expect(errorSnackbars).toEqual([
      expect.objectContaining({ title: 'Patient Details Update Failed', subtitle: 'You must define the Given Name' }),
    ]);
  });

  it('keeps a loaded person attribute without a value, so the save deletes it', async () => {
    // A concept attribute whose concept no longer exists loads with a `null` value, which becomes `undefined`.
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    mockUseInitialFormValues.mockReturnValue([
      { ...patientValues, attributes: { 'missing-concept-attribute-type-uuid': undefined } },
      vi.fn(),
    ]);

    renderWithContext(
      <PatientRegistration savePatientForm={mockSavePatientForm} />,
      ResourcesContextProvider,
      mockResourcesContextValue,
    );

    await screen.findByRole('heading', { name: /edit patient details/i });
    await user.click(screen.getByRole('button', { name: /update patient/i }));

    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    const savedAttributes = mockSavePatientForm.mock.calls[0][1].attributes;
    expect(Object.keys(savedAttributes)).toEqual(['missing-concept-attribute-type-uuid']);
  });

  describe('a saved coded obs answer that is no longer in the answers', () => {
    const renderWithSavedAnswer = (required: boolean, mockSavePatientForm: ReturnType<typeof vi.fn>) => {
      const config = JSON.parse(JSON.stringify(configWithObs));
      config.fieldDefinitions = config.fieldDefinitions.filter(({ id }) => id === 'nationality');
      config.fieldDefinitions[0].validation.required = required;
      config.sectionDefinitions = config.sectionDefinitions.map((section) =>
        section.id === 'custom' ? { ...section, fields: ['nationality'] } : section,
      );
      mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema), ...config });
      const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
      mockUseInitialFormValues.mockReturnValue([
        { ...patientValues, obs: { 'nationality-uuid': 'removed-answer' } } as FormValues,
        vi.fn(),
      ]);

      renderWithContext(
        <PatientRegistration savePatientForm={mockSavePatientForm} />,
        ResourcesContextProvider,
        mockResourcesContextValue,
      );
    };

    it('blocks the save and shows an inline error when the field is required', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithSavedAnswer(true, mockSavePatientForm);

      const select = await screen.findByRole('combobox', { name: 'Nationality' });
      expect(select).toHaveValue('');
      await user.click(screen.getByRole('button', { name: /update patient/i }));

      expect(await screen.findByText('Nationality is required')).toBeInTheDocument();
      expect(mockSavePatientForm).not.toHaveBeenCalled();
    });

    it('does not open the unsaved-changes prompt', async () => {
      renderWithSavedAnswer(false, vi.fn());

      expect(await screen.findByRole('combobox', { name: 'Nationality' })).toHaveValue('');
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(navigateAway()).not.toHaveBeenCalled();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('saves the saved answer when the field is optional', async () => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn();
      renderWithSavedAnswer(false, mockSavePatientForm);

      const select = await screen.findByRole('combobox', { name: 'Nationality' });
      expect(select).toHaveValue('');
      await user.click(screen.getByRole('button', { name: /update patient/i }));

      await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
      expect(mockSavePatientForm.mock.calls[0][1].obs).toEqual({ 'nationality-uuid': 'removed-answer' });
    });
  });

  it('opens the unsaved-changes prompt after a saved identifier is deleted', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
      sectionDefinitions: [{ id: 'demographics', name: 'Demographics', fields: ['name', 'gender', 'dob', 'id'] }],
    });

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      identifierTypes: [
        {
          name: 'ID Card',
          fieldName: 'idCard',
          required: false,
          uuid: 'b4143563-16cd-4439-b288-f83d61670fc8',
          format: null,
          isPrimary: true,
          identifierSources: [],
          autoGenerationSource: null,
          uniquenessBehavior: null,
        },
      ],
    });

    await screen.findByRole('heading', { name: /edit patient details/i });
    mockShowModal.mockReturnValueOnce(vi.fn());
    await user.click(screen.getByRole('button', { name: /delete/i }));
    const { deleteIdentifier } = mockShowModal.mock.lastCall[1];
    act(() => deleteIdentifier(true));
    mockShowModal.mockClear();

    navigateAway();
    expect(mockShowModal).toHaveBeenCalledWith('cancel-patient-edit-modal', expect.anything(), expect.anything());
  });

  it('does not open the unsaved-changes prompt after a saved relationship is deleted and restored', async () => {
    const user = userEvent.setup();
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    const savedRelationship = {
      relatedPersonName: 'Jane Doe',
      relatedPersonUuid: 'jane-doe-uuid',
      relation: 'Sibling',
      relationshipType: 'sibling-uuid/aIsToB',
      initialrelationshipTypeValue: 'sibling-uuid/aIsToB',
      uuid: 'relationship-uuid',
    };
    mockUseInitialFormValues.mockReturnValue([{ ...patientValues, relationships: [savedRelationship] }, vi.fn()]);
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      ...mockOpenmrsConfig,
      sections: ['demographics', 'relationships'],
    });

    renderWithContext(<PatientRegistration savePatientForm={vi.fn()} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
      relationshipTypes: {
        results: [{ uuid: 'sibling-uuid', displayAIsToB: 'Sibling', displayBIsToA: 'Sibling' }],
      },
    });

    await screen.findByRole('heading', { name: /edit patient details/i });
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(await screen.findByRole('button', { name: /undo/i }));

    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();
  });

  it('does not open the unsaved-changes prompt for a patient without a middle name', async () => {
    const { useInitialFormValues: actualUseInitialFormValues } = await vi.importActual<{
      useInitialFormValues: typeof useInitialFormValues;
    }>('./patient-registration-hooks');
    mockUseInitialFormValues.mockImplementation(actualUseInitialFormValues);
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(esmPatientRegistrationSchema));
    const patientWithoutMiddleName = {
      ...mockPatient,
      name: [{ ...mockPatient.name[0], given: [mockPatient.name[0].given[0]] }],
    };
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patient: patientWithoutMiddleName,
      patientUuid: mockPatient.id,
    });

    render(
      <ResourcesContextProvider value={mockResourcesContextValue}>
        <PatientRegistration savePatientForm={vi.fn()} />
      </ResourcesContextProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText(/first name/i)).toHaveValue(mockPatient.name[0].given[0]));

    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();
  });

  it('keeps a saved address value when the address template loads after the patient', async () => {
    const user = userEvent.setup();
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    mockUseInitialFormValues.mockReturnValue([{ ...patientValues, address: { country: 'Kenya' } }, vi.fn()]);
    const mockSavePatientForm = vi.fn();
    const renderForm = (addressTemplate: AddressTemplate) => (
      <ResourcesContextProvider value={{ ...mockResourcesContextValue, addressTemplate }}>
        <PatientRegistration savePatientForm={mockSavePatientForm} />
      </ResourcesContextProvider>
    );
    const { rerender } = render(renderForm({} as AddressTemplate));
    await screen.findByRole('heading', { name: /edit patient details/i });

    rerender(renderForm(mockedAddressTemplate as AddressTemplate));

    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /update patient/i }));
    await waitFor(() => expect(mockSavePatientForm).toHaveBeenCalled());
    expect(mockSavePatientForm.mock.calls[0][1].address).toEqual({ country: 'Kenya' });
  });

  it('does not open the unsaved-changes prompt when the address template loads together with the patient', async () => {
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    const valuesBeforeLoad = { ...patientValues, givenName: '', familyName: '', address: {} };
    const valuesAfterLoad = { ...patientValues, address: { country: 'Kenya' } };
    let isPatientLoaded = false;
    mockUseInitialFormValues.mockImplementation(() => [isPatientLoaded ? valuesAfterLoad : valuesBeforeLoad, vi.fn()]);
    const renderForm = (addressTemplate: AddressTemplate) => (
      <ResourcesContextProvider value={{ ...mockResourcesContextValue, addressTemplate }}>
        <PatientRegistration savePatientForm={vi.fn()} />
      </ResourcesContextProvider>
    );
    const { rerender } = render(renderForm({} as AddressTemplate));
    await screen.findByRole('heading', { name: /edit patient details/i });

    // The template has a default for a field the patient has no saved value for.
    isPatientLoaded = true;
    rerender(
      renderForm({
        ...mockedAddressTemplate,
        elementDefaults: { cityVillage: 'Default City' },
      } as AddressTemplate),
    );
    await waitFor(() => expect(screen.getByLabelText(/first name/i)).toHaveValue(mockPatient.name[0].given[0]));

    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();
  });

  it('resets values and touched state when initial values change', async () => {
    const user = userEvent.setup();
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    const emptyValues = { ...patientValues, givenName: '', familyName: '', gender: '', birthdate: '', identifiers: {} };
    let patientLoaded = false;
    mockUsePatient.mockImplementation(() => ({
      error: null,
      isLoading: !patientLoaded,
      patient: patientLoaded ? mockPatient : undefined,
      patientUuid: mockPatient.id,
    }));
    mockUseInitialFormValues.mockImplementation((patient) => [patient ? patientValues : emptyValues, vi.fn()]);
    const renderForm = () => (
      <ResourcesContextProvider value={mockResourcesContextValue}>
        <PatientRegistration savePatientForm={vi.fn()} />
      </ResourcesContextProvider>
    );
    const { rerender } = render(renderForm());

    await user.type(screen.getByLabelText(/first name/i), 'Typed before load');
    await user.tab();

    patientLoaded = true;
    rerender(renderForm());

    await waitFor(() => expect(screen.getByLabelText(/first name/i)).toHaveValue(mockPatient.name[0].given[0]));
    navigateAway();
    expect(mockShowModal).not.toHaveBeenCalled();
  });

  it('shows the update notification when an edit fails validation', async () => {
    const user = userEvent.setup();
    const mockSavePatientForm = vi.fn();

    renderWithContext(<PatientRegistration savePatientForm={mockSavePatientForm} />, ResourcesContextProvider, {
      ...mockResourcesContextValue,
    });

    const givenNameInput = await screen.findByLabelText(/first name/i);
    await waitFor(() => expect(givenNameInput).toHaveValue(mockPatient.name[0].given[0]));
    await user.clear(givenNameInput);
    await user.click(screen.getByRole('button', { name: /update patient/i }));

    expect(await findErrorNotification()).toHaveTextContent('Patient details not updated');
    expect(screen.getByText('Given name is required')).toBeInTheDocument();
    expect(mockSavePatientForm).not.toHaveBeenCalled();
  });

  it('keeps a cleared field empty and shows its error after the patient data loads', async () => {
    const user = userEvent.setup();
    const [patientValues] = mockUseInitialFormValues(mockPatient, mockPatient.id);
    const emptyValues = { ...patientValues, givenName: '', familyName: '', gender: '', birthdate: '', identifiers: {} };
    let patientLoaded = false;
    mockUsePatient.mockImplementation(() => ({
      error: null,
      isLoading: !patientLoaded,
      patient: patientLoaded ? mockPatient : undefined,
      patientUuid: mockPatient.id,
    }));
    mockUseInitialFormValues.mockImplementation((patient) => [patient ? patientValues : emptyValues, vi.fn()]);
    const renderForm = () => (
      <ResourcesContextProvider value={mockResourcesContextValue}>
        <PatientRegistration savePatientForm={vi.fn()} />
      </ResourcesContextProvider>
    );
    const { rerender } = render(renderForm());

    patientLoaded = true;
    rerender(renderForm());

    const givenNameInput = screen.getByLabelText(/first name/i);
    await waitFor(() => expect(givenNameInput).toHaveValue(mockPatient.name[0].given[0]));
    await user.clear(givenNameInput);
    await user.tab();

    expect(givenNameInput).toHaveValue('');
    expect(await screen.findByText('Given name is required')).toBeInTheDocument();
  });

  it.each(['another-patient-uuid', undefined])(
    'preserves retry state for the same patient and resets it when the route patient changes to %s',
    async (nextPatientUuid) => {
      const user = userEvent.setup();
      const mockSavePatientForm = vi.fn<SavePatientForm>().mockRejectedValue(new Error('Save failed'));
      const renderForm = () => (
        <ResourcesContextProvider value={mockResourcesContextValue}>
          <PatientRegistration savePatientForm={mockSavePatientForm} />
        </ResourcesContextProvider>
      );
      const { rerender } = render(renderForm());

      await user.click(screen.getByRole('button', { name: /update patient/i }));
      expect(mockSavePatientForm).toHaveBeenCalledOnce();
      const firstManager = mockSavePatientForm.mock.calls[0][8];
      firstManager.patientSaved = true;
      firstManager.generatedIdentifiers.openMrsId = { sourceUuid: 'source-uuid', identifier: '10001V' };
      firstManager.addedIdentifiers.openMrsId = '10001V';

      rerender(renderForm());
      await user.click(screen.getByRole('button', { name: /update patient/i }));
      expect(mockSavePatientForm).toHaveBeenCalledTimes(2);
      expect(mockSavePatientForm.mock.calls[1][8]).toBe(firstManager);
      expect(firstManager.addedIdentifiers.openMrsId).toBe('10001V');

      mockUseParams.mockReturnValue({ patientUuid: nextPatientUuid });
      rerender(renderForm());
      await user.click(screen.getByRole('button', { name: /update patient|register patient/i }));
      expect(mockSavePatientForm).toHaveBeenCalledTimes(3);
      const nextManager = mockSavePatientForm.mock.calls[2][8];
      expect(nextManager).not.toBe(firstManager);
      expect(nextManager).toEqual(new SavePatientTransactionManager());
    },
  );
});
