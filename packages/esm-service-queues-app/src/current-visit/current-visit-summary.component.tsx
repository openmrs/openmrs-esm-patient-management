import React, { useCallback } from 'react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { Button, DataTableSkeleton, DefinitionTooltip, Tag } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import {
  attach,
  ExtensionSlot,
  formatDate,
  formatTime,
  launchWorkspace2,
  useConfig,
  usePatient,
} from '@openmrs/esm-framework';
import { type AppointmentStatus, type ConfigObject } from '../config-schema';
import { serviceQueuesPatientEncounterWorkspace } from '../constants';
import { type TodaysAppointment, useTodaysAppointments, useVisit } from './current-visit.resource';
import styles from './current-visit.scss';

const vitalsInfoSlot = 'service-queues-current-visit-vitals-slot';
attach(vitalsInfoSlot, 'patient-vitals-info');

const visitSummarySlot = 'service-queues-visit-summary-slot';
attach(visitSummarySlot, 'visit-summary');

// Formats values the same way as `getAttributeValue` in openmrs-esm-patient-chart
// (`patient-banner-tags/visit-attribute-tags.extension.tsx`), except that object values
// (e.g. a location or provider) show their display name instead of crashing the render.
const getAttributeValue = (attributeType, value) => {
  switch (attributeType?.datatypeClassname) {
    case 'org.openmrs.customdatatype.datatype.ConceptDatatype':
      return value?.display;
    case 'org.openmrs.customdatatype.datatype.DateDatatype':
      // The saved value is midnight in the server's offset, so read only the date part
      // as local midnight. Otherwise a browser behind the server shows the previous day.
      return formatDate(dayjs(String(value).split('T')[0]).toDate(), { mode: 'wide', time: false });
    default:
      return typeof value === 'object' && value !== null ? value.display : value;
  }
};

const AppointmentSummary: React.FC<{ appointment: TodaysAppointment }> = ({ appointment }) => {
  const { t } = useTranslation();

  const statusLabels: Record<AppointmentStatus, string> = {
    Requested: t('appointmentRequested', 'Requested'),
    WaitList: t('appointmentWaitList', 'Wait list'),
    Scheduled: t('appointmentScheduled', 'Scheduled'),
    Arrived: t('appointmentArrived', 'Arrived'),
    CheckedIn: t('appointmentCheckedIn', 'Checked in'),
    Completed: t('appointmentCompleted', 'Completed'),
    Cancelled: t('appointmentCancelled', 'Cancelled'),
    Missed: t('appointmentMissed', 'Missed'),
  };

  // Providers removed from an appointment stay on it with a CANCELLED response. The backend
  // returns providers in no fixed order, so sort them to always show the same one first.
  const providerNames = appointment.providers
    .filter(({ response, name }) => response !== 'CANCELLED' && name)
    .map(({ name }) => name)
    .sort((a, b) => a.localeCompare(b));
  const otherProviderCount = providerNames.length - 1;
  const summaryValues = {
    status: statusLabels[appointment.status] ?? appointment.status,
    service: appointment.service.name,
    time: formatTime(new Date(appointment.startDateTime)),
  };

  return (
    <span>
      {providerNames.length > 0
        ? t('appointmentSummaryWithProvider', '{{status}} · {{service}} at {{time}} with {{provider}}', {
            ...summaryValues,
            provider: providerNames[0],
          })
        : t('appointmentSummary', '{{status}} · {{service}} at {{time}}', summaryValues)}
      {otherProviderCount > 0 && (
        <>
          {' '}
          <DefinitionTooltip definition={providerNames.slice(1).join(', ')} openOnHover>
            {t('moreProviders', '+{{count}} providers', {
              count: otherProviderCount,
              defaultValue_one: '+{{count}} provider',
            })}
          </DefinitionTooltip>
        </>
      )}
    </span>
  );
};

interface CurrentVisitProps {
  patientUuid: string;
  visitUuid?: string;
}

const CurrentVisit: React.FC<CurrentVisitProps> = ({ patientUuid, visitUuid }) => {
  const { t } = useTranslation();
  const { visit, isLoading, mutate } = useVisit(visitUuid);
  const { patient } = usePatient(patientUuid);
  const { appointmentStatuses, visitAttributeTypes } = useConfig<ConfigObject>();
  const {
    appointments,
    isLoading: isLoadingAppointments,
    error: appointmentsError,
    hasAppointmentsToday,
  } = useTodaysAppointments(patientUuid, appointmentStatuses);

  // The encounter workspace picks the form to host from `workspaceType`, which the apps owning the forms match on.
  // This spares us from reading the encounter types from their configs, which only load once those apps have started.
  // The chart's forms already invalidate every `/visit/<uuid>` SWR key when they save, which includes our `useVisit` key.
  // We still revalidate explicitly through `onEncounterSaved`, so the summary doesn't depend on that key pattern, and so
  // that it also refreshes after forms that don't invalidate visits. SWR's `mutate` treats an argument as the new cache
  // data, so the encounter argument must not reach it.
  const onEncounterSaved = useCallback(() => mutate(), [mutate]);

  if (!visitUuid) {
    return <p className={styles.bodyLong01}>{t('noActiveVisit', 'No active visit')}</p>;
  }

  if (isLoading) {
    return <DataTableSkeleton role="progressbar" />;
  }

  if (!visit) {
    return <p className={styles.bodyLong01}>{t('noActiveVisit', 'No active visit')}</p>;
  }

  const attributeTags = visit.attributes
    ?.filter((attribute) => visitAttributeTypes?.some(({ uuid }) => attribute?.attributeType?.uuid === uuid))
    .map((attribute) => ({
      attribute,
      value: getAttributeValue(attribute?.attributeType, attribute?.value),
    }))
    .filter(({ value }) => value != null && value !== '');

  // An empty `appointmentStatuses` turns this section off. When the patient's only appointments today have
  // statuses that are not shown, show nothing rather than say that there are no appointments.
  const showAppointments =
    appointmentStatuses.length > 0 &&
    !isLoadingAppointments &&
    !appointmentsError &&
    (appointments.length > 0 || !hasAppointmentsToday);

  const launchCreateEncounterWorkspace = (workspaceType: 'vitals' | 'visit-note') =>
    launchWorkspace2(
      serviceQueuesPatientEncounterWorkspace,
      {},
      { patient, patientUuid, visitContext: visit, workspaceType, onEncounterSaved },
    );

  const vitalsSlotState = {
    patientUuid,
    patient,
    visitContext: visit,
    launchCustomVitalsForm: () => launchCreateEncounterWorkspace('vitals'),
  };

  return (
    <>
      <div className={styles.headingContainer}>
        <div className={styles.headingRow}>
          <p className={styles.heading}>{visit.visitType?.display}</p>
          {attributeTags?.map(({ attribute, value }) => (
            <Tag key={attribute.uuid} size="sm" type="blue">
              {value}
            </Tag>
          ))}
        </div>
        <Button
          size="sm"
          kind="ghost"
          disabled={!patient}
          renderIcon={ArrowRight}
          onClick={() => launchCreateEncounterWorkspace('visit-note')}>
          {t('visitNoteForm', 'Visit note form')}
        </Button>
      </div>
      {showAppointments && (
        <div className={styles.appointments}>
          {appointments.length ? (
            <>
              <p className={styles.heading}>{t('todaysAppointments', "Today's appointments")}</p>
              {appointments.map((appointment) => (
                <div key={appointment.uuid} className={styles.subHeading}>
                  <AppointmentSummary appointment={appointment} />
                </div>
              ))}
            </>
          ) : (
            <div className={styles.subHeading}>
              {t('noAppointmentsScheduledToday', 'No appointments scheduled for today')}
            </div>
          )}
        </div>
      )}
      <div className={styles.visitContainer}>
        {/* The vitals extension reads `patient` during render, before its own loading fallback. */}
        {patient && <ExtensionSlot name={vitalsInfoSlot} state={vitalsSlotState} />}
        <ExtensionSlot
          name={visitSummarySlot}
          state={{
            visit,
            patientUuid,
            patient,
            // Edit encounters in our own registration of the chart's encounter workspace, since the chart's
            // belongs to its `patient-chart` workspace group, which is scoped to chart URLs.
            encounterWorkspaceName: serviceQueuesPatientEncounterWorkspace,
            // Called after an encounter is edited or deleted
            onEncounterSaved,
          }}
        />
      </div>
    </>
  );
};

export default CurrentVisit;
