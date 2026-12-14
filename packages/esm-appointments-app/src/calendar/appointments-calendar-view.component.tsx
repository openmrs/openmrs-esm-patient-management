import React, { useState, useCallback, useMemo } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { navigate } from '@openmrs/esm-framework';
import { spaHomePage } from '../constants';
import { useAppointmentsByDate } from '../hooks/useAppointmentsByDate';
import { useAppointmentsCalendar } from '../hooks/useAppointmentsCalendar';
import { useAppointmentServices } from '../hooks/useAppointmentService';
import AppointmentsHeader from '../header/appointments-header.component';
import { useSelectedDate } from '../hooks/useSelectedDate';
import { useAppointmentsStore } from '../store';
import { type CalendarViewMode } from '../types';
import { addCalendarMonths, getCalendarFormat } from './calendar-utils';
import CalendarHeader from './header/calendar-header.component';
import MonthlyCalendarView from './monthly/monthly-calendar-view.component';
import { filterAppointmentsByServices, filterCalendarEventsByServices } from './daily/daily-calendar-utils';
import DailyCalendarView from './daily/daily-calendar-view.component';
import ServicesLegend from './services-legend.component';
import { buildServiceColorMap } from './utils/calendar-colors';
import styles from './appointments-calendar-view-view.scss';

const AppointmentsCalendarView: React.FC = () => {
  const { t } = useTranslation();
  const selectedDate = useSelectedDate();
  const [viewMode, setViewMode] = useState<CalendarViewMode>('monthly');
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<Dayjs>(dayjs(selectedDate));
  const { calendarServiceUuids, setCalendarServiceUuids } = useAppointmentsStore();
  const selectedServiceUuids = useMemo(() => calendarServiceUuids ?? [], [calendarServiceUuids]);
  const { calendarEvents, isLoading, error } = useAppointmentsCalendar(calendarSelectedDate.toISOString(), viewMode);
  const { serviceTypes } = useAppointmentServices();
  const serviceColorMap = useMemo(() => buildServiceColorMap(serviceTypes), [serviceTypes]);

  const { calendar } = getCalendarFormat();

  const handlePrev = useCallback(() => {
    if (viewMode === 'monthly') setCalendarSelectedDate((d) => addCalendarMonths(d, -1, calendar));
    else setCalendarSelectedDate((d) => d.subtract(1, 'day'));
  }, [viewMode, calendar]);

  const handleNext = useCallback(() => {
    if (viewMode === 'monthly') setCalendarSelectedDate((d) => addCalendarMonths(d, 1, calendar));
    else setCalendarSelectedDate((d) => d.add(1, 'day'));
  }, [viewMode, calendar]);

  const handleToday = useCallback(() => {
    setCalendarSelectedDate(dayjs());
  }, []);

  const handleBack = useCallback(() => {
    navigate({ to: `${spaHomePage}/appointments` });
  }, []);

  const handleViewModeChange = useCallback((mode: CalendarViewMode) => {
    setViewMode(mode);
  }, []);

  const handleSelectDate = useCallback((isoDate: string) => {
    setCalendarSelectedDate(dayjs(isoDate));
    setViewMode('daily');
  }, []);

  const dailyIsoDate = viewMode === 'daily' ? calendarSelectedDate.format('YYYY-MM-DD') : null;
  const {
    appointments: dailyAppointments,
    isLoading: isLoadingDaily,
    error: dailyError,
  } = useAppointmentsByDate(dailyIsoDate);

  const filteredDailyAppointments = useMemo(
    () => filterAppointmentsByServices(dailyAppointments, selectedServiceUuids),
    [dailyAppointments, selectedServiceUuids],
  );

  const filteredCalendarEvents = useMemo(
    () => filterCalendarEventsByServices(calendarEvents ?? [], selectedServiceUuids),
    [calendarEvents, selectedServiceUuids],
  );

  const fallbackServices = useMemo(() => {
    const map = new Map<string, { uuid: string; name: string; color?: string }>();
    dailyAppointments.forEach((appointment) => {
      const uuid = appointment.service?.uuid?.trim();
      const name = appointment.service?.name;
      if (uuid && name && !map.has(uuid)) {
        map.set(uuid, { uuid, name, color: serviceColorMap.get(uuid) ?? appointment.service?.color });
      }
    });
    calendarEvents?.forEach((event) => {
      event.services?.forEach((service) => {
        const uuid = service.serviceUuid?.trim();
        if (uuid && service.serviceName && !map.has(uuid)) {
          map.set(uuid, { uuid, name: service.serviceName, color: serviceColorMap.get(uuid) });
        }
      });
    });
    return Array.from(map.values());
  }, [calendarEvents, dailyAppointments, serviceColorMap]);

  const appointmentsCount = useMemo(() => {
    if (viewMode === 'daily') {
      return isLoadingDaily || dailyError ? null : filteredDailyAppointments.length;
    }
    if (isLoading || error) {
      return null;
    }
    const services = filteredCalendarEvents.flatMap((event) => event.services ?? []);
    return services.reduce((total, service) => total + (service.count ?? 0), 0);
  }, [
    viewMode,
    filteredDailyAppointments.length,
    isLoadingDaily,
    dailyError,
    filteredCalendarEvents,
    isLoading,
    error,
  ]);

  const legendServices = useMemo(() => {
    const legendMap = new Map<string, { uuid: string; name: string }>();
    filteredCalendarEvents.forEach((event) => {
      event.services?.forEach((service) => {
        const key = service.serviceUuid || service.serviceName;
        if (service.serviceName && key && !legendMap.has(key)) {
          legendMap.set(key, { name: service.serviceName, uuid: service.serviceUuid ?? key });
        }
      });
    });
    return Array.from(legendMap.values());
  }, [filteredCalendarEvents]);

  return (
    <div data-testid="appointments-calendar" className={styles.backgroundColor}>
      <AppointmentsHeader
        title={t('calendar', 'Calendar')}
        isCalendarView
        selectedServiceUuids={selectedServiceUuids}
        onServiceFilterChange={setCalendarServiceUuids}
        serviceColorMap={serviceColorMap}
        fallbackServices={fallbackServices}
      />
      <div className={styles.calendarContent}>
        <CalendarHeader
          viewMode={viewMode}
          calendarSelectedDate={calendarSelectedDate}
          appointmentsCount={appointmentsCount}
          onViewModeChange={handleViewModeChange}
          onToday={handleToday}
          onPrev={handlePrev}
          onNext={handleNext}
          onBack={handleBack}
        />
        {viewMode === 'monthly' && (
          <MonthlyCalendarView
            events={filteredCalendarEvents}
            calendarSelectedDate={calendarSelectedDate}
            onSelectDate={handleSelectDate}
            serviceColorMap={serviceColorMap}
          />
        )}
        {viewMode === 'daily' && (
          <DailyCalendarView
            calendarSelectedDate={calendarSelectedDate}
            serviceColorMap={serviceColorMap}
            selectedServiceUuids={selectedServiceUuids}
            onServiceFilterChange={setCalendarServiceUuids}
          />
        )}
      </div>
      <ServicesLegend services={legendServices} serviceColorMap={serviceColorMap} />
    </div>
  );
};

export default AppointmentsCalendarView;
