import React, { useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import {
  ExtensionSlot,
  restBaseUrl,
  useDefineAppContext,
  useFeatureFlag,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useSWRConfig } from 'swr';
import useWardLocation from '../hooks/useWardLocation';
import { useWardPatientGrouping } from '../hooks/useWardPatientGrouping';
import { type MaternalWardViewContext, type WardViewContext } from '../types';
import { useMotherChildrenRelationshipsByPatient } from '../ward-view/maternal-ward/maternal-ward-view.resource';
import { useWardConfig } from '../ward-view/ward-view.resource';
import WardView from '../ward-view/ward-view.component';
import WardMetrics from '../ward-view-header/ward-metrics.component';
import WardViewHeader from '../ward-view-header/ward-view-header.component';
import { getWardViewHeaderConfig } from './ward-view-header-config';
import styles from './ward-home.scss';

const wardViewTabIndex = 0;
const admissionLocationKeyPrefix = `${restBaseUrl}/admissionLocation/`;

const WardHome: React.FC = () => {
  const { t } = useTranslation();
  const { location, invalidLocation, isLoadingLocation } = useWardLocation();
  const { mutate } = useSWRConfig();
  const session = useSession();
  const [selectedTabIndex, setSelectedTabIndex] = useState(wardViewTabIndex);
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const canManageBeds =
    isBedManagementModuleInstalled && Boolean(session?.user) && userHasAccess('Edit Beds', session.user);

  const wardPatientGroupDetails = useWardPatientGrouping();
  const wardConfig = useWardConfig(location?.uuid);
  const isMaternalWard = wardConfig.id === 'maternal-ward';
  const { WardPatientHeader, WardPendingPatients, metrics } = getWardViewHeaderConfig(wardConfig.id);

  useDefineAppContext<WardViewContext>('ward-view-context', {
    wardPatientGroupDetails,
    WardPatientHeader,
  });

  // The maternal ward view relies on mother/child relationships for its beds and admission requests.
  // Compute them here so they are available while the Beds tab is active, when the ward view itself
  // is unmounted.
  const { allWardPatientUuids, isLoading } = wardPatientGroupDetails;
  const motherChildRelationships = useMotherChildrenRelationshipsByPatient(
    isMaternalWard ? Array.from(allWardPatientUuids ?? []) : [],
    isMaternalWard && !isLoading,
  );
  useDefineAppContext<MaternalWardViewContext>('maternal-ward-view-context', { motherChildRelationships });

  const handleTabChange = ({ selectedIndex }: { selectedIndex: number }) => {
    setSelectedTabIndex(selectedIndex);

    if (selectedIndex === wardViewTabIndex && location?.uuid) {
      mutate((key) => typeof key === 'string' && key.startsWith(`${admissionLocationKeyPrefix}${location.uuid}?`));
    }
  };

  const refreshWard = () => {
    if (location?.uuid) {
      mutate((key) => typeof key === 'string' && key.startsWith(`${admissionLocationKeyPrefix}${location.uuid}?`));
    }
  };

  if (isLoadingLocation) {
    return null;
  }

  if (invalidLocation) {
    return <WardView />;
  }

  return (
    <div className={styles.wardHome}>
      <div className={styles.wardHeader}>
        <WardViewHeader wardMetrics={<WardMetrics metrics={metrics} />} wardPendingPatients={<WardPendingPatients />} />
      </div>
      <Tabs selectedIndex={selectedTabIndex} onChange={handleTabChange}>
        <TabList aria-label={t('wardViews', 'Ward views')} className={styles.tabList} contained>
          <Tab className={styles.tab}>{t('wardView', 'Ward view')}</Tab>
          {canManageBeds && <Tab className={styles.tab}>{t('beds', 'Beds')}</Tab>}
        </TabList>
        <TabPanels>
          <TabPanel className={styles.tabPanel}>
            {(selectedTabIndex === wardViewTabIndex || !canManageBeds) && <WardView style={{ height: '100%' }} />}
          </TabPanel>
          {canManageBeds && (
            <TabPanel className={styles.tabPanel}>
              {selectedTabIndex !== wardViewTabIndex && location?.uuid && (
                <ExtensionSlot
                  name="ward-beds-slot"
                  state={{ locationUuid: location.uuid, locationName: location.display, onBedsChanged: refreshWard }}
                />
              )}
            </TabPanel>
          )}
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default WardHome;
