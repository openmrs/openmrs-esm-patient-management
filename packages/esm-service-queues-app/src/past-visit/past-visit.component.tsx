import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StructuredListSkeleton } from '@carbon/react';
import { attach, ExtensionSlot, parseDate, formatDatetime, usePatient } from '@openmrs/esm-framework';
import { serviceQueuesPatientEncounterWorkspace } from '../constants';
import { usePastVisits } from './past-visit.resource';
import styles from './past-visit.scss';

const visitSummarySlot = 'service-queues-past-visit-summary-slot';
attach(visitSummarySlot, 'visit-summary');

interface PastVisitProps {
  patientUuid: string;
  currentVisitUuid?: string;
}

const PastVisit: React.FC<PastVisitProps> = ({ patientUuid, currentVisitUuid }) => {
  const { t } = useTranslation();
  const { visits, isLoading, mutate } = usePastVisits(patientUuid, currentVisitUuid);
  const { patient } = usePatient(patientUuid);
  const onEncounterSaved = useCallback(() => mutate(), [mutate]);

  if (isLoading) {
    return (
      <div role="progressbar">
        <StructuredListSkeleton />
      </div>
    );
  }

  if (visits) {
    // `formatDatetime` throws a RangeError on an invalid date, so check before formatting.
    const startDate = visits.startDatetime ? parseDate(visits.startDatetime) : null;

    return (
      <div className={styles.container}>
        <div className={styles.header}>
          <h4 className={styles.visitType}>{visits?.visitType?.display}</h4>
          <p className={styles.date}>{startDate && !isNaN(startDate.getTime()) ? formatDatetime(startDate) : '--'}</p>
        </div>
        <ExtensionSlot
          name={visitSummarySlot}
          state={{
            visit: visits,
            patientUuid,
            patient,
            encounterWorkspaceName: serviceQueuesPatientEncounterWorkspace,
            onEncounterSaved,
          }}
        />
      </div>
    );
  }
  return <p className={styles.bodyLong01}>{t('noPreviousVisitFound', 'No previous visit found')}</p>;
};

export default PastVisit;
