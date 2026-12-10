import React, { useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import PatientQueueHeader from './patient-queue-header/patient-queue-header.component';
import QueueLocationHeaderTitle from './patient-queue-header/queue-location-header-title.component';
import ClinicMetrics from './metrics/metrics-container.component';
import ClinicOverview from './clinic-administrator/clinic-overview.component';
import AttendingPatients from './attending-patients/attending-patients.component';
import DefaultQueueTable from './queue-table/default-queue-table.component';
import ManageQueues from './admin/admin-page/manage-queues.component';
import { type ConfigObject } from './config-schema';
import styles from './home.scss';

const clinicOverviewTabIndex = 0;
const waitingListTabIndex = 1;
const manageQueuesTabIndex = 2;

const Home: React.FC = () => {
  const { t } = useTranslation();
  const {
    clinicAdministratorScreen: { privilege },
  } = useConfig<ConfigObject>();
  const session = useSession();
  const [selectedTabIndex, setSelectedTabIndex] = useState(clinicOverviewTabIndex);

  // Until the session resolves, fall back to the standard dashboard rather than to nothing: the tab
  // strip appearing a moment late is a far smaller cost than a blank Service Queues page. An empty
  // privilege must hide the tabs rather than open them to everyone, since userHasAccess grants access
  // to every user when the privilege is falsy.
  const showClinicOverview = Boolean(privilege) && Boolean(session?.user) && userHasAccess(privilege, session.user);

  if (!showClinicOverview) {
    return (
      <>
        <PatientQueueHeader title={<QueueLocationHeaderTitle />} actions={<ClinicMetrics />} />
        <WaitingListView />
      </>
    );
  }

  // The overview tab carries its own clinic totals, and Manage queues is for configuration,
  // so the header's waiting-patient metrics belong only alongside the waiting list.
  return (
    <>
      <PatientQueueHeader
        title={<QueueLocationHeaderTitle />}
        actions={selectedTabIndex === waitingListTabIndex ? <ClinicMetrics /> : undefined}
      />
      <Tabs selectedIndex={selectedTabIndex} onChange={({ selectedIndex }) => setSelectedTabIndex(selectedIndex)}>
        <TabList aria-label={t('serviceQueueViews', 'Service queue views')} className={styles.tabList} contained>
          <Tab className={styles.tab}>{t('clinicOverview', 'Clinic overview')}</Tab>
          <Tab className={styles.tab}>{t('waitingList', 'Waiting list')}</Tab>
          <Tab className={styles.tab}>{t('manageQueues', 'Manage queues')}</Tab>
        </TabList>
        {/* Carbon keeps hidden panels mounted, so each panel is gated on being the selected one:
            otherwise the tab nobody is looking at keeps polling for queue entries. */}
        <TabPanels>
          <TabPanel className={styles.tabPanel}>
            {selectedTabIndex === clinicOverviewTabIndex && <ClinicOverview />}
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            {selectedTabIndex === waitingListTabIndex && <WaitingListView />}
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            {selectedTabIndex === manageQueuesTabIndex && <ManageQueues />}
          </TabPanel>
        </TabPanels>
      </Tabs>
    </>
  );
};

function WaitingListView() {
  return (
    <>
      <AttendingPatients />
      <DefaultQueueTable />
    </>
  );
}

export default Home;
