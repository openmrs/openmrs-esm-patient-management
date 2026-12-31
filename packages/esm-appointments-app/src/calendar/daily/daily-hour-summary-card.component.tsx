import React, { useId, useMemo } from 'react';
import { Button, Tooltip } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { type Appointment } from '../../types';
import ServiceColorSwatch from '../service-color-swatch.component';
import { type ServiceSummaryItem, summarizeAppointmentsByService } from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface SummaryServiceChipProps {
  service: ServiceSummaryItem;
  isSelected: boolean;
  onSelectService?: (serviceUuid: string) => void;
}

const SummaryServiceChip: React.FC<SummaryServiceChipProps> = ({ service, isSelected, onSelectService }) => {
  const { t } = useTranslation();
  const labelId = useId();
  const isFilterable = Boolean(service.uuid && onSelectService);
  const chipStyle = service.color ? ({ '--service-color': service.color } as React.CSSProperties) : undefined;

  const chipContent = (
    <span className={styles.serviceChipContent}>
      <ServiceColorSwatch color={service.color} testId={`summary-service-swatch-${service.key}`} />
      <span>
        <span className={styles.serviceChipName}>{service.name}</span>{' '}
        <span className={styles.serviceChipCount}>{service.count}</span>
      </span>
    </span>
  );

  if (!isFilterable) {
    return (
      <button
        type="button"
        disabled
        className={styles.serviceChip}
        data-testid={`summary-service-chip-${service.key}`}
        style={chipStyle}>
        {chipContent}
      </button>
    );
  }

  const chipLabel = isSelected
    ? t('stopFilteringByServiceChip', 'Stop filtering by {{serviceName}}', {
        serviceName: service.name,
      })
    : t(
        'showAllServiceAppointmentsChip',
        'Show all {{serviceName}} appointments on this day ({{count}} appointments in this hour)',
        {
          serviceName: service.name,
          count: service.count,
          defaultValue_one: 'Show all {{serviceName}} appointments on this day ({{count}} appointment in this hour)',
        },
      );

  // Keep a separate hidden label element so autoAlign's visibility:hidden on closed popover content
  // does not wipe out the button's computed accessible name in AccName traversal.
  return (
    <>
      <span id={labelId} className={styles.visuallyHidden} aria-hidden="true">
        {chipLabel}
      </span>
      <Tooltip label={chipLabel} align="bottom" autoAlign className={styles.serviceChipTooltip}>
        <button
          type="button"
          aria-pressed={isSelected}
          aria-labelledby={labelId}
          className={styles.serviceChip}
          data-testid={`summary-service-chip-${service.key}`}
          style={chipStyle}
          onClick={() => onSelectService?.(service.uuid)}>
          {chipContent}
        </button>
      </Tooltip>
    </>
  );
};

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
    () => new Set((selectedServiceUuids ?? []).filter(Boolean)),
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
        {serviceBreakdown.map((service) => (
          <SummaryServiceChip
            key={service.key}
            service={service}
            isSelected={Boolean(service.uuid && selectedServiceSet.has(service.uuid))}
            onSelectService={onSelectService}
          />
        ))}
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
