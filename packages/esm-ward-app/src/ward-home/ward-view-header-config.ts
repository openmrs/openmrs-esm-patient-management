import { type ComponentType } from 'react';
import { type WardPatientCardType, WardMetricType } from '../types';
import DefaultWardPatientCardHeader from '../ward-view/default-ward/default-ward-patient-card-header.component';
import DefaultWardPendingPatients from '../ward-view/default-ward/default-ward-pending-patients.component';
import MaternalWardPatientCardHeader from '../ward-view/maternal-ward/maternal-ward-patient-card-header.component';
import MaternalWardPendingPatients from '../ward-view/maternal-ward/maternal-ward-pending-patients.component';

const defaultWardMetrics = [
  WardMetricType.PATIENTS,
  WardMetricType.FREE_BEDS,
  WardMetricType.TOTAL_BEDS,
  WardMetricType.PENDING_OUT,
];

const maternalWardMetrics = [
  WardMetricType.PATIENTS,
  WardMetricType.FEMALES_OF_REPRODUCTIVE_AGE,
  WardMetricType.NEWBORNS,
  WardMetricType.FREE_BEDS,
  WardMetricType.TOTAL_BEDS,
  WardMetricType.PENDING_OUT,
];

export interface WardViewHeaderConfig {
  WardPatientHeader: WardPatientCardType;
  WardPendingPatients: ComponentType;
  metrics: WardMetricType[];
}

/**
 * Resolves the ward-view-specific pieces (patient card header, pending patient cards and metrics)
 * needed to render the ward view header. Ward views are keyed by the configured ward type, which
 * also serves as the extension slot name for the ward view.
 */
export function getWardViewHeaderConfig(wardId: string): WardViewHeaderConfig {
  if (wardId === 'maternal-ward') {
    return {
      WardPatientHeader: MaternalWardPatientCardHeader,
      WardPendingPatients: MaternalWardPendingPatients,
      metrics: maternalWardMetrics,
    };
  }

  return {
    WardPatientHeader: DefaultWardPatientCardHeader,
    WardPendingPatients: DefaultWardPendingPatients,
    metrics: defaultWardMetrics,
  };
}
