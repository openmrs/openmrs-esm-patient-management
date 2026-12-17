import { type Actions, createGlobalStore, useStoreWithActions } from '@openmrs/esm-framework';
import { type AppointmentStatus } from './types';

interface AppointmentsStore {
  appointmentServiceTypes: Array<string>;
  selectedAppointmentStatuses: Array<AppointmentStatus>;
  calendarProviderUuids: Array<string>;
  calendarServiceUuids: Array<string>;
  calendarLocationUuids: Array<string>;
}

interface CalendarFiltersStore {
  providerUuids: Array<string>;
  serviceUuids: Array<string>;
  locationUuids: Array<string>;
}

export const appointmentsStore = createGlobalStore<AppointmentsStore>(
  'appointments-app',
  {
    appointmentServiceTypes: [],
    selectedAppointmentStatuses: [],
    calendarProviderUuids: [],
    calendarServiceUuids: [],
    calendarLocationUuids: [],
  },
  'sessionStorage',
);

export const calendarFiltersStore = createGlobalStore<CalendarFiltersStore>(
  'appointments-calendar-filters',
  {
    providerUuids: [],
    serviceUuids: [],
    locationUuids: [],
  },
  'localStorage',
);

export const storeActions = {
  setAppointmentServiceTypes(_, appointmentServiceTypes: Array<string>) {
    return { appointmentServiceTypes };
  },
  setSelectedAppointmentStatuses(_, selectedAppointmentStatuses: Array<AppointmentStatus>) {
    return { selectedAppointmentStatuses };
  },
  setCalendarProviderUuids(_, calendarProviderUuids: Array<string>) {
    return { calendarProviderUuids };
  },
  setCalendarServiceUuids(_, calendarServiceUuids: Array<string>) {
    return { calendarServiceUuids };
  },
  setCalendarLocationUuids(_, calendarLocationUuids: Array<string>) {
    return { calendarLocationUuids };
  },
} satisfies Actions<AppointmentsStore>;

export const calendarFiltersActions = {
  setProviderUuids(_, providerUuids: Array<string>) {
    return { providerUuids };
  },
  setServiceUuids(_, serviceUuids: Array<string>) {
    return { serviceUuids };
  },
  setLocationUuids(_, locationUuids: Array<string>) {
    return { locationUuids };
  },
} satisfies Actions<CalendarFiltersStore>;

export function useAppointmentsStore() {
  return useStoreWithActions(appointmentsStore, storeActions);
}

export function useCalendarFiltersStore() {
  return useStoreWithActions(calendarFiltersStore, calendarFiltersActions);
}
