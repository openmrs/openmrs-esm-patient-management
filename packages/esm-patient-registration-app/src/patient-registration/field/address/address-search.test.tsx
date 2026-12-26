import React from 'react';
import { vi, describe, it, expect, test, beforeEach, type Mock } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { useAddressHierarchy, useOrderedAddressHierarchyLevels } from './address-hierarchy.resource';
import { type RegistrationConfig, esmPatientRegistrationSchema } from '../../../config-schema';
import { mockedAddressTemplate, mockedAddressOptions, mockedOrderedFields } from '__mocks__';
import { ResourcesContextProvider } from '../../../resources-context';
import { initialFormValues } from '../../patient-registration.component';
import { renderWithRegistrationForm } from '../../../test-utils/render-with-registration-form';
import AddressSearchComponent from './address-search.component';
import type { Resources } from '../../../registration.resource';
import type { FormValues } from '../../patient-registration.types';

const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);
const mockUseAddressHierarchy = vi.mocked(useAddressHierarchy);
const mockUseOrderedAddressHierarchyLevels = vi.mocked(useOrderedAddressHierarchyLevels);

vi.mock('./address-hierarchy.resource', async () => ({
  ...((await vi.importActual('./address-hierarchy.resource')) as object),
  useAddressHierarchy: vi.fn(),
  useOrderedAddressHierarchyLevels: vi.fn(),
}));

const allFields = mockedAddressTemplate.lines
  .flat()
  .filter((field) => field.isToken === 'IS_ADDR_TOKEN')
  .map(({ codeName, displayText }) => ({
    id: codeName,
    name: codeName,
    label: displayText,
  }));
const orderMap = Object.fromEntries(mockedOrderedFields.map((field, indx) => [field, indx]));
allFields.sort((existingField1, existingField2) => orderMap[existingField1.name] - orderMap[existingField2.name]);

/**
 * Helper to render AddressSearchComponent in a registration form for state-dependent tests.
 */
async function renderAddressSearchInForm(
  initialValues: Partial<FormValues> = {},
  addressTemplate = mockedAddressTemplate,
) {
  const defaultValues = {
    address: {},
    ...initialValues,
  };

  const mockResourcesContextValue = { addressTemplate } as unknown as Resources;

  return await renderWithRegistrationForm(
    <ResourcesContextProvider value={mockResourcesContextValue}>
      <AddressSearchComponent addressLayout={allFields} />
    </ResourcesContextProvider>,
    {
      initialValues: defaultValues,
      contextValues: { setFieldTouched: vi.fn().mockResolvedValue(undefined) },
    },
  );
}

describe('Testing address search bar', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(esmPatientRegistrationSchema),
      fieldConfigurations: {
        address: {
          useAddressHierarchy: {
            enabled: true,
            useQuickSearch: true,
            searchAddressByLevel: false,
          },
        },
      } as RegistrationConfig['fieldConfigurations'],
    });
    mockUseOrderedAddressHierarchyLevels.mockReturnValue({
      orderedFields: mockedOrderedFields,
      isLoadingFieldOrder: false,
      errorFetchingFieldOrder: null,
    });
  });

  it('renders the search bar', async () => {
    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    expect(searchbox).toBeInTheDocument();

    const ul = screen.queryByRole('list');
    expect(ul).not.toBeInTheDocument();
  });

  it('displays search results when user types a search term', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');

    await waitFor(() => {
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
    });
  });

  it('updates form values when user selects an address option', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    const { getValues } = await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');

    // Wait for results to appear
    await waitFor(() => {
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    // Find and click an address option
    const addressOptions = screen.getAllByRole('listitem');
    const firstOption = addressOptions[0];
    const addressText = firstOption.textContent || '';

    await user.click(firstOption);

    // Verify hierarchy fields were updated by their level index
    const addressValues = addressText.split(' > ');
    for (const { name } of allFields) {
      const levelIndex = mockedOrderedFields.indexOf(name);
      if (levelIndex !== -1) {
        await waitFor(() => {
          const formValues = getValues();
          expect(formValues.address[name]).toBe(addressValues[levelIndex] || '');
        });
      }
    }
  });

  it('overwrites remaining hierarchy levels with empty strings while keeping fields outside the hierarchy', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    const { getValues } = await renderAddressSearchInForm({
      address: Object.fromEntries(allFields.map(({ name }) => [name, `Old ${name}`])),
    });

    await user.type(screen.getByRole('searchbox', { name: /search address/i }), 'nea');

    const option = await screen.findByText('Cambodia > Banteay Meanchey > Mongkol Borei > Banteay Neang');
    await user.click(option);

    const selectedParts = ['Cambodia', 'Banteay Meanchey', 'Mongkol Borei', 'Banteay Neang'];
    await waitFor(() => {
      expect(getValues().address).toEqual(
        Object.fromEntries(
          allFields.map(({ name }) => {
            const levelIndex = mockedOrderedFields.indexOf(name);
            return [name, levelIndex === -1 ? `Old ${name}` : (selectedParts[levelIndex] ?? '')];
          }),
        ),
      );
    });
  });

  it('clears search results when user clicks outside the component', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');

    await waitFor(() => {
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    // Mock empty addresses when searchString is cleared
    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: null,
      isLoading: false,
    });

    // Click outside - component listens for mousedown events
    fireEvent.mouseDown(document.body);

    await waitFor(() => {
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });
  });

  it('clears search input when an address is selected', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i }) as HTMLInputElement;
    await user.type(searchbox, 'nea');

    await waitFor(() => {
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    const addressOptions = screen.getAllByRole('listitem');
    await user.click(addressOptions[0]);

    // Search input should be cleared
    await waitFor(() => {
      expect(searchbox.value).toBe('');
    });
  });

  it('shows a loading message while search results are being fetched', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: null,
      isLoading: true,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');

    expect(screen.getByText(/searching/i)).toBeInTheDocument();
  });

  it('shows an error message when the address search fails', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: new Error('Network error'),
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');

    expect(screen.getByText(/error fetching address results/i)).toBeInTheDocument();
  });

  it('shows a no results message when the search returns no matches', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nonexistent');

    expect(screen.getByText(/no matching addresses found/i)).toBeInTheDocument();
  });

  it('does not submit the form when pressing Enter in the search field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    mockUseAddressHierarchy.mockReturnValue({
      addresses: [],
      error: null,
      isLoading: false,
    });

    const defaultValues = { address: {} };
    const formValuesRef = { ...initialFormValues, ...defaultValues } as FormValues;
    const mockResourcesContextValue = { addressTemplate: mockedAddressTemplate } as unknown as Resources;

    await renderWithRegistrationForm(
      <ResourcesContextProvider value={mockResourcesContextValue}>
        <AddressSearchComponent addressLayout={allFields} />
      </ResourcesContextProvider>,
      {
        initialValues: defaultValues,
        onSubmit,
        contextValues: {
          values: formValuesRef,
          setFieldValue: vi.fn() as any,
          setFieldTouched: vi.fn().mockResolvedValue(undefined),
          initialFormValues: formValuesRef,
        },
      },
    );

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'test{Enter}');

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
