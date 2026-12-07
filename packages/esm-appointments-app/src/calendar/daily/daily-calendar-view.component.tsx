import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Tag, InlineLoading } from '@carbon/react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatAMPM } from '../../helpers/functions';
import { type Appointment } from '../../types';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { STATUS_TAG_TYPES, DEFAULT_STATUS_TAG_TYPE, formatHourLabel } from '../utils/calendar-colors';
import { groupAppointmentsByHour, resolveServiceColor, toValidDate } from './daily-calendar-utils';
import DailyBusyHourTable from './daily-busy-hour-table.component';
import DailyHourSummaryCard from './daily-hour-summary-card.component';
import styles from './daily-calendar-view.scss';

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
  onOpenInTable?: (hour: number, appointments: Array<Appointment>) => void;
  onBusyHourViewChange?: (isOpen: boolean) => void;
}

interface SavedScrollPosition {
  windowScrollY: number;
  ancestorScrolls: Array<{ element: HTMLElement; scrollTop: number }>;
}

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({
  calendarSelectedDate,
  serviceColorMap,
  onOpenInTable,
  onBusyHourViewChange,
}) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const { appointments, isLoading } = useAppointmentsByDate(isoDate);
  const [selectedBusyHour, setSelectedBusyHour] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const openInTableLinkRefs = useRef<Map<number, HTMLAnchorElement>>(new Map());
  const openInTableRefCallbacks = useRef<Map<number, (node: HTMLAnchorElement | null) => void>>(new Map());
  const savedScrollRef = useRef<SavedScrollPosition | null>(null);
  const shouldRestoreScrollRef = useRef(false);
  const shouldScrollTableIntoViewRef = useRef(false);
  const lastReturnedBusyHourRef = useRef<number | null>(null);

  const hourSlots = useMemo(() => groupAppointmentsByHour(appointments), [appointments]);

  const selectedBusyHourAppointments = useMemo(() => {
    if (selectedBusyHour === null) {
      return [];
    }
    return hourSlots.find((slot) => slot.hour === selectedBusyHour)?.appointments ?? [];
  }, [hourSlots, selectedBusyHour]);

  const getOpenInTableRef = useCallback((hour: number) => {
    let callback = openInTableRefCallbacks.current.get(hour);
    if (!callback) {
      callback = (node: HTMLAnchorElement | null) => {
        if (node) {
          openInTableLinkRefs.current.set(hour, node);
        } else {
          openInTableLinkRefs.current.delete(hour);
        }
      };
      openInTableRefCallbacks.current.set(hour, callback);
    }
    return callback;
  }, []);

  useEffect(() => {
    setSelectedBusyHour(null);
    savedScrollRef.current = null;
    shouldRestoreScrollRef.current = false;
    lastReturnedBusyHourRef.current = null;
    onBusyHourViewChange?.(false);
  }, [isoDate, onBusyHourViewChange]);

  const captureScrollPosition = useCallback((): SavedScrollPosition => {
    const ancestorScrolls: Array<{ element: HTMLElement; scrollTop: number }> = [];
    let current: HTMLElement | null = containerRef.current;

    while (current) {
      if (current.scrollTop > 0) {
        ancestorScrolls.push({ element: current, scrollTop: current.scrollTop });
      }
      current = current.parentElement;
    }

    return {
      windowScrollY: window.scrollY ?? window.pageYOffset ?? 0,
      ancestorScrolls,
    };
  }, []);

  const handleOpenInTable = useCallback(
    (hour: number, hourAppointments: Array<Appointment>) => {
      if (onOpenInTable) {
        onOpenInTable(hour, hourAppointments);
        return;
      }

      savedScrollRef.current = captureScrollPosition();
      shouldScrollTableIntoViewRef.current = true;
      lastReturnedBusyHourRef.current = null;
      setSelectedBusyHour(hour);
      onBusyHourViewChange?.(true);
    },
    [captureScrollPosition, onBusyHourViewChange, onOpenInTable],
  );

  const handleBackToDay = useCallback(() => {
    shouldRestoreScrollRef.current = true;
    lastReturnedBusyHourRef.current = selectedBusyHour;
    setSelectedBusyHour(null);
    onBusyHourViewChange?.(false);
  }, [onBusyHourViewChange, selectedBusyHour]);

  useLayoutEffect(() => {
    if (selectedBusyHour === null && shouldRestoreScrollRef.current) {
      shouldRestoreScrollRef.current = false;
      const saved = savedScrollRef.current;
      savedScrollRef.current = null;
      if (saved) {
        saved.ancestorScrolls.forEach(({ element, scrollTop }) => {
          element.scrollTop = scrollTop;
        });
        window.scrollTo(0, saved.windowScrollY);
      }

      const returnedHour = lastReturnedBusyHourRef.current;
      lastReturnedBusyHourRef.current = null;
      if (returnedHour !== null) {
        const originLink = openInTableLinkRefs.current.get(returnedHour);
        if (originLink) {
          originLink.focus({ preventScroll: true });
        } else {
          containerRef.current?.focus({ preventScroll: true });
        }
      }
    } else if (selectedBusyHour !== null && shouldScrollTableIntoViewRef.current) {
      shouldScrollTableIntoViewRef.current = false;
      const containerEl = containerRef.current;
      if (containerEl) {
        const saved = savedScrollRef.current;
        if (saved && saved.ancestorScrolls.length > 0) {
          saved.ancestorScrolls.forEach(({ element }) => {
            const elementTop = element.getBoundingClientRect().top;
            const containerTop = containerEl.getBoundingClientRect().top;
            if (containerTop < elementTop) {
              element.scrollTop = Math.max(0, element.scrollTop + (containerTop - elementTop));
            }
          });
        }
        const containerTop = containerEl.getBoundingClientRect().top;
        if (containerTop < 0) {
          window.scrollTo(0, Math.max(0, (window.scrollY ?? window.pageYOffset ?? 0) + containerTop));
        }
      }
    }
  }, [selectedBusyHour]);

  if (isLoading) {
    return (
      <div className={styles.container}>
        <InlineLoading description={t('loadingAppointments', 'Loading appointments…')} />
      </div>
    );
  }

  return (
    <div ref={containerRef} tabIndex={-1} className={styles.viewRoot} data-testid="daily-calendar-root">
      {selectedBusyHour !== null ? (
        <DailyBusyHourTable
          calendarSelectedDate={calendarSelectedDate}
          hour={selectedBusyHour}
          appointments={selectedBusyHourAppointments}
          serviceColorMap={serviceColorMap}
          onBackToDay={handleBackToDay}
        />
      ) : (
        <div className={styles.container}>
          {appointments.length === 0 && (
            <div className={styles.heading}>
              <p className={styles.subtitle}>{t('noAppointments', 'No appointments scheduled')}</p>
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
                    onOpenInTable={handleOpenInTable}
                    openInTableRef={getOpenInTableRef(hour)}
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
      )}
    </div>
  );
};

const DailyCard: React.FC<{ appointment: Appointment; serviceColorMap?: Map<string, string> }> = ({
  appointment,
  serviceColorMap,
}) => {
  const color = resolveServiceColor(appointment.service, serviceColorMap);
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
