import React, { useCallback, useMemo } from 'react';
import { Tag, InlineLoading } from '@carbon/react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatAMPM } from '../../helpers/functions';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { useAppointmentsStore } from '../../store';
import { type Appointment } from '../../types';
import { STATUS_TAG_TYPES, DEFAULT_STATUS_TAG_TYPE, formatHourLabel } from '../utils/calendar-colors';
import { filterAppointmentsByServices, groupAppointmentsByHour, toValidDate } from './daily-calendar-utils';
import DailyHourSummaryCard from './daily-hour-summary-card.component';
import styles from './daily-calendar-view.scss';

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
  selectedServiceUuids?: Array<string>;
  onServiceFilterChange?: (selectedUuids: Array<string>) => void;
  onOpenInTable?: (hour: number, appointments: Array<Appointment>) => void;
}

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({
  calendarSelectedDate,
  serviceColorMap,
  selectedServiceUuids: controlledSelectedServiceUuids,
  onServiceFilterChange,
  onOpenInTable,
}) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const { appointments, isLoading } = useAppointmentsByDate(isoDate);
  const { calendarServiceUuids: storeServiceUuids, setCalendarServiceUuids } = useAppointmentsStore();

  const activeServiceUuids = useMemo(
    () => controlledSelectedServiceUuids ?? storeServiceUuids ?? [],
    [controlledSelectedServiceUuids, storeServiceUuids],
  );
  const updateServiceFilter = onServiceFilterChange ?? setCalendarServiceUuids;

  const filteredAppointments = useMemo(
    () => filterAppointmentsByServices(appointments, activeServiceUuids),
    [appointments, activeServiceUuids],
  );

  const hourSlots = useMemo(() => groupAppointmentsByHour(filteredAppointments), [filteredAppointments]);

  const handleSelectService = useCallback(
    (serviceUuid: string) => {
      const normalizedUuid = serviceUuid.trim();
      if (!normalizedUuid) {
        return;
      }
      const nextUuids =
        activeServiceUuids.length === 1 && activeServiceUuids[0] === normalizedUuid ? [] : [normalizedUuid];
      updateServiceFilter(nextUuids);
    },
    [activeServiceUuids, updateServiceFilter],
  );

  if (isLoading) {
    return (
      <div className={styles.container}>
        <InlineLoading description={t('loadingAppointments', 'Loading appointments…')} />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      {filteredAppointments.length === 0 && (
        <div className={styles.heading}>
          <p className={styles.subtitle}>
            {activeServiceUuids.length > 0 && appointments.length > 0
              ? t('noAppointmentsForSelectedService', 'No appointments scheduled for the selected service')
              : t('noAppointments', 'No appointments scheduled')}
          </p>
        </div>
      )}
      {hourSlots.map(({ hour, appointments: hourAppointments, peakOverlapCount, shouldSummarize }) => (
        <div key={hour} className={styles.hourRow}>
          <div className={styles.hourLabel}>{formatHourLabel(hour)}</div>
          <div className={styles.hourSlot}>
            {shouldSummarize ? (
              <DailyHourSummaryCard
                hour={hour}
                appointments={hourAppointments}
                peakOverlapCount={peakOverlapCount}
                isoDate={isoDate}
                serviceColorMap={serviceColorMap}
                selectedServiceUuids={activeServiceUuids}
                onSelectService={handleSelectService}
                onOpenInTable={onOpenInTable}
              />
            ) : (
              hourAppointments.map((appointment) => (
                <DailyCard key={appointment.uuid} appointment={appointment} serviceColorMap={serviceColorMap} />
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

const DailyCard: React.FC<{ appointment: Appointment; serviceColorMap?: Map<string, string> }> = ({
  appointment,
  serviceColorMap,
}) => {
  const color = serviceColorMap?.get(appointment.service?.uuid ?? '') ?? appointment.service?.color;
  const tagType = STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE;
  const time = useMemo(() => {
    const startDate = toValidDate(appointment.startDateTime);
    return startDate ? formatAMPM(startDate) : '—';
  }, [appointment.startDateTime]);

  return (
    <div className={styles.card} style={{ borderLeftColor: color }}>
      <span className={styles.cardTime}>{time}</span>
      <div className={styles.cardDetails}>
        <div className={styles.cardName}>{appointment.patient?.name ?? '—'}</div>
        <div className={styles.cardService} style={{ color }}>
          {appointment.service?.name}
        </div>
      </div>
      <Tag type={tagType} size="sm">
        {appointment.status}
      </Tag>
    </div>
  );
};

export default DailyCalendarView;
