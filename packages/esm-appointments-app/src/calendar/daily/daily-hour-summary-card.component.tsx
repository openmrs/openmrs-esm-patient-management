import React, { useMemo } from 'react';
import classNames from 'classnames';
import { Button } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { type Appointment } from '../../types';
import ServiceColorSwatch from '../service-color-swatch.component';
import { summarizeAppointmentsByService } from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyHourSummaryCardProps {
  hour: number;
  appointments: Array<Appointment>;
  peakConcurrentCount: number;
  serviceColorMap?: Map<string, string>;
  selectedServiceUuids?: ReadonlyArray<string>;
  onSelectService?: (serviceUuid: string) => void;
  onOpenInTable: (hour: number) => void;
  openInTableRef: React.Ref<HTMLButtonElement>;
}

const DailyHourSummaryCard: React.FC<DailyHourSummaryCardProps> = ({
  hour,
  appointments,
  peakConcurrentCount,
  serviceColorMap,
  selectedServiceUuids,
  onSelectService,
  onOpenInTable,
  openInTableRef,
}) => {
  const { t } = useTranslation();
  const fallbackServiceName = t('unknownService', 'Unknown service');

  const serviceBreakdown = useMemo(
    () => summarizeAppointmentsByService(appointments, fallbackServiceName, serviceColorMap),
    [appointments, fallbackServiceName, serviceColorMap],
  );

  const selectedServiceSet = useMemo(
    () => new Set((selectedServiceUuids ?? []).map((uuid) => uuid.trim()).filter(Boolean)),
    [selectedServiceUuids],
  );

  return (
    <div className={styles.summaryCard} data-testid={`hour-summary-card-${hour}`}>
      <div className={styles.summaryTitle}>
        {t('busyHourAppointmentCount', '{{count}} appointments', {
          count: appointments.length,
          defaultValue_one: '{{count}} appointment',
        })}
      </div>
      <p className={styles.summaryNote}>
        {t('busyHourOverlapNote', '{{count}} overlap at once — over the legible limit.', {
          count: peakConcurrentCount,
          defaultValue_one: '{{count}} overlaps at once — over the legible limit.',
        })}
      </p>
      <div className={styles.serviceChips} data-testid={`hour-summary-services-${hour}`}>
        {serviceBreakdown.map((service) => {
          const normalizedUuid = service.uuid.trim();
          const isFilterable = Boolean(normalizedUuid && onSelectService);
          const isSelected = Boolean(normalizedUuid && selectedServiceSet.has(normalizedUuid));

          return (
            <button
              key={service.key}
              type="button"
              disabled={!isFilterable}
              aria-pressed={isFilterable ? isSelected : undefined}
              aria-label={
                isFilterable
                  ? t('filterByServiceChip', 'Filter by {{serviceName}} ({{count}} appointments)', {
                      serviceName: service.name,
                      count: service.count,
                      defaultValue_one: 'Filter by {{serviceName}} ({{count}} appointment)',
                    })
                  : undefined
              }
              className={classNames(styles.serviceChip, {
                [styles.serviceChipSelected]: isSelected,
              })}
              data-testid={`summary-service-chip-${service.key}`}
              style={service.color ? ({ '--service-color': service.color } as React.CSSProperties) : undefined}
              onClick={() => {
                if (isFilterable) {
                  onSelectService?.(normalizedUuid);
                }
              }}>
              <span className={styles.serviceChipContent}>
                <ServiceColorSwatch color={service.color} testId={`summary-service-swatch-${service.key}`} />
                <span>
                  <span className={styles.serviceChipName}>{service.name}</span>{' '}
                  <span className={styles.serviceChipCount}>{service.count}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <Button
        ref={openInTableRef}
        kind="ghost"
        size="sm"
        renderIcon={ArrowRight}
        className={styles.openInTableButton}
        onClick={() => onOpenInTable(hour)}>
        {t('openInTable', 'Open in table')}
      </Button>
    </div>
  );
};

export default DailyHourSummaryCard;
