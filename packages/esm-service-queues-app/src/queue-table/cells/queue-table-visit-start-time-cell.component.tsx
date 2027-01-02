import React from 'react';
import { type QueueTableColumnFunction, type QueueTableCellComponentProps, type QueueEntry } from '../../types';
import { formatDatetime } from '@openmrs/esm-framework';

export const queueTableVisitStartTimeColumn: QueueTableColumnFunction = (key, header) => {
  function getVisitStartTime(queueEntry: QueueEntry) {
    const startDatetime = queueEntry.visit?.startDatetime;
    if (!startDatetime) {
      return null;
    }
    // formatDatetime throws a RangeError on an invalid date, which would take the whole table down
    const startDate = new Date(startDatetime);
    return Number.isNaN(startDate.getTime()) ? null : formatDatetime(startDate);
  }

  const QueueTableVisitStartTimeCell = ({ queueEntry }: QueueTableCellComponentProps) => {
    return <span>{getVisitStartTime(queueEntry) ?? '--'}</span>;
  };

  return {
    key,
    header,
    CellComponent: QueueTableVisitStartTimeCell,
    getFilterableValue: getVisitStartTime,
  };
};
