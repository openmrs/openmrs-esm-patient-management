import React, { useState } from 'react';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { ExtensionSlot } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import useWardLocation from '../hooks/useWardLocation';
import WardView from '../ward-view/ward-view.component';
import styles from './ward-home.scss';

const wardViewTabIndex = 0;

const WardHome: React.FC = () => {
  const { t } = useTranslation();
  const { location, invalidLocation } = useWardLocation();
  const [selectedTabIndex, setSelectedTabIndex] = useState(wardViewTabIndex);

  if (invalidLocation) {
    return <WardView />;
  }

  return (
    <div className={styles.wardHome}>
      <Tabs selectedIndex={selectedTabIndex} onChange={({ selectedIndex }) => setSelectedTabIndex(selectedIndex)}>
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
