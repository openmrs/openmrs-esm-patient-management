import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { getDefaultsFromConfigSchema, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { mockSession } from '__mocks__';
import { esmPatientRegistrationSchema } from '../../../config-schema';
import { ResourcesContextProvider } from '../../../resources-context';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import { AddressComponent } from './address-field.component';
import { AddressField } from './custom-address-field.component';
import type { FieldDefinition, RegistrationConfig } from '../../../config-schema';
import type { Resources } from '../../../registration.resource';
import type { AddressTemplate, FormValues } from '../../patient-registration.types';
import type { createRegistrationResolver } from '../../registration-resolver';

// Counts the validation runs of the form
const resolverCalls = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../registration-resolver', async () => {
  const actual = await vi.importActual<{ createRegistrationResolver: typeof createRegistrationResolver }>(
    '../../registration-resolver',
  );
  return {
    ...actual,
    createRegistrationResolver: (...args: Parameters<typeof createRegistrationResolver>) => {
      const resolve = actual.createRegistrationResolver(...args);
      return (...resolverArgs: Parameters<typeof resolve>) => {
        resolverCalls.count++;
        return resolve(...resolverArgs);
      };
    },
  };
});

/** Runs `action` and checks that it validates the form exactly `count` times, with no later run. */
async function expectValidations(action: () => Promise<unknown>, count: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  const before = resolverCalls.count;
  await action();
  await waitFor(() => expect(resolverCalls.count - before).toBe(count));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(resolverCalls.count - before).toBe(count);
}

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const addressTemplate = {
  lines: [
    [
      { isToken: 'IS_ADDR_TOKEN', displayText: 'Country', codeName: 'country' },
      { isToken: 'IS_ADDR_TOKEN', displayText: 'State/Province', codeName: 'stateProvince' },
      { isToken: 'IS_ADDR_TOKEN', displayText: 'City/Village', codeName: 'cityVillage' },
    ],
  ],
  requiredElements: [],
} as unknown as AddressTemplate;

const hierarchy: Record<string, Array<string>> = {
  '': ['Kenya', 'Uganda'],
  Kenya: ['Nairobi', 'Mombasa'],
  'Kenya|Nairobi': ['Westlands', 'Kibera'],
};

const schemaConfig = {
  freeTextFieldConceptUuid: 'free-text-uuid',
  fieldConfigurations: {
    gender: [{ label: 'M', value: 'male' }],
    identifier: { allowPreferredSelection: false },
  },
} as unknown as RegistrationConfig;

function useAddressConfig(searchAddressByLevel: boolean) {
  mockUseConfig.mockReturnValue({
    ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
    fieldConfigurations: {
      address: { useAddressHierarchy: { enabled: true, useQuickSearch: true, searchAddressByLevel } },
    } as RegistrationConfig['fieldConfigurations'],
    fieldDefinitions: [],
  });
}

function renderAddress(address: FormValues['address'] = {}, template: AddressTemplate = addressTemplate) {
  const resources = {
    addressTemplate: template,
    currentSession: mockSession.data,
    identifierTypes: [],
    relationshipTypes: { results: [] },
  } as Resources;

  return renderWithRegistrationForm(
    <SWRConfig value={{ provider: () => new Map() }}>
      <ResourcesContextProvider value={resources}>
        <AddressComponent />
      </ResourcesContextProvider>
    </SWRConfig>,
    { initialValues: { address }, withValidation: true, config: schemaConfig },
  );
}

describe('Address fields: one validation per change', () => {
  beforeEach(() => {
    resolverCalls.count = 0;
    mockOpenmrsFetch.mockImplementation(((url: string) => {
      if (url.includes('getOrderedAddressHierarchyLevels')) {
        return Promise.resolve({
          data: ['country', 'stateProvince', 'cityVillage'].map((addressField) => ({ addressField })),
        });
      }
      if (url.includes('getChildAddressHierarchyEntries')) {
        const searchString = new URL(url, 'http://localhost/').searchParams.get('searchString') ?? '';
        return Promise.resolve({ data: (hierarchy[searchString] ?? []).map((name) => ({ name })) });
      }
      if (url.includes('getPossibleFullAddresses')) {
        return Promise.resolve({ data: [{ address: 'Kenya > Nairobi > Westlands' }] });
      }
      return Promise.resolve({ data: [] });
    }) as unknown as typeof openmrsFetch);
  });

  afterEach(() => {
    mockUseConfig.mockReset();
  });

  it('validates once when a character is typed in a hierarchy level that has dependent values', async () => {
    useAddressConfig(true);
    const user = userEvent.setup();
    const { getValues } = renderAddress({ country: 'Kenya', stateProvince: 'Nairobi', cityVillage: 'Westlands' });
    const country = await screen.findByLabelText('Country (optional)');

    await expectValidations(() => user.type(country, 'n'), 1);
    expect(getValues().address).toEqual({ country: 'Kenyan', stateProvince: '', cityVillage: '' });
  });

  it('validates once when a hierarchy entry that clears the dependent levels is picked', async () => {
    useAddressConfig(true);
    const user = userEvent.setup();
    // "a" matches both countries, so the list opens without a typed change that would clear the levels first.
    const { getValues } = renderAddress({ country: 'a', stateProvince: 'Nairobi' });
    await user.click(await screen.findByLabelText('Country (optional)'));
    await screen.findByText('Kenya');

    // The keyboard picks the entry without a blur, which validates on its own.
    await expectValidations(() => user.keyboard('{ArrowDown}{Enter}'), 1);
    expect(getValues().address).toEqual({ country: 'Kenya', stateProvince: '' });
  });

  it('validates once when a hierarchy level loses focus', async () => {
    useAddressConfig(true);
    const user = userEvent.setup();
    renderAddress();
    await user.click(await screen.findByLabelText('Country (optional)'));

    await expectValidations(() => user.tab(), 1);
  });

  it('validates once when an address search result fills the levels', async () => {
    useAddressConfig(false);
    const user = userEvent.setup();
    renderAddress();
    await user.type(await screen.findByRole('searchbox', { name: /search address/i }), 'Westl');
    const result = await screen.findByText('Kenya > Nairobi > Westlands');

    await expectValidations(() => user.click(result), 1);
  });

  it('validates once when a plain address input changes', async () => {
    useAddressConfig(false);
    const user = userEvent.setup();
    renderAddress();
    const city = await screen.findByLabelText('City/Village (optional)');

    await expectValidations(() => user.type(city, 'N'), 1);
  });

  it('validates once for all the address template defaults', async () => {
    useAddressConfig(false);
    const before = resolverCalls.count;
    const { getValues } = renderAddress({}, {
      ...addressTemplate,
      elementDefaults: { country: 'Kenya', stateProvince: 'Nairobi' },
    } as AddressTemplate);

    await waitFor(() => expect(getValues().address).toEqual({ country: 'Kenya', stateProvince: 'Nairobi' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(resolverCalls.count - before).toBe(1);
  });

  it('validates once when a custom address field changes', async () => {
    const user = userEvent.setup();
    const fieldDefinition = {
      id: 'landmark',
      type: 'address',
      label: 'Nearest landmark',
      uuid: 'landmark-uuid',
      showHeading: false,
    } as FieldDefinition;
    renderWithRegistrationForm(<AddressField fieldDefinition={fieldDefinition} />, {
      withValidation: true,
      config: schemaConfig,
    });

    await expectValidations(() => user.type(screen.getByRole('textbox', { name: /Nearest landmark/ }), 'N'), 1);
  });
});
