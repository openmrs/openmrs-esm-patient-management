import React, { useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { ExtensionSlot, restBaseUrl } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useSWRConfig } from 'swr';
import useWardLocation from '../hooks/useWardLocation';
import WardView from '../ward-view/ward-view.component';
import styles from './ward-home.scss';

const wardViewTabIndex = 0;
const admissionLocationKeyPrefix = `${restBaseUrl}/admissionLocation/`;

const WardHome: React.FC = () => {
  const { t } = useTranslation();
  const { location, invalidLocation } = useWardLocation();
  const { mutate } = useSWRConfig();
  const [selectedTabIndex, setSelectedTabIndex] = useState(wardViewTabIndex);

  const handleTabChange = ({ selectedIndex }: { selectedIndex: number }) => {
    setSelectedTabIndex(selectedIndex);

    if (selectedIndex === wardViewTabIndex && location?.uuid) {
      mutate((key) => typeof key === 'string' && key.startsWith(`${admissionLocationKeyPrefix}${location.uuid}?`));
    }
  };

  if (invalidLocation) {
    return <WardView />;
  }

  return (
    <div className={styles.wardHome}>
      <Tabs selectedIndex={selectedTabIndex} onChange={handleTabChange}>
        <TabList aria-label={t('wardViews', 'Ward views')} className={styles.tabList} contained>
          <Tab className={styles.tab}>{t('wardView', 'Ward view')}</Tab>
          <Tab className={styles.tab}>{t('beds', 'Beds')}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel className={styles.tabPanel}>
            {selectedTabIndex === wardViewTabIndex && <WardView style={{ height: '100%' }} />}
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            {selectedTabIndex !== wardViewTabIndex && location?.uuid && (
              <ExtensionSlot
                name="ward-beds-slot"
                state={{ locationUuid: location.uuid, locationName: location.display }}
              />
            )}
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default WardHome;
