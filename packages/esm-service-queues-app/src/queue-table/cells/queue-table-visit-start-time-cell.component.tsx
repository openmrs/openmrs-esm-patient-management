import React from 'react';
import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import { type QueueTableColumnFunction, type QueueTableCellComponentProps, type QueueEntry } from '../../types';

export function getVisitStartTime(queueEntry: QueueEntry) {
  // A queue entry can exist without a visit (the REST API does not require one), and
  // `formatDatetime` throws a RangeError on an invalid date, which takes the whole table down.
  const startDatetime = queueEntry.visit?.startDatetime;
  const startDate = startDatetime ? parseDate(startDatetime) : null;

  return startDate && !isNaN(startDate.getTime()) ? formatDatetime(startDate) : '--';
}

export const QueueTableVisitStartTimeCell = ({ queueEntry }: QueueTableCellComponentProps) => {
  return <span>{getVisitStartTime(queueEntry)}</span>;
};

export const queueTableVisitStartTimeColumn: QueueTableColumnFunction = (key, header) => ({
  key,
  header,
  CellComponent: QueueTableVisitStartTimeCell,
  getFilterableValue: getVisitStartTime,
});
