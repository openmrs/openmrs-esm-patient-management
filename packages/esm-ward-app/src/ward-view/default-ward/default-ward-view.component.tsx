import React from 'react';
import DefaultWardBeds from './default-ward-beds.component';
import DefaultWardUnassignedPatients from './default-ward-unassigned-patients.component';
import Ward from '../ward.component';

const DefaultWardView = () => {
  const wardBeds = <DefaultWardBeds />;
  const wardUnassignedPatients = <DefaultWardUnassignedPatients />;

  return <Ward {...{ wardBeds, wardUnassignedPatients }} />;
};

export default DefaultWardView;
