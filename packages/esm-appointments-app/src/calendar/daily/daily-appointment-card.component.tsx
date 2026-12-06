import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import {
  COLUMN_GAP_PX,
  formatAppointmentTimeRange,
  getAppointmentProviderName,
  getAppointmentServiceColor,
  type PositionedAppointment,
} from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyAppointmentCardProps {
  item: PositionedAppointment;
  topPx: number;
  heightPx: number;
  isCompact: boolean;
  serviceColorMap?: Map<string, string>;
}

const TOOLTIP_OFFSET_PX = 4;
const VIEWPORT_PADDING_PX = 8;

const DailyAppointmentCard: React.FC<DailyAppointmentCardProps> = ({
  item,
  topPx,
  heightPx,
  isCompact,
  serviceColorMap,
}) => {
  const { t } = useTranslation();
  const { appointment, column, totalColumns, displayEndMs } = item;
  const tooltipId = useId();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const [tooltipCoords, setTooltipCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  const serviceColor = useMemo(
    () => getAppointmentServiceColor(appointment, serviceColorMap),
    [appointment, serviceColorMap],
  );

  const patientName = appointment.patient?.name ?? '—';
  const providerName = useMemo(() => getAppointmentProviderName(appointment), [appointment]);
  const timeRange = useMemo(
    () =>
      appointment.startDateTime != null ? formatAppointmentTimeRange(appointment.startDateTime, displayEndMs) : '—',
    [appointment.startDateTime, displayEndMs],
  );

  const cardMeta = useMemo(() => [timeRange, providerName].filter(Boolean).join(' · '), [timeRange, providerName]);

  const statusLabel = appointment.status ? t(appointment.status, appointment.status) : null;
  const tooltipMeta = useMemo(
    () => [timeRange, appointment.service?.name, providerName, statusLabel].filter(Boolean).join(' · '),
    [timeRange, appointment.service?.name, providerName, statusLabel],
  );

  const ariaLabel = useMemo(
    () => [patientName, timeRange, providerName, appointment.service?.name, statusLabel].filter(Boolean).join(', '),
    [patientName, timeRange, providerName, appointment.service?.name, statusLabel],
  );

  const horizontalStyle = useMemo<React.CSSProperties>(() => {
    if (totalColumns <= 1) {
      return { left: '0px', width: '100%' };
    }
    const widthPct = 100 / totalColumns;
    const widthGapDeduction = ((totalColumns - 1) * COLUMN_GAP_PX) / totalColumns;
    const leftPct = (column * 100) / totalColumns;
    const leftGapOffset = (column * COLUMN_GAP_PX) / totalColumns;

    return {
      width: `calc(${widthPct}% - ${widthGapDeduction}px)`,
      left: column === 0 ? '0px' : `calc(${leftPct}% + ${leftGapOffset}px)`,
    };
  }, [column, totalColumns]);

  const updateTooltipPosition = useCallback(() => {
    const cardEl = cardRef.current;
    const tooltipEl = tooltipRef.current;
    if (!cardEl || !tooltipEl) {
      return;
    }

    const cardRect = cardEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();

    let top = cardRect.bottom + TOOLTIP_OFFSET_PX;
    if (
      top + tooltipRect.height > window.innerHeight - VIEWPORT_PADDING_PX &&
      cardRect.top - TOOLTIP_OFFSET_PX - tooltipRect.height >= VIEWPORT_PADDING_PX
    ) {
      top = cardRect.top - TOOLTIP_OFFSET_PX - tooltipRect.height;
    }

    const maxLeft = Math.max(VIEWPORT_PADDING_PX, window.innerWidth - tooltipRect.width - VIEWPORT_PADDING_PX);
    const left = Math.min(Math.max(VIEWPORT_PADDING_PX, cardRect.left), maxLeft);

    setTooltipCoords({ top, left, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!isTooltipOpen) {
      setTooltipCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    updateTooltipPosition();
  }, [isTooltipOpen, updateTooltipPosition]);

  useEffect(() => {
    if (!isTooltipOpen) {
      return;
    }

    const handleReposition = () => updateTooltipPosition();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTooltipOpen(false);
      }
    };

    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTooltipOpen, updateTooltipPosition]);

  return (
    <>
      <div
        ref={cardRef}
        tabIndex={0}
        role="group"
        aria-label={ariaLabel}
        aria-describedby={isTooltipOpen ? tooltipId : undefined}
        data-testid={`daily-appointment-card-${appointment.uuid}`}
        className={classNames(styles.appointmentCard, {
          [styles.appointmentCardCompact]: isCompact,
        })}
        style={
          {
            top: `${topPx}px`,
            height: `${heightPx}px`,
            ...horizontalStyle,
            '--service-color': serviceColor ?? '#0f62fe',
            borderLeftColor: serviceColor ?? '#0f62fe',
          } as React.CSSProperties
        }
        onMouseEnter={() => setIsTooltipOpen(true)}
        onMouseLeave={() => setIsTooltipOpen(false)}
        onFocus={() => setIsTooltipOpen(true)}
        onBlur={() => setIsTooltipOpen(false)}>
        <span className={styles.cardPatient}>{patientName}</span>
        <span className={styles.cardMeta}>{cardMeta}</span>
      </div>

      {isTooltipOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            data-testid={`daily-appointment-tooltip-${appointment.uuid}`}
            className={styles.appointmentTooltip}
            style={{
              top: `${tooltipCoords.top}px`,
              left: `${tooltipCoords.left}px`,
              visibility: tooltipCoords.ready ? 'visible' : 'hidden',
            }}>
            <span className={styles.tooltipPatient}>{patientName}</span>
            <span className={styles.tooltipDetails}> — {tooltipMeta}</span>
          </div>,
          document.body,
        )}
    </>
  );
};

export default DailyAppointmentCard;
