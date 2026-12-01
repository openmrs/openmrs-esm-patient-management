import React from 'react';
import { useTranslation } from 'react-i18next';
import PatientQueueHeader from '../../patient-queue-header/patient-queue-header.component';
import ManageQueues from './manage-queues.component';
import styles from './admin-page.scss';

const AdminPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <>
      <PatientQueueHeader title={t('serviceQueuesAdmin', 'Service Queues Admin')} />
      <div className={styles.adminPage}>
        <ManageQueues />
      </div>
    </>
  );
};

export default AdminPage;
