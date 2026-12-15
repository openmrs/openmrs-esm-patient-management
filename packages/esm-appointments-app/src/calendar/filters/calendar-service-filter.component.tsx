import React, { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MultiSelect } from '@carbon/react';
import { useAppointmentServices } from '../../hooks/useAppointmentService';
import { buildServiceColorMap } from '../utils/calendar-colors';
import styles from './calendar-filters.scss';

interface ServiceFilterItem {
  id: string;
  label: string;
  color: string;
}

interface CalendarServiceFilterProps {
  selectedServiceUuids: Array<string>;
  onChange: (selectedServiceUuids: Array<string>) => void;
}

/** Option row: the service's calendar colour as a swatch, then its name. */
const ServiceFilterOption = ({ id, label, color }: ServiceFilterItem) => (
  <span className={styles.serviceOption}>
    <span
      className={styles.serviceSwatch}
      style={{ backgroundColor: color }}
      data-testid={`service-filter-swatch-${id}`}
    />
    <span>{label}</span>
  </span>
);

/**
 * Multi-select used in the calendar header to filter appointments by service.
 * The selected UUIDs are sent to the backend as `serviceUuids` query params;
 * no filtering happens in the browser.
 */
const CalendarServiceFilter: React.FC<CalendarServiceFilterProps> = ({ selectedServiceUuids, onChange }) => {
  const { t } = useTranslation();
  const { serviceTypes, isLoading, error } = useAppointmentServices();

  const items = useMemo<Array<ServiceFilterItem>>(() => {
    const colorMap = buildServiceColorMap(serviceTypes ?? []);
    return (serviceTypes ?? []).map((service) => ({
      id: service.uuid,
      label: service.name,
      color: colorMap.get(service.uuid),
    }));
  }, [serviceTypes]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedServiceUuids.includes(item.id)),
    [items, selectedServiceUuids],
  );

  // Drop saved UUIDs that no longer match a service (e.g. retired since being picked).
  useEffect(() => {
    if (isLoading || error || items.length === 0) {
      return;
    }
    const knownUuids = new Set(items.map((item) => item.id));
    const validUuids = selectedServiceUuids.filter((uuid) => knownUuids.has(uuid));
    if (validUuids.length !== selectedServiceUuids.length) {
      onChange(validUuids);
    }
  }, [error, isLoading, items, onChange, selectedServiceUuids]);

  const handleChange = useCallback(
    ({ selectedItems }: { selectedItems: Array<ServiceFilterItem> | null }) => {
      onChange((selectedItems ?? []).map((item) => item.id));
    },
    [onChange],
  );

  const label =
    selectedServiceUuids.length === 0
      ? t('allServices', 'All services')
      : t('selectedServicesCount', '{{count}} services', {
          count: selectedServiceUuids.length,
          defaultValue_one: '{{count}} service',
        });

  return (
    <MultiSelect
      className={styles.calendarFilter}
      disabled={isLoading}
      id="calendarServiceFilter"
      items={items}
      itemToElement={ServiceFilterOption}
      itemToString={(item) => item?.label ?? ''}
      label={label}
      onChange={handleChange}
      selectedItems={selectedItems}
      selectionFeedback="fixed"
      size="sm"
      titleText={t('service', 'Service')}
    />
  );
};

export default CalendarServiceFilter;
