import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocations } from '@openmrs/esm-framework';
import { appointmentLocationTagName } from '../../constants';
import CalendarFilter, { type CalendarFilterItem } from './calendar-filter.component';

interface CalendarLocationFilterProps {
  selectedLocationUuids: Array<string>;
  onChange: (selectedLocationUuids: Array<string>) => void;
}

/**
 * Calendar header filter by location. Lists the locations tagged as appointment locations,
 * the same set the booking form offers; the selected UUIDs are sent to the backend as `locationUuids`.
 * useLocations returns an empty list while loading, so stale UUIDs are only pruned once locations are in.
 */
const CalendarLocationFilter: React.FC<CalendarLocationFilterProps> = ({ selectedLocationUuids, onChange }) => {
  const { t } = useTranslation();
  const locations = useLocations(appointmentLocationTagName);

  const items = useMemo<Array<CalendarFilterItem>>(
    () =>
      locations
        .map((location) => ({ id: location.uuid, label: location.display }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [locations],
  );

  return (
    <CalendarFilter
      allLabel={t('allLocations', 'All locations')}
      countLabel={(count) =>
        t('selectedLocationsCount', '{{count}} locations', { count, defaultValue_one: '{{count}} location' })
      }
      id="calendarLocationFilter"
      items={items}
      onChange={onChange}
      selectedUuids={selectedLocationUuids}
      titleText={t('location', 'Location')}
    />
  );
};

export default CalendarLocationFilter;
