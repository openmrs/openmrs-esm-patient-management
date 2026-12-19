import React, { useMemo } from 'react';
import { Tag } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { type Appointment } from '../../types';
import ServiceColorSwatch from '../service-color-swatch.component';
import { summarizeAppointmentsByService } from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyHourSummaryCardProps {
  hour: number;
  appointments: Array<Appointment>;
  peakOverlapCount: number;
  serviceColorMap?: Map<string, string>;
}

const DailyHourSummaryCard: React.FC<DailyHourSummaryCardProps> = ({
  hour,
  appointments,
  peakOverlapCount,
  serviceColorMap,
}) => {
  const { t } = useTranslation();
  const fallbackServiceName = t('unknownService', 'Unknown service');

  const serviceBreakdown = useMemo(
    () => summarizeAppointmentsByService(appointments, fallbackServiceName, serviceColorMap),
    [appointments, fallbackServiceName, serviceColorMap],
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
        {t(
          'busyHourOverlapNote',
          '{{count}} overlap at once — over the legible limit. Narrow it down or open the full list.',
          {
            count: peakOverlapCount,
            defaultValue_one:
              '{{count}} overlaps at once — over the legible limit. Narrow it down or open the full list.',
          },
        )}
      </p>
      <div className={styles.serviceChips} data-testid={`hour-summary-services-${hour}`}>
        {serviceBreakdown.map((service) => (
          <Tag
            key={service.key}
            type="gray"
            size="sm"
            className={styles.serviceChip}
            data-testid={`summary-service-chip-${service.key}`}>
            <span className={styles.serviceChipContent}>
              <ServiceColorSwatch color={service.color} testId={`summary-service-swatch-${service.key}`} />
              <span className={styles.serviceChipName}>{service.name}</span>{' '}
              <span className={styles.serviceChipCount}>{service.count}</span>
            </span>
          </Tag>
        ))}
      </div>
    </div>
  );
};

export default DailyHourSummaryCard;
