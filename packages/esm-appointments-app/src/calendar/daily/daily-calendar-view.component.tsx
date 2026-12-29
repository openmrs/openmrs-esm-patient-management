import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Button, InlineLoading, InlineNotification, Tooltip } from '@carbon/react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import { appointmentDetailsWorkspace } from '../../constants';
import { type Appointment, type AppointmentsCalendarFilters } from '../../types';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { useAppointmentsStore } from '../../store';
import { CALENDAR_HOURS, formatHourLabel } from '../utils/calendar-colors';
import {
  type DailyHourSlot,
  getAppointmentEndTime,
  getTimeRange,
  groupAppointmentsByHour,
  splitSummarizedAppointments,
  toValidDate,
} from './daily-calendar-utils';
import DailyBusyHourTable from './daily-busy-hour-table.component';
import DailyHourSummaryCard from './daily-hour-summary-card.component';
import styles from './daily-calendar-view.scss';

const HOUR_HEIGHT = 60;
const MIN_CARD_HEIGHT = 24;
const SHORT_APPOINTMENT_MINS = 45;
const MINUTES_PER_DAY = 24 * 60;

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
  filters?: AppointmentsCalendarFilters;
  onServiceFilterChange?: (selectedServiceUuids: Array<string>) => void;
}

export interface PlacedAppointment {
  appointment: Appointment;
  startMin: number;
  endMin: number;
  visualEndMin: number;
  col: number;
  totalCols: number;
}

type TimelineSegment =
  | { type: 'empty'; startHour: number; endHour: number }
  | { type: 'occupied'; startHour: number; endHour: number; appointments: Array<PlacedAppointment> }
  | { type: 'summary'; slot: DailyHourSlot };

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

function getProviderName(appointment: Appointment): string {
  return appointment.providers?.[0]?.name ?? '—';
}

function toMinuteOfDay(ms: number, dayStartMs: number, dayEndMs: number): number {
  if (ms <= dayStartMs) {
    return 0;
  }
  if (ms >= dayEndMs) {
    return MINUTES_PER_DAY;
  }
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

/**
 * Clamps an appointment interval to a timeline segment and computes its vertical position and height.
 */
function getBoxPosition(startMin: number, endMin: number, segmentStartMin: number, segmentEndMin: number) {
  const visibleStart = Math.max(startMin, segmentStartMin);
  const visibleMins = Math.max(0, Math.min(endMin, segmentEndMin) - visibleStart);
  return {
    visibleMins,
    top: ((visibleStart - segmentStartMin) * HOUR_HEIGHT) / 60,
    height: Math.max(MIN_CARD_HEIGHT, (visibleMins * HOUR_HEIGHT) / 60),
  };
}

export function layoutAppointments(
  appointments: Array<Appointment>,
  dayStartMs: number,
  dayEndMs: number,
): Array<PlacedAppointment> {
  const normalized: Array<PlacedAppointment> = [];

  for (const appointment of appointments) {
    const startDate = toValidDate(appointment.startDateTime);
    if (!startDate) {
      continue;
    }
    const rawStartMs = startDate.getTime();
    const rawEndMs = getAppointmentEndTime(appointment, rawStartMs);
    if (rawStartMs >= dayEndMs || rawEndMs <= dayStartMs) {
      continue;
    }

    const startMin = toMinuteOfDay(rawStartMs, dayStartMs, dayEndMs);
    const clampedEnd = toMinuteOfDay(rawEndMs, dayStartMs, dayEndMs);
    if (startMin >= MINUTES_PER_DAY || clampedEnd <= 0) {
      continue;
    }

    const elapsedMins = Math.max(1, (Math.min(rawEndMs, dayEndMs) - Math.max(rawStartMs, dayStartMs)) / 60_000);
    const endMin = Math.min(MINUTES_PER_DAY, Math.max(clampedEnd, startMin + elapsedMins));
    const visualEndMin = Math.max(endMin, startMin + (MIN_CARD_HEIGHT * 60) / HOUR_HEIGHT);

    normalized.push({
      appointment,
      startMin,
      endMin,
      visualEndMin,
      col: 0,
      totalCols: 1,
    });
  }

  normalized.sort((a, b) => a.startMin - b.startMin || a.visualEndMin - b.visualEndMin);

  // Partition into connected overlap clusters using visualEndMin so min-height cards don't overlap vertically.
  let clusterStart = 0;
  while (clusterStart < normalized.length) {
    let clusterEndMin = normalized[clusterStart].visualEndMin;
    let clusterEndIdx = clusterStart + 1;

    while (clusterEndIdx < normalized.length && normalized[clusterEndIdx].startMin < clusterEndMin) {
      clusterEndMin = Math.max(clusterEndMin, normalized[clusterEndIdx].visualEndMin);
      clusterEndIdx++;
    }

    const colEnds: Array<number> = [];
    for (let i = clusterStart; i < clusterEndIdx; i++) {
      const item = normalized[i];
      let col = colEnds.findIndex((end) => end <= item.startMin);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.visualEndMin);
      } else {
        colEnds[col] = item.visualEndMin;
      }
      item.col = col;
    }

    const totalCols = colEnds.length;
    for (let i = clusterStart; i < clusterEndIdx; i++) {
      normalized[i].totalCols = totalCols;
    }

    clusterStart = clusterEndIdx;
  }

  return normalized;
}

function buildSegments(
  placed: Array<PlacedAppointment>,
  summarizedSlotByHour: Map<number, DailyHourSlot>,
): Array<TimelineSegment> {
  const occupiedHours = new Set<number>();
  for (const item of placed) {
    const firstHour = Math.min(23, Math.floor(item.startMin / 60));
    const lastHour = Math.min(23, Math.floor(Math.max(item.startMin, item.endMin - 0.001) / 60));
    for (let h = firstHour; h <= lastHour; h++) {
      if (!summarizedSlotByHour.has(h)) {
        occupiedHours.add(h);
      }
    }
  }

  const segments: Array<TimelineSegment> = [];
  let i = 0;
  while (i < CALENDAR_HOURS.length) {
    const startHour = CALENDAR_HOURS[i];
    const summarySlot = summarizedSlotByHour.get(startHour);
    if (summarySlot) {
      segments.push({ type: 'summary', slot: summarySlot });
      i++;
      continue;
    }

    const isOccupied = occupiedHours.has(startHour);
    let endHour = startHour;
    while (
      i + 1 < CALENDAR_HOURS.length &&
      !summarizedSlotByHour.has(CALENDAR_HOURS[i + 1]) &&
      occupiedHours.has(CALENDAR_HOURS[i + 1]) === isOccupied
    ) {
      i++;
      endHour = CALENDAR_HOURS[i];
    }

    if (isOccupied) {
      const segStartMin = startHour * 60;
      const segEndMin = (endHour + 1) * 60;
      segments.push({
        type: 'occupied',
        startHour,
        endHour,
        appointments: placed.filter((item) => item.endMin > segStartMin && item.startMin < segEndMin),
      });
    } else {
      segments.push({ type: 'empty', startHour, endHour });
    }
    i++;
  }

  return segments;
}

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({
  calendarSelectedDate,
  serviceColorMap,
  filters,
  onServiceFilterChange,
}) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const dayStartMs = calendarSelectedDate.startOf('day').valueOf();
  const dayEndMs = calendarSelectedDate.add(1, 'day').startOf('day').valueOf();
  const { appointments, isLoading, error } = useAppointmentsByDate(isoDate, filters);
  const { calendarServiceUuids: storeServiceUuids, setCalendarServiceUuids } = useAppointmentsStore();
  const activeServiceUuids = useMemo(
    () => filters?.serviceUuids ?? storeServiceUuids ?? [],
    [filters?.serviceUuids, storeServiceUuids],
  );
  const updateServiceFilter = onServiceFilterChange ?? setCalendarServiceUuids;

  const handleSelectService = useCallback(
    (serviceUuid: string) => {
      const normalizedUuid = serviceUuid.trim();
      if (!normalizedUuid) {
        return;
      }
      const nextUuids = activeServiceUuids.some((uuid) => uuid.trim() === normalizedUuid)
        ? activeServiceUuids.filter((uuid) => uuid.trim() !== normalizedUuid)
        : [...activeServiceUuids, normalizedUuid];
      updateServiceFilter(nextUuids);
    },
    [activeServiceUuids, updateServiceFilter],
  );
  const [expandedHours, setExpandedHours] = useState<Set<number>>(() => new Set());
  const [selectedBusyHour, setSelectedBusyHour] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const openInTableButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const openInTableRefCallbacks = useRef<Map<number, (node: HTMLButtonElement | null) => void>>(new Map());
  const savedOriginTopRef = useRef<number | null>(null);
  const shouldScrollTableIntoViewRef = useRef(false);
  const lastReturnedBusyHourRef = useRef<number | null>(null);

  const handleSelectAppointment = useCallback((appointment: Appointment) => {
    launchWorkspace2(appointmentDetailsWorkspace, { appointment });
  }, []);

  const hourSlots = useMemo(
    () => groupAppointmentsByHour(appointments, { dayStartMs, dayEndMs }),
    [appointments, dayStartMs, dayEndMs],
  );

  const segments = useMemo(() => {
    const { summarizedSlotByHour, timelineAppointments } = splitSummarizedAppointments(hourSlots, appointments);
    const placed = layoutAppointments(timelineAppointments, dayStartMs, dayEndMs);
    return buildSegments(placed, summarizedSlotByHour);
  }, [appointments, dayStartMs, dayEndMs, hourSlots]);

  const toggleStretch = (startHour: number) => {
    setExpandedHours((prev) => {
      const next = new Set(prev);
      if (next.has(startHour)) {
        next.delete(startHour);
      } else {
        next.add(startHour);
      }
      return next;
    });
  };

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
    setExpandedHours(new Set());
    setSelectedBusyHour(null);
    savedOriginTopRef.current = null;
    shouldScrollTableIntoViewRef.current = false;
    lastReturnedBusyHourRef.current = null;
  }, [isoDate]);

  const handleOpenInTable = useCallback((hour: number) => {
    const originButton = openInTableButtonRefs.current.get(hour);
    savedOriginTopRef.current = originButton ? originButton.getBoundingClientRect().top : null;
    shouldScrollTableIntoViewRef.current = true;
    lastReturnedBusyHourRef.current = null;
    setSelectedBusyHour(hour);
  }, []);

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

  if (error) {
    return (
      <div className={styles.container}>
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title={t('errorLoadingAppointments', 'Error loading appointments')}
          subtitle={error.message}
        />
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
          onSelectAppointment={handleSelectAppointment}
          onBackToDay={handleBackToDay}
        />
      ) : activeServiceUuids.length > 0 && appointments.length === 0 ? (
        <div className={styles.container}>
          <div className={styles.emptyFilterNotice}>
            <p className={styles.emptyFilterText}>
              {t('noAppointmentsForSelectedService', 'No appointments scheduled for the selected service')}
            </p>
          </div>
        </div>
      ) : (
        <div className={styles.container}>
          {segments.map((segment) => {
            if (segment.type === 'empty') {
              const isExpanded = expandedHours.has(segment.startHour);
              const rangeLabel = t('emptyHoursRange', '{{start}} – {{end}} · No appointments', {
                start: formatHourLabel(segment.startHour),
                end: formatHourLabel((segment.endHour + 1) % 24),
              });

              if (!isExpanded) {
                return (
                  <div key={`empty-${segment.startHour}`} className={styles.collapsedRow}>
                    <span className={styles.collapsedLabel}>{rangeLabel}</span>
                    <Button kind="ghost" size="sm" onClick={() => toggleStretch(segment.startHour)}>
                      {t('expand', 'Expand')}
                    </Button>
                  </div>
                );
              }

              const hours = CALENDAR_HOURS.slice(segment.startHour, segment.endHour + 1);
              return (
                <div key={`empty-${segment.startHour}`} className={styles.expandedGroup}>
                  <div className={styles.collapsedRow}>
                    <span className={styles.collapsedLabel}>{rangeLabel}</span>
                    <Button kind="ghost" size="sm" onClick={() => toggleStretch(segment.startHour)}>
                      {t('collapse', 'Collapse')}
                    </Button>
                  </div>
                  {hours.map((hr) => (
                    <div
                      key={hr}
                      className={styles.emptyHourRow}
                      data-testid={`empty-hour-${hr}`}
                      style={{ height: `${HOUR_HEIGHT}px` }}>
                      <div className={styles.hourLabel}>{formatHourLabel(hr)}</div>
                      <div className={styles.emptyHourSlot} />
                    </div>
                  ))}
                </div>
              );
            }

            if (segment.type === 'summary') {
              const { slot } = segment;
              return (
                <div key={`summary-${slot.hour}`} className={styles.summaryHourRow}>
                  <div className={styles.hourLabel}>{formatHourLabel(slot.hour)}</div>
                  <div className={styles.summaryHourSlot}>
                    <DailyHourSummaryCard
                      hour={slot.hour}
                      appointments={slot.appointments}
                      peakConcurrentCount={slot.peakConcurrentCount}
                      serviceColorMap={serviceColorMap}
                      selectedServiceUuids={activeServiceUuids}
                      onSelectService={handleSelectService}
                      onOpenInTable={handleOpenInTable}
                      openInTableRef={getOpenInTableRef(slot.hour)}
                    />
                  </div>
                </div>
              );
            }

            const hours = CALENDAR_HOURS.slice(segment.startHour, segment.endHour + 1);
            const segmentStartMin = segment.startHour * 60;
            const segmentEndMin = (segment.endHour + 1) * 60;
            const totalHeight = hours.length * HOUR_HEIGHT;
            const trackHeight = segment.appointments.reduce((max, item) => {
              const { top, height } = getBoxPosition(item.startMin, item.endMin, segmentStartMin, segmentEndMin);
              return Math.max(max, top + height);
            }, totalHeight);

            return (
              <div key={`occ-${segment.startHour}`} className={styles.timelineSection}>
                <div className={styles.hourLabelsColumn}>
                  {hours.map((hr) => (
                    <div key={hr} className={styles.timelineHourLabel} style={{ height: `${HOUR_HEIGHT}px` }}>
                      {formatHourLabel(hr)}
                    </div>
                  ))}
                </div>
                <div
                  className={styles.timelineTrack}
                  data-testid={`timeline-track-${segment.startHour}`}
                  style={{ height: `${trackHeight}px` }}>
                  {hours.map((hr) => (
                    <div key={hr} className={styles.timelineGridRow} style={{ height: `${HOUR_HEIGHT}px` }} />
                  ))}
                  {segment.appointments.map((item) => (
                    <AppointmentBox
                      key={item.appointment.uuid}
                      item={item}
                      segmentStartMin={segmentStartMin}
                      segmentEndMin={segmentEndMin}
                      serviceColorMap={serviceColorMap}
                      onSelectAppointment={handleSelectAppointment}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface AppointmentBoxProps {
  item: PlacedAppointment;
  segmentStartMin: number;
  segmentEndMin: number;
  serviceColorMap?: Map<string, string>;
  onSelectAppointment: (appointment: Appointment) => void;
}

const AppointmentBox: React.FC<AppointmentBoxProps> = ({
  item,
  segmentStartMin,
  segmentEndMin,
  serviceColorMap,
  onSelectAppointment,
}) => {
  const { appointment, startMin, endMin, col, totalCols } = item;
  const color = serviceColorMap?.get(appointment.service?.uuid ?? '');
  const { visibleMins, top, height } = getBoxPosition(startMin, endMin, segmentStartMin, segmentEndMin);
  const isShort = visibleMins <= SHORT_APPOINTMENT_MINS;
  const leftPct = (col / totalCols) * 100;
  const widthPct = (1 / totalCols) * 100;

  const patientName = appointment.patient.name;
  const timeRange = getTimeRange(appointment);
  const providerName = getProviderName(appointment);
  const fullLabel = `${patientName}, ${timeRange}, ${providerName}`;

  return (
    <div
      className={classNames(styles.card, color && styles.cardTinted)}
      data-testid={`appointment-card-${appointment.uuid}`}
      data-compact={isShort ? 'true' : 'false'}
      style={
        {
          top: `${top}px`,
          height: `${height}px`,
          left: `calc(${leftPct}% + 2px)`,
          width: `calc(${widthPct}% - 4px)`,
          borderLeftColor: color,
          ...(color ? { '--service-color': color } : {}),
        } as React.CSSProperties
      }>
      <Tooltip label={fullLabel} align="bottom" autoAlign closeOnActivation className={styles.cardTooltip}>
        <button
          type="button"
          className={classNames(styles.cardContent, isShort && styles.cardCompact)}
          onClick={() => onSelectAppointment(appointment)}>
          {isShort ? (
            <span className={styles.compactText}>
              <span className={styles.cardName}>{patientName}</span>
              {' · '}
              <span className={styles.cardMeta}>{timeRange}</span>
              {' · '}
              <span className={styles.cardMeta}>{providerName}</span>
            </span>
          ) : (
            <>
              <span className={styles.cardName}>{patientName}</span>
              <span className={styles.cardMeta}>
                {timeRange} · {providerName}
              </span>
            </>
          )}
        </button>
      </Tooltip>
    </div>
  );
};

export default DailyCalendarView;
