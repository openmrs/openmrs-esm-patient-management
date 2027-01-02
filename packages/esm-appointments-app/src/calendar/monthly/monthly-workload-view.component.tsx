import React, { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import classNames from 'classnames';
import dayjs, { type Dayjs } from 'dayjs';
import { Popover, PopoverContent } from '@carbon/react';
import { Close } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { useLayoutType } from '@openmrs/esm-framework';
import { type DailyAppointmentsCountByService } from '../../types';
import { formatInCalendar, getCalendarDayOfMonth, getCalendarFormat, isSameCalendarMonth } from '../calendar-utils';
import styles from './monthly-view-workload.scss';

export interface MonthlyWorkloadViewProps {
  events: Array<DailyAppointmentsCountByService>;
  eventsMap?: Map<string, DailyAppointmentsCountByService>;
  dateTime: Dayjs;
  calendarSelectedDate: Dayjs;
  showAllServices?: boolean;
  onSelectDate?: (isoDate: string) => void;
  index?: number;
  serviceColorMap?: Map<string, string>;
}

const MonthlyWorkloadView: React.FC<MonthlyWorkloadViewProps> = ({
  dateTime,
  events,
  eventsMap,
  calendarSelectedDate,
  showAllServices = false,
  onSelectDate,
  index,
  serviceColorMap,
}) => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const countButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  const cellRef = useRef<HTMLDivElement | null>(null);

  const { locale, calendar } = getCalendarFormat();

  const isToday = useMemo(() => dateTime.isSame(dayjs(), 'day'), [dateTime]);
  const isCurrentMonth = useMemo(
    () => isSameCalendarMonth(dateTime, calendarSelectedDate, calendar),
    [dateTime, calendarSelectedDate, calendar],
  );

  const popoverAlign = useMemo(() => {
    const isBelowFirstRow = index !== undefined ? index >= 7 : dateTime.date() > 7;
    const isRightSide = index !== undefined ? index % 7 >= 4 : false;
    if (isBelowFirstRow) {
      return isRightSide ? 'top-right' : 'top-left';
    }
    return isRightSide ? 'bottom-right' : 'bottom-left';
  }, [index, dateTime]);

  const dateFormatted = useMemo(
    () => ({
      dayNumber: getCalendarDayOfMonth(dateTime, calendar),
      popoverDate: formatInCalendar(
        dateTime.toDate(),
        { weekday: 'short', month: 'short', day: 'numeric' },
        locale,
        calendar,
      ),
      isoDate: dateTime.format('YYYY-MM-DD'),
    }),
    [dateTime, locale, calendar],
  );

  const currentData = useMemo(() => {
    if (eventsMap) {
      return eventsMap.get(dateFormatted.isoDate);
    }
    return events?.find((event) => dayjs(event.appointmentDate)?.format('YYYY-MM-DD') === dateFormatted.isoDate);
  }, [events, eventsMap, dateFormatted.isoDate]);

  const totalCount = currentData?.services?.reduce((sum, { count = 0 }) => sum + count, 0) ?? 0;

  const countLabel = `${totalCount} ${totalCount === 1 ? t('appt', 'appt') : t('appts', 'appts')}`;

  const maxVisible = layout === 'small-desktop' ? 2 : 3;

  const visibleServices = useMemo(() => {
    if (!currentData?.services) return [];
    return showAllServices ? currentData.services : currentData.services.slice(0, maxVisible);
  }, [currentData, showAllServices, maxVisible]);

  const hasHidden = useMemo(() => {
    if (!currentData?.services || showAllServices) return false;
    return currentData.services.length > maxVisible;
  }, [currentData?.services, showAllServices, maxVisible]);

  const handleCellClick = () => {
    if (totalCount === 0) return;
    returnFocusRef.current = null;
    setIsPopoverOpen((prev) => !prev);
  };

  const dismissPopover = () => {
    setIsPopoverOpen(false);
    (returnFocusRef.current ?? countButtonRef.current)?.focus();
  };

  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (cellRef.current && !cellRef.current.contains(e.target as Node)) {
      setIsPopoverOpen(false);
    }
  }, []);

  useEffect(() => {
    if (isPopoverOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPopoverOpen, handleClickOutside]);

  return (
    <Popover
      open={isPopoverOpen}
      align={popoverAlign}
      ref={cellRef}
      data-testid="popover-container"
      onKeyDown={(event) => {
        if (isPopoverOpen && event.key === 'Escape') {
          event.stopPropagation();
          dismissPopover();
        }
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setIsPopoverOpen(false);
        }
      }}>
      <div
        onClick={handleCellClick}
        data-testid={`workload-cell-${dateFormatted.isoDate}`}
        data-popover-open={isPopoverOpen}
        className={classNames(
          styles[isCurrentMonth ? 'monthly-cell' : 'monthly-cell-disabled'],
          {
            [styles['monthly-cell-today']]: isToday,
            [styles['monthly-cell-clickable']]: totalCount > 0,
            [styles.popoverOpen]: isPopoverOpen,
          },
          !showAllServices && {
            [styles.smallDesktop]: layout === 'small-desktop',
            [styles.largeDesktop]: layout !== 'small-desktop',
          },
        )}>
        <div className={styles.cellHeader}>
          {isToday ? (
            <span className={styles.todayCircle} data-testid="today-indicator">
              {dateFormatted.dayNumber}
            </span>
          ) : (
            <span
              className={isCurrentMonth ? styles.dateNumber : styles.dateNumberOtherMonth}
              data-testid={isCurrentMonth ? 'current-month-day' : 'other-month-day'}>
              {dateFormatted.dayNumber}
            </span>
          )}
          {totalCount > 0 && (
            <button
              ref={countButtonRef}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                returnFocusRef.current = event.currentTarget;
                setIsPopoverOpen((open) => !open);
              }}
              className={styles.totalBadge}
              aria-label={`${dateFormatted.popoverDate}, ${countLabel}`}
              aria-expanded={isPopoverOpen}>
              {countLabel}
            </button>
          )}
        </div>

        {currentData?.services && currentData.services.length > 0 && (
          <div className={styles.currentData} data-testid="current-data">
            {visibleServices.map(({ serviceName, serviceUuid, count }, i) => {
              const color = serviceColorMap?.get(serviceUuid ?? '');
              return (
                <div
                  key={`${serviceUuid}-${i}`}
                  className={styles.serviceArea}
                  data-testid={`service-area-${serviceUuid}`}
                  style={color ? ({ '--service-color': color } as React.CSSProperties) : undefined}>
                  <span
                    className={styles.swatch}
                    style={{ backgroundColor: color }}
                    data-testid={`service-swatch-${serviceUuid}`}
                  />
                  <span className={styles.serviceName}>{serviceName}</span>
                  <span className={styles.serviceCount}>{count}</span>
                </div>
              );
            })}
            {hasHidden && (
              <button
                type="button"
                aria-expanded={isPopoverOpen}
                className={styles.showMoreItems}
                onClick={(e) => {
                  e.stopPropagation();
                  returnFocusRef.current = e.currentTarget;
                  setIsPopoverOpen(true);
                }}>
                +{currentData.services.length - maxVisible} {t('more', 'more')}
              </button>
            )}
          </div>
        )}
      </div>

      <PopoverContent>
        <div
          hidden={!isPopoverOpen}
          className={styles.popoverCard}
          onClick={(e) => e.stopPropagation()}
          data-testid="popover-card">
          <div className={styles.popoverHeader}>
            <div className={styles.popoverTitleGroup}>
              <span className={styles.popoverDate}>{dateFormatted.popoverDate}</span>
              <span className={styles.popoverSubtitle}>
                {t('appointmentCount', '{{count}} appointment(s)', { count: totalCount })}
              </span>
            </div>
            <button
              type="button"
              className={styles.popoverCloseBtn}
              onClick={dismissPopover}
              aria-label={t('close', 'Close')}>
              <Close size={16} />
            </button>
          </div>
          <div className={styles.popoverDivider} />
          <div className={styles.popoverServiceList} data-testid="popover-service-list">
            {currentData?.services?.map(({ serviceName, serviceUuid, count }, i) => {
              const color = serviceColorMap?.get(serviceUuid ?? '');
              return (
                <div key={`${serviceUuid}-${i}`} className={styles.popoverServiceRow}>
                  <span className={styles.swatch} style={{ backgroundColor: color }} />
                  <span className={styles.popoverServiceName}>{serviceName}</span>
                  <span className={styles.popoverServiceCount}>{count}</span>
                </div>
              );
            })}
          </div>
          <div className={styles.popoverDivider} />
          <button
            type="button"
            className={styles.openDayViewLink}
            onClick={() => {
              setIsPopoverOpen(false);
              onSelectDate?.(dateFormatted.isoDate);
            }}>
            {t('openDayView', 'Open day view')} &rarr;
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default React.memo(MonthlyWorkloadView);
