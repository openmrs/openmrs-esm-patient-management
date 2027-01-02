import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Search } from '@carbon/react';
import { useFormHelpers } from '../../form-adapter';
import { useAddressHierarchy } from './address-hierarchy.resource';
import type { FormValues } from '../../patient-registration.types';
import styles from './address-search.scss';

interface AddressSearchComponentProps {
  addressLayout: Array<any>;
}

const AddressSearchComponent: React.FC<AddressSearchComponentProps> = ({ addressLayout }) => {
  const { t } = useTranslation();
  const separator = ' > ';
  const searchBox = useRef(null);
  const wrapper = useRef(null);
  const highlightedOption = useRef<HTMLLIElement>(null);
  const listboxId = useId();
  const [searchString, setSearchString] = useState('');
  const [highlightedAddress, setHighlightedAddress] = useState<string | null>(null);

  const { addresses, isLoading, error } = useAddressHierarchy(searchString, separator);

  const addressOptions: Array<string> = useMemo(() => {
    const options: Set<string> = new Set();
    addresses.forEach((address) => {
      const values = address.split(separator);
      values.forEach((val, index) => {
        if (val.toLowerCase().includes(searchString.toLowerCase())) {
          options.add(values.slice(0, index + 1).join(separator));
        }
      });
    });
    return [...options];
  }, [addresses, searchString]);

  const hasOptions = Boolean(searchString) && !isLoading && !error && addressOptions.length > 0;
  // New results can arrive without the highlighted address, so its position comes from the current options.
  const highlightedIndex = hasOptions ? addressOptions.indexOf(highlightedAddress) : -1;
  const getOptionId = (index: number) => `${listboxId}-option-${index}`;

  const { setFieldValue } = useFormHelpers();
  const { trigger } = useFormContext<FormValues>();

  const handleInputChange = (e) => {
    setSearchString(e.target.value);
    setHighlightedAddress(null);
  };

  const handleChange = (address) => {
    if (address) {
      const values = address.split(separator);
      // One validation for all the levels of the address.
      addressLayout.map(({ name }, index) => {
        setFieldValue(`address.${name}`, values?.[index] ?? '', false);
      });
      trigger();
      setSearchString('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      // Enter must not submit the registration form.
      e.preventDefault();
      if (highlightedIndex > -1) {
        handleChange(addressOptions[highlightedIndex]);
      }
    } else if (hasOptions && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      // The arrow keys would otherwise move the text cursor.
      e.preventDefault();
      const nextIndex =
        e.key === 'ArrowDown' ? Math.min(highlightedIndex + 1, addressOptions.length - 1) : highlightedIndex - 1;
      setHighlightedAddress(addressOptions[nextIndex] ?? null);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
      setSearchString('');
    }
  };

  const handleClickOutsideComponent = (e) => {
    if (wrapper.current && !wrapper.current.contains(e.target)) {
      setSearchString('');
    }
  };

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutsideComponent);

    return () => {
      document.removeEventListener('mousedown', handleClickOutsideComponent);
    };
  }, [wrapper]);

  useEffect(() => {
    highlightedOption.current?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedIndex]);

  return (
    <div className={styles.autocomplete} ref={wrapper} style={{ marginBottom: '1rem' }} onBlur={handleBlur}>
      <Search
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        aria-autocomplete="list"
        aria-controls={hasOptions ? listboxId : undefined}
        aria-activedescendant={highlightedIndex > -1 ? getOptionId(highlightedIndex) : undefined}
        labelText={t('searchAddress', 'Search address')}
        placeholder={t('searchAddress', 'Search address')}
        ref={searchBox}
        value={searchString}
      />
      {searchString && (
        <ul
          className={styles.suggestions}
          id={listboxId}
          role={hasOptions ? 'listbox' : undefined}
          aria-label={hasOptions ? t('searchAddress', 'Search address') : undefined}>
          {isLoading ? (
            <li className={styles.loading}>{t('searching', 'Searching...')}</li>
          ) : error ? (
            <li className={styles.noResults}>{t('errorFetchingAddresses', 'Error fetching address results')}</li>
          ) : addressOptions.length > 0 ? (
            addressOptions.map((address, index) => (
              <li
                key={address}
                id={getOptionId(index)}
                ref={index === highlightedIndex ? highlightedOption : undefined}
                role="option"
                aria-selected={index === highlightedIndex}
                className={classNames({ [styles.highlighted]: index === highlightedIndex })}
                onClick={() => handleChange(address)}>
                {address}
              </li>
            ))
          ) : (
            <li className={styles.noResults}>{t('noAddressResults', 'No matching addresses found')}</li>
          )}
        </ul>
      )}
    </div>
  );
};

export default AddressSearchComponent;
