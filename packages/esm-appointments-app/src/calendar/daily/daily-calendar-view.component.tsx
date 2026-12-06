import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { InlineLoading, InlineNotification } from '@carbon/react';
import { CaretDown, CaretUp } from '@carbon/react/icons';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { formatHourLabel } from '../utils/calendar-colors';
import DailyAppointmentCard from './daily-appointment-card.component';
import {
  buildTimelineSections,
  computeCardGeometry,
  HOUR_HEIGHT_PX,
  layoutDayAppointments,
} from './daily-calendar-utils';
import styles from './daily-calendar-view.scss';

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
}

const MIN_COLUMN_WIDTH_OVERFLOW_PX = 150;
const HOUR_GUTTER_WIDTH_PX = 80;

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({ calendarSelectedDate, serviceColorMap }) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const { appointments, isLoading, error } = useAppointmentsByDate(isoDate);
  const [expandedIntervals, setExpandedIntervals] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setExpandedIntervals(new Set());
  }, [isoDate]);

  const positionedAppointments = useMemo(
    () => layoutDayAppointments(appointments, calendarSelectedDate),
    [appointments, calendarSelectedDate],
  );

  const sections = useMemo(() => buildTimelineSections(positionedAppointments), [positionedAppointments]);

  const toggleEmptyInterval = useCallback((sectionId: string) => {
    setExpandedIntervals((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  }, []);

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.loadingState}>
          <InlineLoading description={t('loadingAppointments', 'Loading appointments…')} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.errorState}>
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title={t('errorLoadingAppointments', 'Error loading appointments')}
            subtitle={error.message}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container} data-testid="daily-calendar-timeline">
      {sections.map((section) => {
        if (section.type === 'empty') {
          const isExpanded = expandedIntervals.has(section.id);
          const panelId = `empty-interval-hours-${section.id}`;

          return (
            <div key={section.id} className={styles.emptySection} data-testid={`empty-interval-${section.id}`}>
              <div className={styles.emptyIntervalHeader}>
                <div className={styles.emptyIntervalInfo}>
                  <span className={styles.emptyRangeLabel}>{section.rangeLabel}</span>
                  <span className={styles.emptyBadge}>{t('noAppointments', 'No appointments')}</span>
                </div>
                <button
                  type="button"
                  className={styles.expandToggleButton}
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  onClick={() => toggleEmptyInterval(section.id)}>
                  {isExpanded ? <CaretUp size={16} /> : <CaretDown size={16} />}
                  <span>{isExpanded ? t('collapse', 'Collapse') : t('expand', 'Expand')}</span>
                </button>
              </div>

              {isExpanded && (
                <div id={panelId} className={styles.expandedEmptyRows}>
                  {section.hours.map((hr) => (
                    <div key={hr} className={styles.emptyHourRow} data-testid={`expanded-empty-hour-${hr}`}>
                      <div className={styles.hourLabel}>{formatHourLabel(hr)}</div>
                      <div className={styles.emptyHourSlot} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        }

        const maxColumns = section.appointments.reduce((max, item) => Math.max(max, item.totalColumns), 1);
        const segmentMinWidth =
          maxColumns > 4 ? `${HOUR_GUTTER_WIDTH_PX + maxColumns * MIN_COLUMN_WIDTH_OVERFLOW_PX}px` : undefined;
        const segmentHeightPx = section.hours.length * HOUR_HEIGHT_PX;

        return (
          <div
            key={section.id}
            className={styles.activeSegment}
            style={segmentMinWidth ? { minWidth: segmentMinWidth } : undefined}
            data-testid={`active-segment-${section.id}`}>
            <div className={styles.hourLabelsColumn}>
              {section.hours.map((hr) => (
                <div key={hr} className={styles.hourLabelCell} style={{ height: `${HOUR_HEIGHT_PX}px` }}>
                  {formatHourLabel(hr)}
                </div>
              ))}
            </div>
            <div className={styles.timelineTrack} style={{ height: `${segmentHeightPx}px` }}>
              {section.hours.map((hr) => (
                <div key={hr} className={styles.hourGridLine} style={{ height: `${HOUR_HEIGHT_PX}px` }} />
              ))}
              <div className={styles.appointmentsLayer}>
                {section.appointments.map((item) => {
                  const { topPx, heightPx, isCompact } = computeCardGeometry(
                    item,
                    section.startHour,
                    section.hours.length,
                  );

                  return (
                    <DailyAppointmentCard
                      key={item.appointment.uuid}
                      item={item}
                      topPx={topPx}
                      heightPx={heightPx}
                      isCompact={isCompact}
                      serviceColorMap={serviceColorMap}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default DailyCalendarView;
