import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { ArrowLeft } from '@carbon/react/icons';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import { AppointmentStatus, type Appointment } from '../../types';
import { formatInCalendar, getCalendarFormat } from '../calendar-utils';
import { DEFAULT_STATUS_TAG_TYPE, STATUS_TAG_TYPES } from '../utils/calendar-colors';
import {
  type SortDirection,
  formatActiveProviders,
  formatAppointmentTimeRange,
  resolveServiceColor,
  sortAppointmentsByTime,
} from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyBusyHourTableProps {
  calendarSelectedDate: Dayjs;
  hour: number;
  appointments: Array<Appointment>;
  serviceColorMap?: Map<string, string>;
  onBackToDay: () => void;
}

const DailyBusyHourTable: React.FC<DailyBusyHourTableProps> = ({
  calendarSelectedDate,
  hour,
  appointments,
  serviceColorMap,
  onBackToDay,
}) => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const responsiveSize = isDesktop(layout) ? 'sm' : 'lg';
  const { locale, calendar } = getCalendarFormat();
  const [sortDirection, setSortDirection] = useState<SortDirection>('ASC');
  const backToDayButtonRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    backToDayButtonRef.current?.focus({ preventScroll: true });
  }, [hour]);

  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');

  const summaryHeading = useMemo(() => {
    const dayDate = new Date(`${isoDate}T00:00:00`);
    const formattedDate = formatInCalendar(
      dayDate,
      { weekday: 'long', month: 'short', day: 'numeric' },
      locale,
      calendar,
    );
    const startHourDate = new Date(
      calendarSelectedDate.year(),
      calendarSelectedDate.month(),
      calendarSelectedDate.date(),
      hour,
    );
    const endHourDate = new Date(
      calendarSelectedDate.year(),
      calendarSelectedDate.month(),
      calendarSelectedDate.date(),
      hour + 1,
    );
    const hourFormatter = new Intl.DateTimeFormat(locale, { hour: 'numeric' });
    const formattedStartHour = hourFormatter.format(startHourDate);
    const formattedEndHour = hourFormatter.format(endHourDate);

    return t('busyHourTableHeader', '{{date}} · {{startHour}} – {{endHour}} · {{count}} appointments', {
      date: formattedDate,
      startHour: formattedStartHour,
      endHour: formattedEndHour,
      count: appointments.length,
      defaultValue_one: '{{date}} · {{startHour}} – {{endHour}} · {{count}} appointment',
    });
  }, [appointments.length, calendar, calendarSelectedDate, hour, isoDate, locale, t]);

  const statusLabels: Record<string, string> = useMemo(
    () => ({
      [AppointmentStatus.REQUESTED]: t('Requested', 'Requested'),
      [AppointmentStatus.SCHEDULED]: t('Scheduled', 'Scheduled'),
      [AppointmentStatus.CHECKEDIN]: t('CheckedIn', 'Checked in'),
      [AppointmentStatus.COMPLETED]: t('Completed', 'Completed'),
      [AppointmentStatus.CANCELLED]: t('Cancelled', 'Cancelled'),
      [AppointmentStatus.MISSED]: t('Missed', 'Missed'),
    }),
    [t],
  );

  const sortedAppointments = useMemo(
    () => sortAppointmentsByTime(appointments, sortDirection),
    [appointments, sortDirection],
  );

  const handleToggleTimeSort = useCallback(() => {
    setSortDirection((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
  }, []);

  const translateTimeSortHeader = useCallback(
    (_messageId: 'carbon.table.header.icon.description', args?: { sortDirection?: string }) =>
      args?.sortDirection === 'ASC'
        ? t('sortTimeDescending', 'Click to sort time descending')
        : t('sortTimeAscending', 'Click to sort time ascending'),
    [t],
  );

  return (
    <div className={styles.container} data-testid={`busy-hour-table-view-${hour}`}>
      <div className={styles.busyHourHeader}>
        <Button
          ref={backToDayButtonRef}
          kind="ghost"
          size="sm"
          renderIcon={ArrowLeft}
          onClick={onBackToDay}
          className={styles.backToDayButton}>
          <span>{t('backToDay', 'Back to day')}</span>
        </Button>
        <h3 className={styles.busyHourTitle}>{summaryHeading}</h3>
      </div>

      <div className={styles.busyHourTableWrapper}>
        <TableContainer>
          <Table
            size={responsiveSize}
            useZebraStyles
            isSortable
            aria-label={t('appointmentsTable', 'Appointments table')}>
            <TableHead>
              <TableRow>
                <TableHeader>{t('patient', 'Patient')}</TableHeader>
                <TableHeader
                  isSortable
                  isSortHeader
                  sortDirection={sortDirection}
                  translateWithId={translateTimeSortHeader}
                  onClick={handleToggleTimeSort}>
                  {t('time', 'Time')}
                </TableHeader>
                <TableHeader>{t('provider', 'Provider')}</TableHeader>
                <TableHeader>{t('service', 'Service')}</TableHeader>
                <TableHeader>{t('status', 'Status')}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedAppointments.map((appointment, index) => {
                const patientName = appointment.patient?.name?.trim() || '--';
                const serviceName = appointment.service?.name?.trim() || '--';
                const serviceColor = resolveServiceColor(appointment.service, serviceColorMap);
                const tagType = appointment.status
                  ? (STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE)
                  : DEFAULT_STATUS_TAG_TYPE;

                return (
                  <TableRow key={appointment.uuid || `busy-hour-row-${index}`}>
                    <TableCell>{patientName}</TableCell>
                    <TableCell>{formatAppointmentTimeRange(appointment, locale)}</TableCell>
                    <TableCell>{formatActiveProviders(appointment.providers)}</TableCell>
                    <TableCell>
                      <span className={styles.serviceCell}>
                        <span
                          className={styles.serviceSwatch}
                          style={serviceColor ? { backgroundColor: serviceColor } : undefined}
                          data-testid={`busy-hour-service-swatch-${appointment.uuid}`}
                          aria-hidden="true"
                        />
                        <span>{serviceName}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      {appointment.status ? (
                        <Tag type={tagType} size="sm" data-testid={`busy-hour-status-tag-${appointment.uuid}`}>
                          {statusLabels[appointment.status] ?? appointment.status}
                        </Tag>
                      ) : (
                        '--'
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </div>
    </div>
  );
};

export default DailyBusyHourTable;
