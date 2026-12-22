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
  onSubmit?: () => void,
) {
  const defaultValues = {
    address: {},
    ...initialValues,
  };

  const mockResourcesContextValue = { addressTemplate } as unknown as Resources;

  return await renderWithRegistrationForm(
    <ResourcesContextProvider value={mockResourcesContextValue}>
      <AddressSearchComponent addressLayout={allFields} />
      <button type="button">Next field</button>
    </ResourcesContextProvider>,
    {
      initialValues: defaultValues,
      onSubmit,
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

    const ul = screen.queryByRole('listbox');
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
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getAllByRole('option').length).toBeGreaterThan(0);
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
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    // Find and click an address option
    const addressOptions = screen.getAllByRole('option');
    const firstOption = addressOptions[0];
    const addressText = firstOption.textContent || '';

    await user.click(firstOption);

    // Verify form values were updated
    const addressValues = addressText.split(' > ');
    for (let index = 0; index < allFields.length; index++) {
      const { name } = allFields[index];
      await waitFor(() => {
        const formValues = getValues();
        expect(formValues.address[name]).toBe(addressValues[index] || '');
      });
    }
  });

  it('overwrites the remaining address levels with empty strings when the selected result has fewer parts than the layout', async () => {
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
    expect(allFields.length).toBeGreaterThan(selectedParts.length);
    await waitFor(() => {
      expect(getValues().address).toEqual(
        Object.fromEntries(allFields.map(({ name }, index) => [name, selectedParts[index] ?? ''])),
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
      expect(screen.getByRole('listbox')).toBeInTheDocument();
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
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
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
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    const addressOptions = screen.getAllByRole('option');
    await user.click(addressOptions[0]);

    // Search input should be cleared
    await waitFor(() => {
      expect(searchbox.value).toBe('');
    });
  });

  it('selects an address with the arrow keys and Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    const { getValues } = await renderAddressSearchInForm({}, mockedAddressTemplate, onSubmit);

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');
    const [firstOption, secondOption] = screen.getAllByRole('option');
    const selectedParts = secondOption.textContent.split(' > ');
    expect(searchbox).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{ArrowDown}');
    expect(searchbox).toHaveAttribute('aria-activedescendant', firstOption.id);
    expect(firstOption).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowDown}');
    expect(searchbox).toHaveAttribute('aria-activedescendant', secondOption.id);
    expect(firstOption).toHaveAttribute('aria-selected', 'false');
    expect(searchbox).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(getValues().address).toEqual(
      Object.fromEntries(allFields.map(({ name }, index) => [name, selectedParts[index] ?? ''])),
    );
    expect(searchbox).toHaveValue('');
    expect(searchbox).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps the highlight within the results and clears it when the search changes', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    const { getValues } = await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'ne');
    const options = screen.getAllByRole('option');

    await user.keyboard(`{ArrowDown>${options.length + 1}/}`);
    expect(searchbox).toHaveAttribute('aria-activedescendant', options[options.length - 1].id);

    await user.keyboard(`{ArrowUp>${options.length + 1}/}`);
    expect(searchbox).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{ArrowDown}');
    expect(searchbox).toHaveAttribute('aria-activedescendant', options[0].id);
    await user.keyboard('a');
    expect(searchbox).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{Enter}');
    expect(getValues().address).toEqual({});
    expect(searchbox).toHaveValue('nea');
  });

  it('closes the results on Escape and when focus leaves the search', async () => {
    const user = userEvent.setup();
    mockUseAddressHierarchy.mockReturnValue({
      addresses: mockedAddressOptions,
      error: null,
      isLoading: false,
    });

    await renderAddressSearchInForm();

    const searchbox = screen.getByRole('searchbox', { name: /search address/i });
    await user.type(searchbox, 'nea');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.type(searchbox, 'nea');
    await user.tab();
    expect(screen.getByRole('button', { name: /clear search input/i })).toHaveFocus();
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Next field' })).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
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
