import { type Appointment } from '../../types';
import { CALENDAR_HOURS } from '../utils/calendar-colors';

export const MAX_LEGIBLE_OVERLAPPING_APPOINTMENTS = 4;
const DEFAULT_APPOINTMENT_DURATION_MS = 15 * 60 * 1000;

export interface ServiceSummaryItem {
  key: string;
  uuid: string;
  name: string;
  count: number;
  color?: string;
}

export interface DailyHourSlot {
  hour: number;
  appointments: Array<Appointment>;
  peakConcurrentCount: number;
  shouldSummarize: boolean;
}

export function toValidDate(value: number | null | undefined): Date | null {
  if (value == null) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getAppointmentEndTime(appointment: Appointment, startMs: number): number {
  const parsedEndDate = toValidDate(appointment.endDateTime);
  const end = parsedEndDate?.getTime() ?? null;

  if (end != null && end >= startMs) {
    return end;
  }

  const durationMins = appointment.service?.durationMins;
  return durationMins != null && durationMins > 0
    ? startMs + durationMins * 60_000
    : startMs + DEFAULT_APPOINTMENT_DURATION_MS;
}

export function getAppointmentInterval(appointment: Appointment): { start: number; end: number } | null {
  const startDate = toValidDate(appointment.startDateTime);
  if (!startDate) {
    return null;
  }

  const start = startDate.getTime();
  const end = getAppointmentEndTime(appointment, start);

  // Zero-duration appointments [t, t) do not strictly intersect other intervals.
  if (end <= start) {
    return null;
  }

  return { start, end };
}

/**
 * Computes the peak number of appointments running concurrently at any instant.
 * Back-to-back appointments touching at a boundary (endA <= startB) do not overlap
 * because end events (-1) are processed before start events (+1) at equal timestamps.
 */
export function getPeakConcurrentCount(appointments: ReadonlyArray<Appointment>): number {
  const events: Array<{ time: number; delta: -1 | 1 }> = [];

  for (const appointment of appointments) {
    const interval = getAppointmentInterval(appointment);
    if (!interval) {
      continue;
    }
    events.push({ time: interval.start, delta: 1 });
    events.push({ time: interval.end, delta: -1 });
  }

  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let active = 0;
  let peakCount = 0;

  for (const event of events) {
    active += event.delta;
    if (active > peakCount) {
      peakCount = active;
    }
  }

  return peakCount;
}

/**
 * Groups appointments by their start hour so each appointment belongs to exactly one hour slot,
 * and flags hours whose peak concurrent count exceeds the legible limit.
 */
export function groupAppointmentsByHour(
  appointments: ReadonlyArray<Appointment>,
  options?: { dayStartMs?: number; dayEndMs?: number },
): Array<DailyHourSlot> {
  const byHour = new Map<number, Array<Appointment>>();
  const { dayStartMs, dayEndMs } = options ?? {};

  for (const appointment of appointments) {
    const startDate = toValidDate(appointment.startDateTime);
    if (!startDate) {
      continue;
    }
    const startMs = startDate.getTime();
    if ((dayStartMs != null && startMs < dayStartMs) || (dayEndMs != null && startMs >= dayEndMs)) {
      continue;
    }
    const hour = startDate.getHours();
    const bucket = byHour.get(hour);
    if (bucket) {
      bucket.push(appointment);
    } else {
      byHour.set(hour, [appointment]);
    }
  }

  return CALENDAR_HOURS.reduce<Array<DailyHourSlot>>((slots, hour) => {
    const hourAppointments = byHour.get(hour);
    if (!hourAppointments || hourAppointments.length === 0) {
      return slots;
    }
    const peakConcurrentCount = getPeakConcurrentCount(hourAppointments);
    slots.push({
      hour,
      appointments: hourAppointments,
      peakConcurrentCount,
      shouldSummarize: peakConcurrentCount > MAX_LEGIBLE_OVERLAPPING_APPOINTMENTS,
    });
    return slots;
  }, []);
}

/**
 * Separates summarized busy hour slots from the remaining appointments that render on the timeline.
 */
export function splitSummarizedAppointments(
  hourSlots: ReadonlyArray<DailyHourSlot>,
  appointments: ReadonlyArray<Appointment>,
): {
  summarizedSlotByHour: Map<number, DailyHourSlot>;
  timelineAppointments: Array<Appointment>;
} {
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

  const timelineAppointments = appointments.filter((appointment) => !summarizedAppointments.has(appointment));

  return { summarizedSlotByHour, timelineAppointments };
}

/**
 * Aggregates appointment counts per service within an hour slot, preserving service color metadata.
 */
export function summarizeAppointmentsByService(
  appointments: ReadonlyArray<Appointment>,
  fallbackServiceName: string,
  serviceColorMap?: Map<string, string>,
): Array<ServiceSummaryItem> {
  const countsByService = new Map<string, ServiceSummaryItem>();

  for (const appointment of appointments) {
    const uuid = appointment.service?.uuid ?? '';
    const name = appointment.service?.name || fallbackServiceName;
    const key = uuid || name;
    const existing = countsByService.get(key);

    if (existing) {
      existing.count += 1;
    } else {
      countsByService.set(key, {
        key,
        uuid,
        name,
        count: 1,
        color: (uuid ? serviceColorMap?.get(uuid) : undefined) ?? appointment.service?.color,
      });
    }
  }

  return Array.from(countsByService.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
