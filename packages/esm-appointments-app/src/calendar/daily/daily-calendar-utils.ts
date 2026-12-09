import { type Dayjs } from 'dayjs';
import { formatTime } from '@openmrs/esm-framework';
import { type Appointment } from '../../types';
import { formatHourLabel, getFallbackServiceColor } from '../utils/calendar-colors';

export const HOURS_IN_DAY = 24;
export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = HOURS_IN_DAY * MINUTES_PER_HOUR;
export const HOUR_HEIGHT_PX = 120;
export const PX_PER_MINUTE = HOUR_HEIGHT_PX / MINUTES_PER_HOUR;
export const MIN_CARD_HEIGHT_PX = 20;
export const COMPACT_CARD_THRESHOLD_PX = 38;
export const CARD_VERTICAL_GAP_PX = 2;
export const MIN_VISUAL_DURATION_MINUTES = MIN_CARD_HEIGHT_PX / PX_PER_MINUTE;
export const DEFAULT_FALLBACK_DURATION_MINUTES = 15;
export const COLUMN_GAP_PX = 8;

export interface PositionedAppointment {
  appointment: Appointment;
  startMinutes: number;
  clampedEndMinutes: number;
  displayEndMs: number | null;
  column: number;
  totalColumns: number;
  durationMinutes: number;
}

export interface EmptyTimelineSection {
  type: 'empty';
  id: string;
  startHour: number;
  endHour: number;
  hours: ReadonlyArray<number>;
  rangeLabel: string;
}

export interface ActiveTimelineSection {
  type: 'active';
  id: string;
  startHour: number;
  endHour: number;
  hours: ReadonlyArray<number>;
  appointments: ReadonlyArray<PositionedAppointment>;
}

export type TimelineSection = EmptyTimelineSection | ActiveTimelineSection;

interface NormalizedAppointment {
  appointment: Appointment;
  startMinutes: number;
  clampedEndMinutes: number;
  layoutEndMinutes: number;
  displayEndMs: number | null;
  durationMinutes: number;
}

/**
 * Formats a Date as a clock label using the active OpenMRS locale.
 */
export function formatCompactTime(date: Date): string {
  return formatTime(date);
}

/**
 * Formats an appointment's start and optional end timestamp as a range string.
 */
export function formatAppointmentTimeRange(startMs: number, endMs: number | null): string {
  const startText = formatCompactTime(new Date(startMs));

  if (endMs != null && endMs > startMs) {
    return `${startText} – ${formatCompactTime(new Date(endMs))}`;
  }

  return startText;
}

/**
 * Resolves the primary display name for an appointment's provider from the
 * `providers` array or `provider` resource.
 */
export function getAppointmentProviderName(appointment: Appointment): string | null {
  const acceptedProvider = appointment.providers?.find((p) => p.response === 'ACCEPTED');
  const candidate = acceptedProvider ?? appointment.providers?.[0] ?? appointment.provider;

  if (!candidate) {
    return null;
  }

  const candidateRecord = candidate as {
    name?: string;
    display?: string;
    person?: { display?: string };
  };

  return candidateRecord.name || candidateRecord.display || candidateRecord.person?.display || null;
}

/**
 * Resolves the service color for an appointment, reusing the shared service color
 * map and falling back to service.color or a deterministic UUID hash color.
 */
export function getAppointmentServiceColor(
  appointment: Appointment,
  serviceColorMap?: Map<string, string>,
): string | undefined {
  const serviceUuid = appointment.service?.uuid ?? '';
  if (serviceUuid && serviceColorMap?.has(serviceUuid)) {
    return serviceColorMap.get(serviceUuid);
  }
  if (appointment.service?.color) {
    return appointment.service.color;
  }
  return serviceUuid ? getFallbackServiceColor(serviceUuid) : undefined;
}

function normalizeDayAppointments(
  appointments: ReadonlyArray<Appointment>,
  selectedDate: Dayjs,
): Array<NormalizedAppointment> {
  const dayStartMs = selectedDate.startOf('day').valueOf();
  const dayEndMs = selectedDate.add(1, 'day').startOf('day').valueOf();

  const normalized: Array<NormalizedAppointment> = [];

  for (const appointment of appointments) {
    if (appointment.startDateTime == null) {
      continue;
    }

    if (appointment.startDateTime < dayStartMs || appointment.startDateTime >= dayEndMs) {
      continue;
    }

    const startDate = new Date(appointment.startDateTime);
    const startMinutes = startDate.getHours() * 60 + startDate.getMinutes() + startDate.getSeconds() / 60;

    let rawDurationMinutes: number;
    let displayEndMs: number | null;

    if (appointment.endDateTime != null && appointment.endDateTime > appointment.startDateTime) {
      const endDate = new Date(appointment.endDateTime);
      const startDay = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      const endDay = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
      const dayOffset = (endDay - startDay) / 86400000;
      const endMinutes =
        dayOffset * MINUTES_PER_DAY +
        endDate.getHours() * MINUTES_PER_HOUR +
        endDate.getMinutes() +
        endDate.getSeconds() / 60;
      rawDurationMinutes = Math.max(0, endMinutes - startMinutes);
      displayEndMs = appointment.endDateTime;
    } else if (appointment.service?.durationMins && appointment.service.durationMins > 0) {
      rawDurationMinutes = appointment.service.durationMins;
      displayEndMs = appointment.startDateTime + rawDurationMinutes * 60000;
    } else {
      rawDurationMinutes = DEFAULT_FALLBACK_DURATION_MINUTES;
      displayEndMs = null;
    }

    const clampedEndMinutes = Math.min(startMinutes + rawDurationMinutes, MINUTES_PER_DAY);
    const visualStart = Math.min(startMinutes, MINUTES_PER_DAY - MIN_VISUAL_DURATION_MINUTES);
    const visibleDuration = Math.max(clampedEndMinutes - startMinutes, MIN_VISUAL_DURATION_MINUTES);
    const layoutEndMinutes = Math.min(MINUTES_PER_DAY, visualStart + visibleDuration);

    normalized.push({
      appointment,
      startMinutes,
      clampedEndMinutes,
      layoutEndMinutes,
      displayEndMs,
      durationMinutes: Math.max(clampedEndMinutes - startMinutes, 0),
    });
  }

  normalized.sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    if (b.layoutEndMinutes !== a.layoutEndMinutes) {
      return b.layoutEndMinutes - a.layoutEndMinutes;
    }
    return a.appointment.uuid.localeCompare(b.appointment.uuid);
  });

  return normalized;
}

/**
 * Assigns overlap columns to appointments using connected overlap clusters and
 * greedy chronological column placement so simultaneous and partially overlapping
 * appointments render side by side without hiding any behind another.
 */
export function layoutDayAppointments(
  appointments: ReadonlyArray<Appointment>,
  selectedDate: Dayjs,
): Array<PositionedAppointment> {
  const sorted = normalizeDayAppointments(appointments, selectedDate);
  if (sorted.length === 0) {
    return [];
  }

  const clusters: Array<Array<NormalizedAppointment>> = [];
  let currentCluster: Array<NormalizedAppointment> = [];
  let clusterMaxEnd = -1;

  for (const item of sorted) {
    const visualStart = Math.min(item.startMinutes, MINUTES_PER_DAY - MIN_VISUAL_DURATION_MINUTES);
    if (currentCluster.length === 0 || visualStart < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.layoutEndMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.layoutEndMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: Array<PositionedAppointment> = [];

  for (const cluster of clusters) {
    const columnEnds: Array<number> = [];
    const assigned: Array<{ item: NormalizedAppointment; column: number }> = [];

    for (const item of cluster) {
      const visualStart = Math.min(item.startMinutes, MINUTES_PER_DAY - MIN_VISUAL_DURATION_MINUTES);
      let colIndex = columnEnds.findIndex((endMin) => endMin <= visualStart);
      if (colIndex === -1) {
        colIndex = columnEnds.length;
        columnEnds.push(item.layoutEndMinutes);
      } else {
        columnEnds[colIndex] = item.layoutEndMinutes;
      }
      assigned.push({ item, column: colIndex });
    }

    const totalColumns = columnEnds.length;
    for (const { item, column } of assigned) {
      positioned.push({
        appointment: item.appointment,
        startMinutes: item.startMinutes,
        clampedEndMinutes: item.clampedEndMinutes,
        displayEndMs: item.displayEndMs,
        column,
        totalColumns,
        durationMinutes: item.durationMinutes,
      });
    }
  }

  return positioned;
}

/**
 * Partitions the 24-hour day into alternating active hour segments and foldable
 * empty-hour intervals. Any hour overlapped by an appointment stays active so
 * multi-hour or boundary-crossing appointments remain intact in one segment.
 */
export function buildTimelineSections(
  positionedAppointments: ReadonlyArray<PositionedAppointment>,
): Array<TimelineSection> {
  const activeHours = new Set<number>();

  for (const item of positionedAppointments) {
    const effectiveEnd = Math.max(item.clampedEndMinutes, item.startMinutes + 0.001);
    for (let hour = 0; hour < HOURS_IN_DAY; hour++) {
      const hourStart = hour * MINUTES_PER_HOUR;
      const hourEnd = (hour + 1) * MINUTES_PER_HOUR;
      if (item.startMinutes < hourEnd && effectiveEnd > hourStart) {
        activeHours.add(hour);
      }
    }
  }

  const sections: Array<TimelineSection> = [];
  let hour = 0;

  while (hour < HOURS_IN_DAY) {
    const isActive = activeHours.has(hour);
    const startHour = hour;
    const hours: Array<number> = [];

    while (hour < HOURS_IN_DAY && activeHours.has(hour) === isActive) {
      hours.push(hour);
      hour++;
    }

    const endHour = hours[hours.length - 1];

    if (isActive) {
      const segmentStartMin = startHour * MINUTES_PER_HOUR;
      const segmentEndMin = (endHour + 1) * MINUTES_PER_HOUR;
      const segmentAppointments = positionedAppointments.filter(
        (item) => item.startMinutes >= segmentStartMin && item.startMinutes < segmentEndMin,
      );

      sections.push({
        type: 'active',
        id: `active-${startHour}-${endHour}`,
        startHour,
        endHour,
        hours,
        appointments: segmentAppointments,
      });
    } else {
      const rangeLabel = `${formatHourLabel(startHour)} – ${formatHourLabel((endHour + 1) % HOURS_IN_DAY)}`;
      sections.push({
        type: 'empty',
        id: `empty-${startHour}-${endHour}`,
        startHour,
        endHour,
        hours,
        rangeLabel,
      });
    }
  }

  return sections;
}

/**
 * Computes pixel top and height for an appointment card inside an active segment.
 */
export function computeCardGeometry(
  item: PositionedAppointment,
  segmentStartHour: number,
  segmentHourCount: number,
): { topPx: number; heightPx: number; isCompact: boolean } {
  const segmentStartMin = segmentStartHour * MINUTES_PER_HOUR;
  const segmentHeightPx = segmentHourCount * HOUR_HEIGHT_PX;
  const rawTopPx = (item.startMinutes - segmentStartMin) * PX_PER_MINUTE;
  const rawHeightPx = item.durationMinutes * PX_PER_MINUTE;

  const heightPx =
    rawHeightPx >= MIN_CARD_HEIGHT_PX + CARD_VERTICAL_GAP_PX
      ? rawHeightPx - CARD_VERTICAL_GAP_PX
      : Math.max(rawHeightPx - 1, MIN_CARD_HEIGHT_PX);

  const maxTopPx = Math.max(0, segmentHeightPx - heightPx);
  const topPx = Math.min(Math.max(0, rawTopPx), maxTopPx);
  const isCompact = heightPx < COMPACT_CARD_THRESHOLD_PX;

  return { topPx, heightPx, isCompact };
}
