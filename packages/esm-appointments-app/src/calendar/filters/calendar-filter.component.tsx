import React, { useCallback, useEffect, useMemo } from 'react';
import { MultiSelect } from '@carbon/react';
import styles from './calendar-filters.scss';

export interface CalendarFilterItem {
  id: string;
  label: string;
}

interface CalendarFilterProps<T extends CalendarFilterItem> {
  id: string;
  items: Array<T>;
  selectedUuids: Array<string>;
  onChange: (selectedUuids: Array<string>) => void;
  titleText: string;
  allLabel: string;
  countLabel: (count: number) => string;
  isLoading?: boolean;
  error?: unknown;
  itemToElement?: (item: T) => React.ReactElement;
}

/**
 * Multi-select shared by the calendar header filters. Each filter passes in its own
 * items and labels; the selected UUIDs are sent to the backend as query params,
 * no filtering happens in the browser.
 */
function CalendarFilter<T extends CalendarFilterItem>({
  id,
  items,
  selectedUuids,
  onChange,
  titleText,
  allLabel,
  countLabel,
  isLoading,
  error,
  itemToElement,
}: CalendarFilterProps<T>) {
  const selectedItems = useMemo(() => items.filter((item) => selectedUuids.includes(item.id)), [items, selectedUuids]);

  useEffect(() => {
    if (isLoading || error || items.length === 0) {
      return;
    }
    const knownUuids = new Set(items.map((item) => item.id));
    const validUuids = selectedUuids.filter((uuid) => knownUuids.has(uuid));
    if (validUuids.length !== selectedUuids.length) {
      onChange(validUuids);
    }
  }, [error, isLoading, items, onChange, selectedUuids]);

  const handleChange = useCallback(
    ({ selectedItems }: { selectedItems: Array<T> | null }) => {
      onChange((selectedItems ?? []).map((item) => item.id));
    },
    [onChange],
  );

  const label = selectedUuids.length === 0 ? allLabel : countLabel(selectedUuids.length);

  return (
    <MultiSelect
      className={styles.calendarFilter}
      disabled={isLoading}
      id={id}
      items={items}
      itemToElement={itemToElement}
      itemToString={(item) => item?.label ?? ''}
      label={label}
      onChange={handleChange}
      selectedItems={selectedItems}
      selectionFeedback="fixed"
      size="sm"
      titleText={titleText}
    />
  );
}

export default CalendarFilter;
