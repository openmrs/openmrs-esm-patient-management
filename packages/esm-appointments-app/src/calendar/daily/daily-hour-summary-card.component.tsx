import React, { useMemo } from 'react';
import { Link, Tag } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { navigate } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { spaHomePage } from '../../constants';
import { type Appointment } from '../../types';
import { summarizeAppointmentsByService } from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyHourSummaryCardProps {
  hour: number;
  appointments: Array<Appointment>;
  peakOverlapCount: number;
  isoDate: string;
  serviceColorMap?: Map<string, string>;
  onOpenInTable?: (hour: number, appointments: Array<Appointment>) => void;
  openInTableRef?: React.Ref<HTMLAnchorElement>;
}

const DailyHourSummaryCard: React.FC<DailyHourSummaryCardProps> = ({
  hour,
  appointments,
  peakOverlapCount,
  isoDate,
  serviceColorMap,
  onOpenInTable,
  openInTableRef,
}) => {
  const { t } = useTranslation();
  const fallbackServiceName = t('unknownService', 'Unknown service');

  const serviceBreakdown = useMemo(
    () => summarizeAppointmentsByService(appointments, fallbackServiceName, serviceColorMap),
    [appointments, fallbackServiceName, serviceColorMap],
  );

  const tableHref = `${spaHomePage}/appointments/${isoDate}`;

  const handleOpenInTable = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }

    event.preventDefault();
    if (onOpenInTable) {
      onOpenInTable(hour, appointments);
    } else {
      navigate({ to: tableHref });
    }
  };

  return (
    <div className={styles.summaryCard} data-testid={`hour-summary-card-${hour}`}>
      <div className={styles.summaryHeader}>
        <div className={styles.summaryTitle}>
          {t('busyHourAppointmentCount', '{{count}} appointments', {
            count: appointments.length,
            defaultValue_one: '{{count}} appointment',
          })}
        </div>
        <Link
          ref={openInTableRef}
          href={tableHref}
          size="sm"
          renderIcon={ArrowRight}
          className={styles.openInTableLink}
          onClick={handleOpenInTable}>
          {t('openInTable', 'Open in table')}
        </Link>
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
            data-testid={`summary-service-chip-${service.key}`}
            style={service.color ? ({ '--service-color': service.color } as React.CSSProperties) : undefined}>
            <span className={styles.serviceChipContent}>
              <span
                className={styles.serviceSwatch}
                style={service.color ? { backgroundColor: service.color } : undefined}
                data-testid={`summary-service-swatch-${service.key}`}
                aria-hidden="true"
              />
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
