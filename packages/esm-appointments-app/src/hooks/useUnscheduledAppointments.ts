import useSWR from 'swr';
import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { type Identifier } from '../types';
import { type ConfigObject } from '../config-schema';
import { useSelectedDate } from './useSelectedDate';

interface UnscheduledAppointment {
  age: number;
  dob: number;
  gender: string;
  identifiers: Array<Identifier>;
  name: string;
  uuid: string;
  phoneNumber: string;
  visit: {
    stopDateTime: Date;
    startDateTime: Date;
    visitType: string;
  };
}

/**
 * This is a non-standard API that does not come with the appointments module by default
 */
export function useUnscheduledAppointments() {
  const selectedDate = useSelectedDate();
  const { patientIdentifierType } = useConfig<ConfigObject>();
  // TODO/NOTE: this endpoint is not implemented in main Bahmni Appointments backend
  const url = `${restBaseUrl}/appointment/unScheduledAppointment?forDate=${selectedDate}`;
  const { data, error, isLoading } = useSWR<{ data: Array<UnscheduledAppointment> }>(url, openmrsFetch, {
    errorRetryCount: 2,
  });
  const appointments = data?.data?.map((appointment) => toAppointmentObject(appointment, patientIdentifierType));

  return { isLoading, data: appointments ?? [], error };
}

/**
 * Picks the identifier of the configured type. Falls back to the patient's first identifier when no type is
 * configured (the default) or when the patient has none of that type, rather than assuming the patient has one.
 */
function selectIdentifier(identifiers: Array<Identifier> | undefined, patientIdentifierType: string) {
  if (!identifiers?.length) {
    return undefined;
  }
  const preferred = patientIdentifierType
    ? identifiers.find((identifier) => identifier.identifierName === patientIdentifierType)
    : undefined;
  return (preferred ?? identifiers[0]).identifier;
}

function toAppointmentObject(appointment: UnscheduledAppointment, patientIdentifierType: string) {
  return {
    name: appointment.name,
    identifier: selectIdentifier(appointment?.identifiers, patientIdentifierType),
    dateTime: appointment?.visit?.startDateTime,
    gender: appointment.gender,
    phoneNumber: appointment.phoneNumber,
    age: appointment.age,
    uuid: appointment.uuid,
  };
}
