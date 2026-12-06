import React, { useId } from 'react';
import classNames from 'classnames';
import { Button, ButtonSet, Tag } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import {
  age,
  formatDate,
  formatDatetime,
  formatPartialDate,
  formatTime,
  getCoreTranslation,
  getPatientName,
  isDesktop,
  launchWorkspace2,
  type OpenmrsResource,
  PatientPhoto,
  useLayoutType,
  usePatient,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { appointmentsFormWorkspace } from '../../constants';
import { type Appointment } from '../../types';
import { DEFAULT_STATUS_TAG_TYPE, STATUS_TAG_TYPES } from '../utils/calendar-colors';
import styles from './appointment-details.scss';

const FALLBACK_VALUE = '--';

export interface AppointmentDetailsWorkspaceProps {
  appointment?: Appointment;
}

type AppointmentProviderResource = OpenmrsResource & {
  name?: string;
  response?: string;
  person?: {
    display?: string;
  };
};

type AppointmentPatientWithBirthdate = Appointment['patient'] & {
  birthDate?: string | null;
  birthdate?: string | null;
};

interface DetailItemProps {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}

const DetailItem: React.FC<DetailItemProps> = ({ label, value, valueClassName = styles.detailValue }) => {
  const labelId = useId();

  return (
    <div className={styles.detailItem}>
      <dt id={labelId} className={styles.detailLabel}>
        {label}
      </dt>
      <dd aria-labelledby={labelId} className={valueClassName}>
        {value}
      </dd>
    </div>
  );
};

function formatGender(gender?: string | null): string {
  if (!gender || !gender.trim()) {
    return FALLBACK_VALUE;
  }

  switch (gender.trim().toLowerCase()) {
    case 'm':
    case 'male':
      return getCoreTranslation('male', 'Male');
    case 'f':
    case 'female':
      return getCoreTranslation('female', 'Female');
    case 'o':
    case 'other':
      return getCoreTranslation('other', 'Other');
    case 'u':
    case 'unknown':
      return getCoreTranslation('unknown', 'Unknown');
    default:
      return gender;
  }
}

function normalizeBirthDateInput(rawBirthDate?: string | null): string | null {
  if (typeof rawBirthDate !== 'string') {
    return null;
  }
  const trimmed = rawBirthDate.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return trimmed;
}

function formatAppointmentDateTime(
  startDateTime?: number | string | null,
  endDateTime?: number | string | null,
): string {
  const start = startDateTime != null && startDateTime !== '' ? new Date(startDateTime) : null;
  const end = endDateTime != null && endDateTime !== '' ? new Date(endDateTime) : null;
  const hasValidStart = start != null && !Number.isNaN(start.getTime());
  const hasValidEnd = end != null && !Number.isNaN(end.getTime());

  if (!hasValidStart) {
    return FALLBACK_VALUE;
  }

  if (!hasValidEnd) {
    return formatDatetime(start, { noToday: true });
  }

  const isSameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (isSameDay) {
    return `${formatDate(start, { time: false, noToday: true })} · ${formatTime(start)} – ${formatTime(end)}`;
  }

  return `${formatDatetime(start, { noToday: true })} – ${formatDatetime(end, { noToday: true })}`;
}

function formatIssuedDate(dateIssued?: number | string | null): string {
  if (dateIssued == null || dateIssued === '') {
    return FALLBACK_VALUE;
  }
  const parsed = new Date(dateIssued);
  if (Number.isNaN(parsed.getTime())) {
    return FALLBACK_VALUE;
  }
  return formatDate(parsed, { time: false, noToday: true });
}

function getProviderDisplay(appointment: Appointment): string {
  const providers = appointment.providers as Array<AppointmentProviderResource> | undefined;
  if (Array.isArray(providers) && providers.length > 0) {
    const accepted = providers.filter((provider) => provider?.response === 'ACCEPTED');
    const active = accepted.length > 0 ? accepted : providers.filter((provider) => provider?.response !== 'CANCELLED');
    const names = (active.length > 0 ? active : providers)
      .map((provider) => provider?.person?.display || provider?.display || provider?.name)
      .filter((name): name is string => Boolean(name && name.trim()));

    if (names.length > 0) {
      return names.join(', ');
    }
  }

  const primaryProvider = appointment.provider as AppointmentProviderResource | null | undefined;
  const fallbackName = primaryProvider?.person?.display || primaryProvider?.display || primaryProvider?.name;
  return fallbackName?.trim() || FALLBACK_VALUE;
}

interface AppointmentDetailsContentProps {
  appointment: Appointment;
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
}

const AppointmentDetailsContent: React.FC<AppointmentDetailsContentProps> = ({ appointment, closeWorkspace }) => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const patientUuid = appointment.patient?.uuid;
  const { patient } = usePatient(patientUuid);

  const appointmentPatient = appointment.patient as AppointmentPatientWithBirthdate | undefined;
  const patientName =
    appointmentPatient?.name?.trim() || (patient ? getPatientName(patient)?.trim() : '') || FALLBACK_VALUE;
  const genderLabel = formatGender(appointmentPatient?.gender ?? patient?.gender);
  const birthDateInput = normalizeBirthDateInput(
    patient?.birthDate ?? appointmentPatient?.birthDate ?? appointmentPatient?.birthdate,
  );
  const formattedBirthDate = birthDateInput
    ? (formatPartialDate(birthDateInput, { time: false, noToday: true }) ?? FALLBACK_VALUE)
    : FALLBACK_VALUE;
  const rawAge = appointmentPatient?.age;
  const computedAge = birthDateInput ? age(birthDateInput) : null;
  const formattedAge =
    rawAge != null && String(rawAge).trim() !== '' ? String(rawAge) : (computedAge ?? FALLBACK_VALUE);
  const fhirPrimaryId = patient?.identifier?.find((identifier) => identifier?.value)?.value;
  const openmrsId = appointmentPatient?.identifier?.trim() || fhirPrimaryId?.trim() || FALLBACK_VALUE;

  const appointmentDateTime = formatAppointmentDateTime(appointment.startDateTime, appointment.endDateTime);
  const providerName = getProviderDisplay(appointment);
  const locationName = appointment.location?.name?.trim() || FALLBACK_VALUE;
  const serviceName = appointment.service?.name?.trim() || FALLBACK_VALUE;
  const appointmentTypeLabel = appointment.appointmentKind
    ? t(appointment.appointmentKind, appointment.appointmentKind)
    : FALLBACK_VALUE;
  const recurringLabel =
    appointment.recurring === true
      ? t('yes', 'Yes')
      : appointment.recurring === false
        ? t('doesNotRepeat', 'Does not repeat')
        : FALLBACK_VALUE;
  const dateIssued = formatIssuedDate(appointment.dateAppointmentScheduled);
  const note = appointment.comments?.trim() || FALLBACK_VALUE;
  const statusTagType = appointment.status
    ? (STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE)
    : DEFAULT_STATUS_TAG_TYPE;

  const handleClose = () => {
    closeWorkspace({ closeWindow: true });
  };

  const handleEditAppointment = () => {
    if (!patientUuid) {
      return;
    }
    launchWorkspace2(appointmentsFormWorkspace, {
      appointment,
      patientUuid,
    });
  };

  return (
    <div className={styles.container}>
      <section className={styles.patientHeader} aria-label={t('patientDetails', 'Patient Details')}>
        {patientUuid && (
          <div className={styles.patientPhoto}>
            <PatientPhoto patientUuid={patientUuid} patientName={patientName} />
          </div>
        )}
        <div className={styles.patientSummary}>
          <p className={styles.sectionHeading}>{t('patientDetails', 'Patient Details')}</p>
          <p className={styles.patientName}>{patientName}</p>
          <dl className={styles.patientMetaGrid}>
            <DetailItem label={t('gender', 'Gender')} value={genderLabel} />
            <DetailItem label={t('age', 'Age')} value={formattedAge} />
            <DetailItem label={t('dateOfBirth', 'Date of birth')} value={formattedBirthDate} />
            <DetailItem label={t('openmrsId', 'OpenMRS ID')} value={openmrsId} />
          </dl>
        </div>
      </section>

      <section className={styles.appointmentBody} aria-label={t('appointmentDetails', 'Appointment details')}>
        <dl className={styles.dateTimeSection}>
          <DetailItem
            label={t('dateAndTime', 'Date and time')}
            value={appointmentDateTime}
            valueClassName={styles.dateTimeValue}
          />
        </dl>

        <dl className={styles.detailsGrid}>
          <DetailItem label={t('provider', 'Provider')} value={providerName} />
          <DetailItem label={t('location', 'Location')} value={locationName} />
          <DetailItem label={t('service', 'Service')} value={serviceName} />
          <DetailItem label={t('appointmentType', 'Appointment type')} value={appointmentTypeLabel} />
          <DetailItem label={t('recurringAppointment', 'Recurring Appointment')} value={recurringLabel} />
          <DetailItem
            label={t('status', 'Status')}
            value={
              appointment.status ? (
                <Tag type={statusTagType} size="sm">
                  {t(appointment.status, appointment.status)}
                </Tag>
              ) : (
                FALLBACK_VALUE
              )
            }
          />
          <DetailItem label={t('dateIssued', 'Date issued')} value={dateIssued} />
        </dl>

        <dl className={styles.noteSection}>
          <DetailItem label={t('note', 'Note')} value={note} valueClassName={styles.noteValue} />
        </dl>
      </section>

      <ButtonSet className={classNames(styles.buttonSet, isDesktop(layout) ? styles.desktop : styles.tablet)}>
        <Button className={styles.button} kind="secondary" onClick={handleClose}>
          {t('close', 'Close')}
        </Button>
        <Button className={styles.button} disabled={!patientUuid} kind="primary" onClick={handleEditAppointment}>
          {t('editAppointment', 'Edit appointment')}
        </Button>
      </ButtonSet>
    </div>
  );
};

/**
 * Workspace displaying full patient and appointment details for a selected appointment in the calendar day view.
 */
const AppointmentDetailsWorkspace: React.FC<Workspace2DefinitionProps<AppointmentDetailsWorkspaceProps>> = ({
  workspaceProps,
  closeWorkspace,
}) => {
  const { t } = useTranslation();
  const appointment = workspaceProps?.appointment;

  return (
    <Workspace2 title={t('appointmentDetails', 'Appointment details')}>
      {appointment ? (
        <AppointmentDetailsContent key={appointment.uuid} appointment={appointment} closeWorkspace={closeWorkspace} />
      ) : (
        <div className={styles.emptyState}>
          <p className={styles.emptyStateMessage}>{t('noAppointmentDetails', 'No appointment details available')}</p>
          <ButtonSet className={styles.buttonSet}>
            <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace({ closeWindow: true })}>
              {t('close', 'Close')}
            </Button>
          </ButtonSet>
        </div>
      )}
    </Workspace2>
  );
};

export default AppointmentDetailsWorkspace;
