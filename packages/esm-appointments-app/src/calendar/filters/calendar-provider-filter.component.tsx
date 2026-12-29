import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useProviders } from '../../hooks/useProviders';
import CalendarFilter, { type CalendarFilterItem } from './calendar-filter.component';

interface CalendarProviderFilterProps {
  selectedProviderUuids: Array<string>;
  onChange: (selectedProviderUuids: Array<string>) => void;
}

/** Calendar header filter by provider; the selected UUIDs are sent to the backend as `providerUuids`. */
const CalendarProviderFilter: React.FC<CalendarProviderFilterProps> = ({ selectedProviderUuids, onChange }) => {
  const { t } = useTranslation();
  const { providers, isLoading, error } = useProviders();

  const items = useMemo<Array<CalendarFilterItem>>(
    () => providers.map((provider) => ({ id: provider.uuid, label: provider.display })),
    [providers],
  );

  return (
    <CalendarFilter
      allLabel={t('allProviders', 'All providers')}
      countLabel={(count) =>
        t('selectedProvidersCount', '{{count}} providers', { count, defaultValue_one: '{{count}} provider' })
      }
      error={error}
      id="calendarProviderFilter"
      isLoading={isLoading}
      items={items}
      onChange={onChange}
      selectedUuids={selectedProviderUuids}
      titleText={t('provider', 'Provider')}
    />
  );
};

export default CalendarProviderFilter;
