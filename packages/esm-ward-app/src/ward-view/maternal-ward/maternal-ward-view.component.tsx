import React from 'react';
import { useAppContext } from '@openmrs/esm-framework';
import { type MaternalWardViewContext } from '../../types';
import MaternalWardBeds from './maternal-ward-beds.component';
import MaternalWardUnassignedPatients from './maternal-ward-unassigned-patients.component';
import Ward from '../ward.component';

const MaternalWardView = () => {
  // The mother/child relationships are provided by WardHome so the ward header (and its admission
  // requests) keep working while the Beds tab is active and this view is unmounted.
  const { motherChildRelationships } = useAppContext<MaternalWardViewContext>('maternal-ward-view-context') ?? {};

  const wardBeds = <MaternalWardBeds {...motherChildRelationships} />;
  const wardUnassignedPatients = <MaternalWardUnassignedPatients />;

  return <Ward {...{ wardBeds, wardUnassignedPatients }} />;
};

export default MaternalWardView;
