/**
 * @vitest-environment jsdom
 *
 * The form-submit flow under test does not fire its callback under happy-dom
 * (likely a DOM-event-dispatch divergence). Run this file under jsdom.
 */
import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { useConfig, useLayoutType } from '@openmrs/esm-framework';
import { type PatientSearchConfig } from '../../config-schema';
import { usePersonAttributeType } from './person-attributes.resource';
import RefineSearch from './refine-search.component';

const mockUseConfig = vi.mocked(useConfig);
const mockUseLayoutType = vi.mocked(useLayoutType);
const mockUsePersonAttributeType = vi.mocked(usePersonAttributeType);

vi.mock('./person-attributes.resource', () => ({
  usePersonAttributeType: vi.fn(),
}));

describe('RefineSearch', () => {
  const user = userEvent.setup();

  const mockSetFilters = vi.fn();
  const mockConfig = {
    search: {
      searchFilterFields: {
        gender: {
          enabled: true,
        },
        dateOfBirth: {
          enabled: true,
        },
        age: {
          enabled: true,
          min: 0,
        },
        postcode: {
          enabled: true,
        },
        personAttributes: [
          {
            attributeTypeUuid: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
          },
        ],
      },
    },
  } as PatientSearchConfig;

  beforeEach(() => {
    mockUseConfig.mockReturnValue(mockConfig);
    mockUseLayoutType.mockReturnValue('tablet');
    mockUsePersonAttributeType.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        format: 'java.lang.String',
        uuid: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
        display: 'Telephone Number',
      },
    });
  });

  const renderComponent = (props = {}) => {
    return render(<RefineSearch setFilters={mockSetFilters} inTabletOrOverlay={false} filtersApplied={0} {...props} />);
  };

  it('renders all enabled search fields', () => {
    renderComponent();

    expect(screen.getByText('Sex')).toBeInTheDocument();
    expect(screen.getByText('Day of Birth')).toBeInTheDocument();
    expect(screen.getByText('Month of Birth')).toBeInTheDocument();
    expect(screen.getByText('Year of Birth')).toBeInTheDocument();
    expect(screen.getByLabelText('Age')).toBeInTheDocument();
    expect(screen.getByLabelText('Postcode')).toBeInTheDocument();
  });

  it('shows number of filters applied in Apply button when filters are active', () => {
    renderComponent({ filtersApplied: 2 });

    const applyButton = screen.getByRole('button', { name: /apply/i });
    expect(applyButton).toHaveTextContent('Apply (2 filters applied)');
  });

  it('calls setFilters with initial state when Reset Fields is clicked', async () => {
    renderComponent();

    await user.click(screen.getByRole('button', { name: /reset fields/i }));

    expect(mockSetFilters).toHaveBeenCalledWith({
      gender: 'any',
      dateOfBirth: 0,
      monthOfBirth: 0,
      yearOfBirth: 0,
      postcode: '',
      age: null,
      attributes: {},
    });
  });

  it('submits form with current state when Apply is clicked', async () => {
    renderComponent();

    const ageInput = screen.getByRole('spinbutton', { name: /age/i });
    await user.type(ageInput, '30');
    await user.click(screen.getByRole('button', { name: /apply/i }));

    expect(mockSetFilters).toHaveBeenCalledWith(
      expect.objectContaining({
        gender: 'any',
        dateOfBirth: 0,
        monthOfBirth: 0,
        yearOfBirth: 0,
        postcode: '',
        attributes: {
          '14d4f066-15f5-102d-96e4-000c29c2a5d7': '',
        },
        age: 30,
      }),
    );
  });

  describe('Age field bounds', () => {
    const withAgeConfig = (age: { enabled: boolean; min?: number; max?: number }) =>
      mockUseConfig.mockReturnValue({
        ...mockConfig,
        search: {
          ...mockConfig.search,
          searchFilterFields: { ...mockConfig.search.searchFilterFields, age },
        },
      } as PatientSearchConfig);

    it('applies the configured minimum and maximum to the age field', async () => {
      withAgeConfig({ enabled: true, min: 18, max: 65 });
      renderComponent();

      const ageInput = screen.getByRole('spinbutton', { name: /age/i });
      expect(ageInput).toHaveAttribute('min', '18');
      expect(ageInput).toHaveAttribute('max', '65');

      await user.type(ageInput, '70');
      expect(screen.getByText('Enter an age between 18 and 65')).toBeInTheDocument();
    });

    it('leaves the age field unbounded above when the maximum is 0', () => {
      withAgeConfig({ enabled: true, min: 0, max: 0 });
      renderComponent();

      const ageInput = screen.getByRole('spinbutton', { name: /age/i });
      expect(ageInput).toHaveAttribute('min', '0');
      expect(ageInput).not.toHaveAttribute('max');
    });

    it('applies the configured bounds in the tablet dialog too', async () => {
      withAgeConfig({ enabled: true, min: 18, max: 65 });
      mockUseLayoutType.mockReturnValue('tablet');
      renderComponent({ inTabletOrOverlay: true });

      await user.click(screen.getByRole('button', { name: /refine search/i }));

      const ageInput = screen.getByRole('spinbutton', { name: /age/i });
      expect(ageInput).toHaveAttribute('min', '18');
      expect(ageInput).toHaveAttribute('max', '65');
    });
  });

  describe('Layout rendering', () => {
    it('renders desktop layout by default', () => {
      renderComponent();

      expect(screen.getByRole('form', { name: /refine search/i })).toHaveClass('refineSearchContainer');
      expect(screen.queryByRole('button', { name: /refine search/i })).not.toBeInTheDocument();
    });

    it('renders tablet layout when inTabletOrOverlay is true', () => {
      mockUseLayoutType.mockReturnValue('tablet');
      renderComponent({ inTabletOrOverlay: true });

      expect(screen.queryByRole('form')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /refine search/i })).toBeInTheDocument();
    });

    it('updates filter count in tablet mode', async () => {
      mockUseLayoutType.mockReturnValue('tablet');
      renderComponent({ inTabletOrOverlay: true, filtersApplied: 2 });

      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText(/search queries added/i)).toBeInTheDocument();
    });
  });

  describe('Input handling', () => {
    it('handles gender selection correctly', async () => {
      renderComponent();

      await user.click(screen.getByRole('tab', { name: 'Male' }));
      await user.click(screen.getByRole('button', { name: /apply/i }));

      expect(mockSetFilters).toHaveBeenCalledWith(
        expect.objectContaining({
          gender: 'male',
        }),
      );
    });

    it('handles date of birth inputs correctly', async () => {
      renderComponent();

      const dayInput = screen.getByRole('spinbutton', { name: /day of birth/i });
      const monthInput = screen.getByRole('spinbutton', { name: /month of birth/i });
      const yearInput = screen.getByRole('spinbutton', { name: /year of birth/i });

      await user.type(dayInput, '15');
      await user.type(monthInput, '03');
      await user.type(yearInput, '1990');
      await user.click(screen.getByRole('button', { name: /apply/i }));

      expect(mockSetFilters).toHaveBeenCalledWith(
        expect.objectContaining({
          dateOfBirth: 15,
          monthOfBirth: 3,
          yearOfBirth: 1990,
        }),
      );
    });

    it('validates date of birth inputs', async () => {
      renderComponent();

      const dayInput = screen.getByRole('spinbutton', { name: /day of birth/i });
      const monthInput = screen.getByRole('spinbutton', { name: /month of birth/i });

      await user.type(dayInput, '32');
      expect(dayInput).toHaveAttribute('max', '31');

      await user.type(monthInput, '13');
      expect(monthInput).toHaveAttribute('max', '12');
    });
  });
});
