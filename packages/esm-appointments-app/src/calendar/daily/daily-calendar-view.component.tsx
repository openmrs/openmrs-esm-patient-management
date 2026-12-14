import React, { useCallback, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { Button, InlineLoading, InlineNotification, Tooltip } from '@carbon/react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import { appointmentDetailsWorkspace } from '../../constants';
import { formatAMPM } from '../../helpers/functions';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { useAppointmentsStore } from '../../store';
import { type Appointment } from '../../types';
import { CALENDAR_HOURS, formatHourLabel } from '../utils/calendar-colors';
import { type DailyHourSlot, filterAppointmentsByServices, groupAppointmentsByHour } from './daily-calendar-utils';
import DailyHourSummaryCard from './daily-hour-summary-card.component';
import styles from './daily-calendar-view.scss';

const HOUR_HEIGHT = 60;
const MIN_CARD_HEIGHT = 24;
const SHORT_APPOINTMENT_MINS = 45;
const MINUTES_PER_DAY = 24 * 60;

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
  selectedServiceUuids?: Array<string>;
  onServiceFilterChange?: (selectedUuids: Array<string>) => void;
  onOpenInTable?: (hour: number, appointments: Array<Appointment>) => void;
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

function getProviderName(appointment: Appointment): string {
  return appointment.providers?.[0]?.name ?? '—';
}

function getTimeRange(appointment: Appointment): string {
  if (appointment.startDateTime == null) {
    return '—';
  }
  const start = formatAMPM(new Date(appointment.startDateTime));
  if (appointment.endDateTime == null) {
    return start;
  }
  return `${start} – ${formatAMPM(new Date(appointment.endDateTime))}`;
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

export function layoutAppointments(
  appointments: Array<Appointment>,
  dayStartMs: number,
  dayEndMs: number,
): Array<PlacedAppointment> {
  const normalized: Array<PlacedAppointment> = [];

  for (const appointment of appointments) {
    if (appointment.startDateTime == null) {
      continue;
    }
    const rawStartMs = appointment.startDateTime;
    const rawEndMs = appointment.endDateTime ?? rawStartMs + (appointment.service?.durationMins ?? 15) * 60_000;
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
  selectedServiceUuids: controlledSelectedServiceUuids,
  onServiceFilterChange,
  onOpenInTable,
}) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const dayStartMs = calendarSelectedDate.startOf('day').valueOf();
  const dayEndMs = calendarSelectedDate.add(1, 'day').startOf('day').valueOf();
  const { appointments, isLoading, error } = useAppointmentsByDate(isoDate);
  const { calendarServiceUuids: storeServiceUuids, setCalendarServiceUuids } = useAppointmentsStore();
  const [expandedHours, setExpandedHours] = useState<Set<number>>(() => new Set());

  const activeServiceUuids = useMemo(
    () => controlledSelectedServiceUuids ?? storeServiceUuids ?? [],
    [controlledSelectedServiceUuids, storeServiceUuids],
  );
  const updateServiceFilter = onServiceFilterChange ?? setCalendarServiceUuids;

  const filteredAppointments = useMemo(
    () => filterAppointmentsByServices(appointments, activeServiceUuids),
    [appointments, activeServiceUuids],
  );

  const handleSelectAppointment = useCallback((appointment: Appointment) => {
    launchWorkspace2(appointmentDetailsWorkspace, { appointment });
  }, []);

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

  useEffect(() => {
    setExpandedHours(new Set());
  }, [isoDate]);

  const hourSlots = useMemo(
    () => groupAppointmentsByHour(filteredAppointments, { dayStartMs, dayEndMs }),
    [filteredAppointments, dayStartMs, dayEndMs],
  );

  const segments = useMemo(() => {
    const summarizedSlotByHour = new Map<number, DailyHourSlot>();
    const summarizedAppointments = new Set<Appointment>();
    for (const slot of hourSlots) {
      if (slot.shouldSummarize) {
        summarizedSlotByHour.set(slot.hour, slot);
        for (const appointment of slot.appointments) {
          summarizedAppointments.add(appointment);
        }
      }
    }

    const timelineAppointments =
      summarizedAppointments.size > 0
        ? filteredAppointments.filter((appointment) => !summarizedAppointments.has(appointment))
        : filteredAppointments;

    const placed = layoutAppointments(timelineAppointments, dayStartMs, dayEndMs);
    return buildSegments(placed, summarizedSlotByHour);
  }, [filteredAppointments, dayStartMs, dayEndMs, hourSlots]);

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

  if (activeServiceUuids.length > 0 && appointments.length > 0 && filteredAppointments.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.emptyFilterNotice}>
          <p className={styles.emptyFilterText}>
            {t('noAppointmentsForSelectedService', 'No appointments scheduled for the selected service')}
          </p>
        </div>
      </div>
    );
  }

  return (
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
                  peakOverlapCount={slot.peakOverlapCount}
                  isoDate={isoDate}
                  serviceColorMap={serviceColorMap}
                  selectedServiceUuids={activeServiceUuids}
                  onSelectService={handleSelectService}
                  onOpenInTable={onOpenInTable}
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
          const clampedStart = Math.max(item.startMin, segmentStartMin);
          const clampedEnd = Math.min(item.endMin, segmentEndMin);
          const top = ((clampedStart - segmentStartMin) * HOUR_HEIGHT) / 60;
          const height = Math.max(MIN_CARD_HEIGHT, ((clampedEnd - clampedStart) * HOUR_HEIGHT) / 60);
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
            <div className={styles.timelineTrack} style={{ height: `${trackHeight}px` }}>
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
  const clampedStartMin = Math.max(startMin, segmentStartMin);
  const clampedEndMin = Math.min(endMin, segmentEndMin);
  const visibleMins = clampedEndMin - clampedStartMin;
  const isShort = visibleMins <= SHORT_APPOINTMENT_MINS;
  const top = ((clampedStartMin - segmentStartMin) * HOUR_HEIGHT) / 60;
  const height = Math.max(MIN_CARD_HEIGHT, (visibleMins * HOUR_HEIGHT) / 60);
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
