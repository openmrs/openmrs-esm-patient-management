import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  DataTable,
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
import { ConfigurableLink, isDesktop, useConfig, useLayoutType } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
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

const DEFAULT_PATIENT_CHART_URL = '${openmrsSpaBase}/patient/${patientUuid}/chart';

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
  const { customPatientChartUrl } = useConfig<ConfigObject>();
  const patientChartUrl = customPatientChartUrl || DEFAULT_PATIENT_CHART_URL;
  const { locale, calendar } = getCalendarFormat();
  const [sortDirection, setSortDirection] = useState<SortDirection>('ASC');
  const backToDayButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setSortDirection('ASC');
  }, [hour]);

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

  const headers = useMemo(
    () => [
      { key: 'patient', header: t('patient', 'Patient') },
      { key: 'time', header: t('time', 'Time') },
      { key: 'provider', header: t('provider', 'Provider') },
      { key: 'service', header: t('service', 'Service') },
      { key: 'status', header: t('status', 'Status') },
    ],
    [t],
  );

  const { appointmentsById, tableRows } = useMemo(() => {
    const byId = new Map<string, Appointment>();
    const rows = sortedAppointments.map((appointment, index) => {
      const rowId = appointment.uuid || `busy-hour-row-${index}`;
      byId.set(rowId, appointment);
      return {
        id: rowId,
        patient: appointment.patient?.name || '--',
        time: formatAppointmentTimeRange(appointment),
        provider: formatActiveProviders(appointment.providers),
        service: appointment.service?.name || '--',
        status: appointment.status ? (statusLabels[appointment.status] ?? appointment.status) : '--',
      };
    });

    return { appointmentsById: byId, tableRows: rows };
  }, [sortedAppointments, statusLabels]);

  const renderCellContent = useCallback(
    (columnKey: string, cellValue: React.ReactNode, appointment?: Appointment) => {
      if (!appointment) {
        return cellValue;
      }

      switch (columnKey) {
        case 'patient': {
          const patientName = appointment.patient?.name?.trim();
          const patientUuid = appointment.patient?.uuid;
          if (!patientName) {
            return '--';
          }
          if (!patientUuid) {
            return patientName;
          }
          return (
            <ConfigurableLink className={styles.patientLink} to={patientChartUrl} templateParams={{ patientUuid }}>
              {patientName}
            </ConfigurableLink>
          );
        }
        case 'service': {
          const serviceName = appointment.service?.name?.trim() || '--';
          const serviceColor = resolveServiceColor(appointment.service, serviceColorMap);
          return (
            <span className={styles.serviceCell}>
              <span
                className={styles.serviceSwatch}
                style={serviceColor ? { backgroundColor: serviceColor } : undefined}
                data-testid={`busy-hour-service-swatch-${appointment.uuid}`}
                aria-hidden="true"
              />
              <span>{serviceName}</span>
            </span>
          );
        }
        case 'status': {
          if (!appointment.status) {
            return '--';
          }
          const tagType = STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE;
          const label = statusLabels[appointment.status] ?? appointment.status;
          return (
            <Tag type={tagType} size="sm" data-testid={`busy-hour-status-tag-${appointment.uuid}`}>
              {label}
            </Tag>
          );
        }
        default:
          return cellValue;
      }
    },
    [patientChartUrl, serviceColorMap, statusLabels],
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
        <DataTable rows={tableRows} headers={headers} size={responsiveSize} useZebraStyles>
          {({ rows, headers: tableHeaders, getHeaderProps, getRowProps, getTableProps, getTableContainerProps }) => (
            <TableContainer {...getTableContainerProps()}>
              <Table {...getTableProps()} isSortable aria-label={t('appointmentsTable', 'Appointments table')}>
                <TableHead>
                  <TableRow>
                    {tableHeaders.map((header) => {
                      if (header.key === 'time') {
                        const { key, ...headerProps } = getHeaderProps({ header, isSortable: true });
                        return (
                          <TableHeader
                            key={key}
                            {...headerProps}
                            isSortHeader
                            sortDirection={sortDirection}
                            translateWithId={translateTimeSortHeader}
                            onClick={handleToggleTimeSort}>
                            {header.header}
                          </TableHeader>
                        );
                      }

                      const { key, ...headerProps } = getHeaderProps({ header, isSortable: false });
                      return (
                        <TableHeader key={key} {...headerProps}>
                          {header.header}
                        </TableHeader>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => {
                    const appointment = appointmentsById.get(row.id);
                    const { key, ...rowProps } = getRowProps({ row });
                    return (
                      <TableRow key={key} {...rowProps}>
                        {row.cells.map((cell) => (
                          <TableCell key={cell.id}>
                            {renderCellContent(cell.info.header, cell.value, appointment)}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DataTable>
      </div>
    </div>
  );
};

export default DailyBusyHourTable;
