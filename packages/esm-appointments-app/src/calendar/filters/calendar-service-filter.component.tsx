import React, { useCallback, useMemo } from 'react';
import { Dropdown } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { useAppointmentServices } from '../../hooks/useAppointmentService';
import { buildServiceColorMap } from '../utils/calendar-colors';
import styles from './calendar-filters.scss';

export interface CalendarServiceOption {
  id: string;
  label: string;
  color?: string;
}

interface FallbackServiceEntry {
  uuid: string;
  name: string;
  color?: string;
}

interface CalendarServiceFilterProps {
  selectedServiceUuids: Array<string>;
  onChange: (selectedUuids: Array<string>) => void;
  serviceColorMap?: Map<string, string>;
  fallbackServices?: Array<FallbackServiceEntry>;
}

const itemToString = (item: CalendarServiceOption | null): string => item?.label ?? '';

const renderServiceFilterOption = ({ id, label, color }: CalendarServiceOption): React.ReactElement => {
  if (!color) {
    return <span>{label}</span>;
  }

  return (
    <span className={styles.serviceOption}>
      <span
        className={styles.serviceSwatch}
        style={{ backgroundColor: color }}
        data-testid={`service-filter-swatch-${id}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
};

/**
 * Single-select dropdown used in the calendar page header to filter appointments by service.
 * Stores the selected service UUID in `calendarServiceUuids` (`[]` when "All services" is active).
 */
const CalendarServiceFilter: React.FC<CalendarServiceFilterProps> = ({
  selectedServiceUuids,
  onChange,
  serviceColorMap,
  fallbackServices,
}) => {
  const { t } = useTranslation();
  const { serviceTypes, isLoading } = useAppointmentServices();

  const allServicesOption = useMemo<CalendarServiceOption>(
    () => ({ id: '', label: t('allServices', 'All services') }),
    [t],
  );

  const items = useMemo<Array<CalendarServiceOption>>(() => {
    const resolvedColorMap = serviceColorMap ?? buildServiceColorMap(serviceTypes ?? []);
    const serviceItems: Array<CalendarServiceOption> = (serviceTypes ?? [])
      .filter((service) => Boolean(service.uuid?.trim()))
      .map((service) => ({
        id: service.uuid,
        label: service.name,
        color: resolvedColorMap.get(service.uuid) ?? service.color,
      }));

    // Keep an explicit selected-service option whenever a UUID is active, even if catalog services fail/load or omit it.
    const activeUuid = selectedServiceUuids[0]?.trim();
    if (activeUuid && !serviceItems.some((item) => item.id === activeUuid)) {
      const fallback = fallbackServices?.find((service) => service.uuid === activeUuid);
      serviceItems.push({
        id: activeUuid,
        label: fallback?.name ?? t('selectedService', 'Selected service'),
        color: resolvedColorMap.get(activeUuid) ?? fallback?.color,
      });
    }

    return [allServicesOption, ...serviceItems];
  }, [allServicesOption, fallbackServices, selectedServiceUuids, serviceColorMap, serviceTypes, t]);

  const selectedItem = useMemo(() => {
    const activeUuid = selectedServiceUuids[0]?.trim();
    if (!activeUuid) {
      return allServicesOption;
    }
    return items.find((item) => item.id === activeUuid) ?? allServicesOption;
  }, [allServicesOption, items, selectedServiceUuids]);

  const handleChange = useCallback(
    ({ selectedItem: nextItem }: { selectedItem: CalendarServiceOption | null }) => {
      const nextUuid = nextItem?.id?.trim();
      onChange(nextUuid ? [nextUuid] : []);
    },
    [onChange],
  );

  return (
    <Dropdown
      className={styles.calendarFilter}
      disabled={isLoading && items.length <= 1}
      id="calendarServiceFilter"
      items={items}
      itemToElement={renderServiceFilterOption}
      itemToString={itemToString}
      label={t('allServices', 'All services')}
      onChange={handleChange}
      renderSelectedItem={renderServiceFilterOption}
      selectedItem={selectedItem}
      size="sm"
      titleText={t('service', 'Service')}
    />
  );
};

export default CalendarServiceFilter;
