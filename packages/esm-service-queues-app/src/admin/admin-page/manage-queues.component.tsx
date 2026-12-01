import React, { useCallback, useMemo } from 'react';
import {
  Button,
  DataTable,
  DataTableSkeleton,
  Layer,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { ErrorState, launchWorkspace2, useLayoutType } from '@openmrs/esm-framework';
import { useQueueRooms, useQueuesMutable } from '../queue-admin.resource';
import EmptyState from '../../empty-state/empty-state.component';
import QueueActionMenu from './queue-action-menu.component';
import QueueRoomActionMenu from './queue-room-action-menu.component';
import styles from './admin-page.scss';

const ManageQueues: React.FC = () => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const isTablet = layout === 'tablet';
  const responsiveSize = isTablet ? 'lg' : 'sm';

  const { queues, isLoading: isLoadingQueues, error: queuesError } = useQueuesMutable();
  const { queueRooms, isLoading: isLoadingQueueRooms, error: queueRoomsError } = useQueueRooms();

  const queueTableHeaders = useMemo(
    () => [
      {
        key: 'name',
        header: t('name', 'Name'),
      },
      {
        key: 'description',
        header: t('description', 'Description'),
      },
      {
        key: 'service',
        header: t('service', 'Service'),
      },
      {
        key: 'location',
        header: t('location', 'Location'),
      },
    ],
    [t],
  );

  const queueRoomTableHeaders = useMemo(
    () => [
      {
        key: 'name',
        header: t('name', 'Name'),
      },
      {
        key: 'description',
        header: t('description', 'Description'),
      },
      {
        key: 'queue',
        header: t('queue', 'Queue'),
      },
    ],
    [t],
  );

  const handleAddQueue = useCallback(() => {
    launchWorkspace2('service-queues-service-form');
  }, []);

  const handleAddQueueRoom = useCallback(() => {
    launchWorkspace2('service-queues-room-workspace');
  }, []);

  const queuesByUuid = useMemo(() => new Map(queues?.map((queue) => [queue.uuid, queue]) ?? []), [queues]);
  const queueRoomsByUuid = useMemo(() => new Map(queueRooms?.map((room) => [room.uuid, room]) ?? []), [queueRooms]);

  const queueTableRows = useMemo(() => {
    return (
      queues?.map((queue) => ({
        id: queue.uuid,
        name: queue.name || queue.display,
        description: queue.description || '--',
        service: queue.service?.display || '--',
        location: queue.location?.display || '--',
      })) || []
    );
  }, [queues]);

  const queueRoomTableRows = useMemo(() => {
    return (
      queueRooms?.map((room) => ({
        id: room.uuid,
        name: room.name || room.display,
        description: room.description || '--',
        queue: room.queue?.display || '--',
      })) || []
    );
  }, [queueRooms]);

  return (
    <div className={styles.manageQueues}>
      {/* Queues Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>{t('queues', 'Queues')}</h2>
          {!queuesError && (
            <Button kind="ghost" renderIcon={(props) => <Add size={16} {...props} />} onClick={handleAddQueue}>
              {t('addQueue', 'Add queue')}
            </Button>
          )}
        </div>
        {isLoadingQueues ? (
          <DataTableSkeleton role="progressbar" compact={!isTablet} zebra columnCount={5} rowCount={3} />
        ) : queuesError ? (
          <ErrorState error={queuesError} headerTitle={t('queues', 'Queues')} />
        ) : (
          <Layer className={styles.tableSection}>
            <DataTable
              rows={queueTableRows}
              headers={queueTableHeaders}
              isSortable
              size={responsiveSize}
              useZebraStyles>
              {({ rows, headers, getHeaderProps, getTableProps }) => (
                <TableContainer className={styles.tableContainer}>
                  <Table {...getTableProps()} aria-label={t('queues', 'Queues')}>
                    <TableHead>
                      <TableRow>
                        {headers.map((header) => {
                          const { key, ...headerProps } = getHeaderProps({ header });
                          return (
                            <TableHeader key={key} {...headerProps}>
                              {header.header}
                            </TableHeader>
                          );
                        })}
                        <TableHeader aria-label={t('actions', 'Actions')} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((row) => {
                        const queue = queuesByUuid.get(row.id);
                        return (
                          <TableRow key={row.id}>
                            {row.cells.map((cell) => (
                              <TableCell key={cell.id}>{cell.value}</TableCell>
                            ))}
                            <TableCell className="cds--table-column-menu">
                              {queue && <QueueActionMenu queue={queue} />}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </DataTable>
            {queueTableRows.length === 0 && <EmptyState displayText={t('noQueuesToDisplay', 'No queues to display')} />}
          </Layer>
        )}
      </div>

      {/* Queue Rooms Section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>{t('queueRooms', 'Queue rooms')}</h2>
          {!queueRoomsError && (
            <Button kind="ghost" renderIcon={(props) => <Add size={16} {...props} />} onClick={handleAddQueueRoom}>
              {t('addQueueRoom', 'Add queue room')}
            </Button>
          )}
        </div>
        {isLoadingQueueRooms ? (
          <DataTableSkeleton role="progressbar" compact={!isTablet} zebra columnCount={4} rowCount={3} />
        ) : queueRoomsError ? (
          <ErrorState error={queueRoomsError} headerTitle={t('queueRooms', 'Queue rooms')} />
        ) : (
          <Layer className={styles.tableSection}>
            <DataTable
              rows={queueRoomTableRows}
              headers={queueRoomTableHeaders}
              isSortable
              size={responsiveSize}
              useZebraStyles>
              {({ rows, headers, getHeaderProps, getTableProps }) => (
                <TableContainer className={styles.tableContainer}>
                  <Table {...getTableProps()} aria-label={t('queueRooms', 'Queue rooms')}>
                    <TableHead>
                      <TableRow>
                        {headers.map((header) => {
                          const { key, ...headerProps } = getHeaderProps({ header });
                          return (
                            <TableHeader key={key} {...headerProps}>
                              {header.header}
                            </TableHeader>
                          );
                        })}
                        <TableHeader aria-label={t('actions', 'Actions')} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((row) => {
                        const queueRoom = queueRoomsByUuid.get(row.id);
                        return (
                          <TableRow key={row.id}>
                            {row.cells.map((cell) => (
                              <TableCell key={cell.id}>{cell.value}</TableCell>
                            ))}
                            <TableCell className="cds--table-column-menu">
                              {queueRoom && <QueueRoomActionMenu queueRoom={queueRoom} />}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </DataTable>
            {queueRoomTableRows.length === 0 && (
              <EmptyState displayText={t('noQueueRoomsToDisplay', 'No queue rooms to display')} />
            )}
          </Layer>
        )}
      </div>
    </div>
  );
};

export default ManageQueues;
