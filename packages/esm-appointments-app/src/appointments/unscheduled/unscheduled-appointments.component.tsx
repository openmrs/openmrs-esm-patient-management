import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  DataTableSkeleton,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableToolbar,
  TableToolbarContent,
  TableToolbarSearch,
} from '@carbon/react';
import { Download } from '@carbon/react/icons';
import { ConfigurableLink, EmptyCard, useConfig, usePagination } from '@openmrs/esm-framework';
import { useUnscheduledAppointments } from '../../hooks/useUnscheduledAppointments';
import { exportUnscheduledAppointmentsToSpreadsheet } from '../../helpers/excel';
import { getGender } from '../../helpers';
import { getPageSizes, useSearchResults } from '../utils';
import { type ConfigObject } from '../../config-schema';

const UnscheduledAppointments: React.FC = () => {
  const { t } = useTranslation();
  const [pageSize, setPageSize] = useState(25);

  const [searchString, setSearchString] = useState('');
  const { data: unscheduledAppointments, isLoading, error } = useUnscheduledAppointments();
  const searchResults = useSearchResults(unscheduledAppointments, searchString);
  const { customPatientChartUrl } = useConfig<ConfigObject>();

  const headerData = [
    {
      header: t('patientName', 'Patient name'),
      key: 'name',
    },
    {
      header: t('identifier', 'Identifier'),
      key: 'identifier',
    },
    {
      header: t('gender', 'Gender'),
      key: 'gender',
    },
    {
      header: t('phoneNumber', 'Phone number'),
      key: 'phoneNumber',
    },
  ];

  const { results, currentPage, goTo } = usePagination(searchResults, pageSize);
  // Carbon needs at least one page size to render its page-size selector, and a search that matches nothing
  // leaves getPageSizes with none.
  const pageSizes = getPageSizes(searchResults, pageSize);
  const availablePageSizes = pageSizes.length > 0 ? pageSizes : [pageSize];

  // Narrowing the results with the search box can leave the user on a page that no longer exists, which renders
  // an empty table.
  useEffect(() => {
    goTo(1);
  }, [goTo, searchString]);

  const rowData = results?.map((visit) => ({
    id: `${visit.uuid}`,
    name: (
      <ConfigurableLink
        style={{ textDecoration: 'none' }}
        to={customPatientChartUrl}
        templateParams={{ patientUuid: visit.uuid }}>
        {visit.name}
      </ConfigurableLink>
    ),
    gender: getGender(visit.gender, t),
    phoneNumber: visit.phoneNumber === '' ? '--' : visit.phoneNumber,
    identifier: visit?.identifier ?? '--',
  }));

  if (isLoading) {
    return <DataTableSkeleton />;
  }

  if (!unscheduledAppointments?.length) {
    return (
      <EmptyCard
        displayText={t('unscheduledAppointments_lower', 'unscheduled appointments')}
        headerTitle={t('unscheduledAppointments', 'Unscheduled appointments')}
      />
    );
  }

  return (
    <div>
      <DataTable rows={rowData} headers={headerData} isSortable>
        {({ rows, headers, getHeaderProps, getTableProps }) => (
          <TableContainer
            title={`${t('unscheduledAppointments', 'Unscheduled appointments')} ${unscheduledAppointments.length}`}
            description={t('totalCount', 'Total {{total}}', { total: searchResults.length })}>
            <TableToolbar>
              <TableToolbarContent>
                <TableToolbarSearch
                  style={{ backgroundColor: '#f4f4f4' }}
                  tabIndex={0}
                  onChange={(_, value) => setSearchString(value ?? '')}
                />
                <Button
                  size="lg"
                  kind="tertiary"
                  renderIcon={Download}
                  onClick={() => exportUnscheduledAppointmentsToSpreadsheet(unscheduledAppointments)}>
                  {t('download', 'Download')}
                </Button>
              </TableToolbarContent>
            </TableToolbar>
            <Table {...getTableProps()}>
              <TableHead>
                <TableRow>
                  {headers.map((header) => (
                    <TableHeader {...getHeaderProps({ header })}>{header.header}</TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.cells.map((cell) => (
                      <TableCell key={cell.id}>{cell.value}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DataTable>

      <Pagination
        backwardText={t('previousPage', 'Previous page')}
        forwardText={t('nextPage', 'Next page')}
        page={currentPage}
        pageNumberText={t('pageNumber', 'Page number')}
        pageSize={pageSize}
        onChange={({ page, pageSize }) => {
          goTo(page);
          setPageSize(pageSize);
        }}
        pageSizes={availablePageSizes}
        totalItems={searchResults.length ?? 0}
      />
    </div>
  );
};

export default UnscheduledAppointments;
