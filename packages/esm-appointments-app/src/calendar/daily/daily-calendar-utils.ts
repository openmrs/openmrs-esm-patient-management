import { parseDate } from '@openmrs/esm-framework';
import { type Appointment, type DailyAppointmentsCountByService } from '../../types';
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
  peakOverlapCount: number;
  shouldSummarize: boolean;
}

export function toValidDate(value: number | string | null | undefined): Date | null {
  if (value == null) {
    return null;
  }
  const date = typeof value === 'string' ? parseDate(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getAppointmentInterval(appointment: Appointment): { start: number; end: number } | null {
  const startDate = toValidDate(appointment.startDateTime);
  if (!startDate) {
    return null;
  }

  const start = startDate.getTime();
  const parsedEndDate = toValidDate(appointment.endDateTime);
  let end = parsedEndDate?.getTime() ?? null;

  if (end == null || end < start) {
    const durationMins = appointment.service?.durationMins;
    end =
      durationMins != null && durationMins > 0
        ? start + durationMins * 60_000
        : start + DEFAULT_APPOINTMENT_DURATION_MS;
  }

  // Zero-duration appointments [t, t) do not strictly intersect other intervals.
  if (end <= start) {
    return null;
  }

  return { start, end };
}

/**
 * Computes the peak number of strictly overlapping appointments at any instant.
 * Back-to-back appointments touching at a boundary (endA <= startB) do not overlap
 * because end events (-1) are processed before start events (+1) at equal timestamps.
 */
export function getMaxConcurrentOverlaps(appointments: ReadonlyArray<Appointment>): number {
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
  let maxOverlap = 0;

  for (const event of events) {
    active += event.delta;
    if (active > maxOverlap) {
      maxOverlap = active;
    }
  }

  return maxOverlap;
}

/**
 * Groups appointments by their start hour so each appointment belongs to exactly one hour slot,
 * and flags hours whose peak concurrent overlap exceeds the legible limit.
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
    const peakOverlapCount = getMaxConcurrentOverlaps(hourAppointments);
    slots.push({
      hour,
      appointments: hourAppointments,
      peakOverlapCount,
      shouldSummarize: peakOverlapCount > MAX_LEGIBLE_OVERLAPPING_APPOINTMENTS,
    });
    return slots;
  }, []);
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
    const uuid = appointment.service?.uuid?.trim() ?? '';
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

/**
 * Filters day-view appointments to those whose service UUID matches the active selection.
 * Returns all appointments when no service filter is active.
 */
export function filterAppointmentsByServices(
  appointments: ReadonlyArray<Appointment>,
  selectedServiceUuids: ReadonlyArray<string>,
): Array<Appointment> {
  if (selectedServiceUuids.length === 0) {
    return [...appointments];
  }
  const selectedSet = new Set(selectedServiceUuids);
  return appointments.filter((appointment) => {
    const serviceUuid = appointment.service?.uuid?.trim();
    return Boolean(serviceUuid && selectedSet.has(serviceUuid));
  });
}

/**
 * Filters monthly/summary calendar events to only include services matching the active selection.
 * Returns all events when no service filter is active.
 */
export function filterCalendarEventsByServices(
  events: ReadonlyArray<DailyAppointmentsCountByService>,
  selectedServiceUuids: ReadonlyArray<string>,
): Array<DailyAppointmentsCountByService> {
  if (selectedServiceUuids.length === 0) {
    return [...events];
  }
  const selectedSet = new Set(selectedServiceUuids);
  return events.reduce<Array<DailyAppointmentsCountByService>>((filtered, event) => {
    const matchingServices = (event.services ?? []).filter((service) => selectedSet.has(service.serviceUuid));
    if (matchingServices.length > 0) {
      filtered.push({
        ...event,
        services: matchingServices,
      });
    }
    return filtered;
  }, []);
}
