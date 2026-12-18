import React, { useCallback, useMemo } from 'react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, MultiSelect } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { PageHeader, PageHeaderContent, AppointmentsPictogram, OpenmrsDatePicker } from '@openmrs/esm-framework';
import { useAppointmentServices } from '../hooks/useAppointmentService';
import { useSelectedDate } from '../hooks/useSelectedDate';
import { useAppointmentsStore } from '../store';
import { launchCreateAppointmentForm } from '../helpers/functions';
import CalendarProviderFilter from '../calendar/filters/calendar-provider-filter.component';
import CalendarServiceFilter from '../calendar/filters/calendar-service-filter.component';
import CalendarLocationFilter from '../calendar/filters/calendar-location-filter.component';
import styles from './appointments-header.scss';

interface AppointmentHeaderProps {
  title: string;
  showServiceTypeFilter?: boolean;
  isCalendarView?: boolean;
  selectedProviderUuids?: Array<string>;
  onProviderFilterChange?: (selectedProviderUuids: Array<string>) => void;
  selectedServiceUuids?: Array<string>;
  onServiceFilterChange?: (selectedServiceUuids: Array<string>) => void;
  selectedLocationUuids?: Array<string>;
  onLocationFilterChange?: (selectedLocationUuids: Array<string>) => void;
}

const AppointmentsHeader: React.FC<AppointmentHeaderProps> = ({
  title,
  showServiceTypeFilter,
  isCalendarView,
  selectedProviderUuids,
  onProviderFilterChange,
  selectedServiceUuids,
  onServiceFilterChange,
  selectedLocationUuids,
  onLocationFilterChange,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { appointmentServiceTypes, setAppointmentServiceTypes } = useAppointmentsStore();
  const { serviceTypes } = useAppointmentServices();
  const selectedDate = useSelectedDate();

  const selectedDateValue = useMemo(() => dayjs(selectedDate).toDate(), [selectedDate]);

  const handleChangeServiceTypeFilter = useCallback(
    ({ selectedItems }: { selectedItems: Array<{ id: string; label: string }> }) => {
      const selectedUuids = selectedItems.map((item) => item.id);
      setAppointmentServiceTypes(selectedUuids);
    },
    [setAppointmentServiceTypes],
  );

  const serviceTypeOptions = useMemo(
    () => serviceTypes?.map((item) => ({ id: item.uuid, label: item.name })) ?? [],
    [serviceTypes],
  );

  return (
    <PageHeader className={styles.header} data-testid="appointments-header">
      <PageHeaderContent illustration={<AppointmentsPictogram />} title={title} />
      <div className={styles.rightJustifiedItems}>
        {isCalendarView ? (
          <div className={styles.calendarControls}>
            {onServiceFilterChange && (
              <CalendarServiceFilter
                selectedServiceUuids={selectedServiceUuids ?? []}
                onChange={onServiceFilterChange}
              />
            )}
            {onProviderFilterChange && (
              <CalendarProviderFilter
                selectedProviderUuids={selectedProviderUuids ?? []}
                onChange={onProviderFilterChange}
              />
            )}
            {onLocationFilterChange && (
              <CalendarLocationFilter
                selectedLocationUuids={selectedLocationUuids ?? []}
                onChange={onLocationFilterChange}
              />
            )}
            <Button kind="primary" renderIcon={Add} size="sm" onClick={() => launchCreateAppointmentForm(t)}>
              {t('newAppointment', 'New appointment')}
            </Button>
          </div>
        ) : (
          <>
            <OpenmrsDatePicker
              data-testid="appointment-date-picker"
              id="appointment-date-picker"
              aria-label={t('appointmentDate', 'Appointment date')}
              onChange={(date) => {
                if (!date) return;
                const target = `/${dayjs(date).format('YYYY-MM-DD')}`;
                if (!location.pathname.endsWith(target)) navigate(target);
              }}
              value={selectedDateValue}
            />
            {showServiceTypeFilter && (
              <MultiSelect
                id="serviceTypeMultiSelect"
                hideLabel
                items={serviceTypeOptions}
                itemToString={(item) => (item ? item.label : '')}
                label={t('filterAppointmentsByServiceType', 'Filter appointments by service type')}
                onChange={handleChangeServiceTypeFilter}
                titleText={t('filterAppointmentsByServiceType', 'Filter appointments by service type')}
                type="inline"
                selectedItems={serviceTypeOptions.filter((item) => appointmentServiceTypes.includes(item.id))}
              />
            )}
          </>
        )}
      </div>
    </PageHeader>
  );
};

export default AppointmentsHeader;
