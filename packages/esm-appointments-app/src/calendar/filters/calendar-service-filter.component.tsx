import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppointmentServices } from '../../hooks/useAppointmentService';
import { buildServiceColorMap } from '../utils/calendar-colors';
import CalendarFilter, { type CalendarFilterItem } from './calendar-filter.component';
import styles from './calendar-filters.scss';

interface ServiceFilterItem extends CalendarFilterItem {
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

/** Calendar header filter by service; the selected UUIDs are sent to the backend as `serviceUuids`. */
const CalendarServiceFilter: React.FC<CalendarServiceFilterProps> = ({ selectedServiceUuids, onChange }) => {
  const { t } = useTranslation();
  const { serviceTypes, isLoading, error } = useAppointmentServices();

  const items = useMemo<Array<ServiceFilterItem>>(() => {
    const colorMap = buildServiceColorMap(serviceTypes);
    return serviceTypes.map((service) => ({
      id: service.uuid,
      label: service.name,
      color: colorMap.get(service.uuid),
    }));
  }, [serviceTypes]);

  return (
    <CalendarFilter
      allLabel={t('allServices', 'All services')}
      countLabel={(count) =>
        t('selectedServicesCount', '{{count}} services', { count, defaultValue_one: '{{count}} service' })
      }
      error={error}
      id="calendarServiceFilter"
      isLoading={isLoading}
      items={items}
      itemToElement={ServiceFilterOption}
      onChange={onChange}
      selectedUuids={selectedServiceUuids}
      titleText={t('service', 'Service')}
    />
  );
};

export default CalendarServiceFilter;
