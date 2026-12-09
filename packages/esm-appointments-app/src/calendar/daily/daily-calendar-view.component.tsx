import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Tag, InlineLoading } from '@carbon/react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatAMPM } from '../../helpers/functions';
import { type Appointment } from '../../types';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { STATUS_TAG_TYPES, DEFAULT_STATUS_TAG_TYPE, formatHourLabel } from '../utils/calendar-colors';
import { groupAppointmentsByHour, toValidDate } from './daily-calendar-utils';
import DailyBusyHourTable from './daily-busy-hour-table.component';
import DailyHourSummaryCard from './daily-hour-summary-card.component';
import styles from './daily-calendar-view.scss';

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
  onOpenInTable?: (hour: number, appointments: Array<Appointment>) => void;
}

function isVerticallyScrollable(element: HTMLElement): boolean {
  const { overflowY } = window.getComputedStyle(element);
  if (overflowY !== 'auto' && overflowY !== 'scroll' && overflowY !== 'overlay') {
    return false;
  }
  return element.clientHeight > 0 ? element.scrollHeight > element.clientHeight : true;
}

function scrollElementTopIntoView(element: HTMLElement): void {
  let current = element.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    if (isVerticallyScrollable(current)) {
      const containerTop = element.getBoundingClientRect().top;
      const parentTop = current.getBoundingClientRect().top;
      if (containerTop < parentTop) {
        current.scrollTop = Math.max(0, current.scrollTop + (containerTop - parentTop));
      }
      break;
    }
    current = current.parentElement;
  }

  const containerTop = element.getBoundingClientRect().top;
  if (containerTop < 0) {
    const windowScrollY = window.scrollY ?? window.pageYOffset ?? 0;
    window.scrollTo(window.scrollX ?? 0, Math.max(0, windowScrollY + containerTop));
  }
}

function restoreElementViewportTop(element: HTMLElement, targetTop: number, boundaryParent: HTMLElement | null): void {
  let delta = element.getBoundingClientRect().top - targetTop;
  if (Math.abs(delta) < 0.5) {
    return;
  }

  let current = boundaryParent?.parentElement ?? element.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    if (isVerticallyScrollable(current)) {
      const prevScrollTop = current.scrollTop;
      current.scrollTop = Math.max(0, prevScrollTop + delta);
      const applied = current.scrollTop - prevScrollTop;
      delta -= applied;
      if (Math.abs(delta) < 0.5) {
        return;
      }
    }
    current = current.parentElement;
  }

  if (Math.abs(delta) >= 0.5) {
    const windowScrollY = window.scrollY ?? window.pageYOffset ?? 0;
    window.scrollTo(window.scrollX ?? 0, Math.max(0, windowScrollY + delta));
  }
}

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({
  calendarSelectedDate,
  serviceColorMap,
  onOpenInTable,
}) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const { appointments, isLoading } = useAppointmentsByDate(isoDate);
  const [selectedBusyHour, setSelectedBusyHour] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const openInTableButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const openInTableRefCallbacks = useRef<Map<number, (node: HTMLButtonElement | null) => void>>(new Map());
  const savedOriginTopRef = useRef<number | null>(null);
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
      callback = (node: HTMLButtonElement | null) => {
        if (node) {
          openInTableButtonRefs.current.set(hour, node);
        } else {
          openInTableButtonRefs.current.delete(hour);
        }
      };
      openInTableRefCallbacks.current.set(hour, callback);
    }
    return callback;
  }, []);

  useEffect(() => {
    setSelectedBusyHour(null);
    savedOriginTopRef.current = null;
    shouldScrollTableIntoViewRef.current = false;
    lastReturnedBusyHourRef.current = null;
  }, [isoDate]);

  const handleOpenInTable = useCallback(
    (hour: number, hourAppointments: Array<Appointment>) => {
      if (onOpenInTable) {
        onOpenInTable(hour, hourAppointments);
        return;
      }

      const originButton = openInTableButtonRefs.current.get(hour);
      savedOriginTopRef.current = originButton ? originButton.getBoundingClientRect().top : null;
      shouldScrollTableIntoViewRef.current = true;
      lastReturnedBusyHourRef.current = null;
      setSelectedBusyHour(hour);
    },
    [onOpenInTable],
  );

  const handleBackToDay = useCallback(() => {
    lastReturnedBusyHourRef.current = selectedBusyHour;
    setSelectedBusyHour(null);
  }, [selectedBusyHour]);

  useLayoutEffect(() => {
    if (selectedBusyHour === null && lastReturnedBusyHourRef.current !== null) {
      const returnedHour = lastReturnedBusyHourRef.current;
      lastReturnedBusyHourRef.current = null;
      const savedOriginTop = savedOriginTopRef.current;
      savedOriginTopRef.current = null;

      const originButton = openInTableButtonRefs.current.get(returnedHour);
      if (originButton) {
        if (savedOriginTop !== null) {
          restoreElementViewportTop(originButton, savedOriginTop, containerRef.current);
        }
        originButton.focus({ preventScroll: true });
      } else {
        containerRef.current?.focus({ preventScroll: true });
      }
    } else if (selectedBusyHour !== null && shouldScrollTableIntoViewRef.current) {
      shouldScrollTableIntoViewRef.current = false;
      if (containerRef.current) {
        scrollElementTopIntoView(containerRef.current);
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
