import React, { useCallback, useEffect, useMemo } from 'react';
import {
  FormGroup,
  InlineNotification,
  RadioButton,
  RadioButtonGroup,
  RadioButtonSkeleton,
  Select,
  SelectItem,
  SelectSkeleton,
  Stack,
} from '@carbon/react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type TFunction } from 'i18next';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ResponsiveWrapper, showSnackbar, useConfig, useSession, type Visit } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../config-schema';
import { postQueueEntry } from './queue-fields.resource';
import { useMutateQueueEntries, useQueueEntries } from '../../hooks/useQueueEntries';
import { useQueueLocations } from '../hooks/useQueueLocations';
import { useQueues } from '../../hooks/useQueues';
import { getErrorMessage, isDuplicateQueueEntryError } from '../../modals/queue-entry-error.utils';
import { useServiceQueuesStore } from '../../store/store';
import { updateQueueEntry } from '../../modals/queue-entry-actions.resource';

export interface QueueFieldsProps {
  patientUuid?: string;
  setOnSubmit(onSubmit: (visit: Visit) => Promise<void>): void;
  defaultInitialServiceQueue?: string;
}

const createQueueServiceSchema = (t: TFunction) =>
  z.object({
    queueLocation: z.string().refine((value) => value !== '', {
      message: t('locationRequired', 'Location is required'),
    }),
    queueService: z.string().refine((value) => value !== '', {
      message: t('serviceRequired', 'Service is required'),
    }),
    priority: z.string().refine((value) => value !== '', {
      message: t('priorityRequired', 'Priority is required'),
    }),
  });

/**
 * This component contains form fields for starting a patient's queue entry.
 */

const QueueFields = React.memo(({ patientUuid, setOnSubmit, defaultInitialServiceQueue }: QueueFieldsProps) => {
  const { t } = useTranslation();
  const schema = useMemo(() => createQueueServiceSchema(t), [t]);
  const { sessionLocation } = useSession();
  const { queueLocations, isLoading: isLoadingQueueLocations } = useQueueLocations();

  // A patient cannot be added to a queue they are already in, so those queues are left out below
  const {
    queueEntries,
    isLoading: isLoadingQueueEntries,
    error: queueEntriesError,
  } = useQueueEntries({ patient: patientUuid, isEnded: false }, 'custom:(uuid,queue:(uuid))', Boolean(patientUuid));
  const activeQueueUuids = useMemo(() => new Set(queueEntries.map((entry) => entry.queue?.uuid)), [queueEntries]);

  const {
    concepts: { defaultStatusConceptUuid, defaultPriorityConceptUuid, emergencyPriorityConceptUuid },
    visitQueueNumberAttributeUuid,
  } = useConfig<ConfigObject>();
  const { selectedServiceUuid, selectedQueueLocationUuid } = useServiceQueuesStore();
  const { mutateQueueEntries } = useMutateQueueEntries();

  const {
    control,
    formState: { errors },
    setValue,
    trigger,
    watch,
    getValues,
    clearErrors,
  } = useForm({
    defaultValues: {
      queueLocation: selectedQueueLocationUuid ?? sessionLocation?.uuid ?? '',
      queueService: selectedServiceUuid ?? '',
      priority: '',
    },
    mode: 'all',
    resolver: zodResolver(schema),
  });

  const queueLocation = watch('queueLocation');
  const queueService = watch('queueService');
  const priority = watch('priority');

  const { queues, isLoading: isLoadingQueues } = useQueues(queueLocation);
  const memoizedQueues = useMemo(
    () =>
      queues
        .filter((q) => !activeQueueUuids.has(q.uuid))
        .map((q) => ({ uuid: q.uuid, name: q.name, allowedPriorities: q.allowedPriorities })),
    [activeQueueUuids, queues],
  );
  const priorities = useMemo(() => {
    return memoizedQueues.find((q) => q.uuid === queueService)?.allowedPriorities ?? [];
  }, [memoizedQueues, queueService]);
  const isPatientInEveryQueue = queues.length > 0 && memoizedQueues.length === 0;
  // Serves as both helper and error text, so an empty Service dropdown explains itself either way
  const patientInEveryQueueMessage = t(
    'patientInEveryQueueAtLocation',
    'This patient is already in every queue at this location',
  );

  const sortWeight = priority === emergencyPriorityConceptUuid ? 1 : 0;
  const isLoadingServices = isLoadingQueues || isLoadingQueueEntries;
  const isDataLoaded = !isLoadingQueueLocations && !isLoadingServices;

  const onSubmit = useCallback(
    async (visit: Visit) => {
      const isFormValid = await trigger();
      if (!isFormValid) throw new Error('Form validation failed');
      const formValues = getValues();
      const selectedQueueLocation = queueLocations.find((location) => location.id === formValues.queueLocation);
      const queueLocationName = selectedQueueLocation?.name;
      return postQueueEntry(
        visit.uuid,
        formValues.queueService,
        visit.patient.uuid,
        formValues.priority,
        defaultStatusConceptUuid,
        sortWeight,
        formValues.queueLocation,
        visitQueueNumberAttributeUuid,
      )
        .then((result) => {
          const createdQueueEntryUuid = result.data?.uuid;

          const undoOptions = createdQueueEntryUuid
            ? {
                actionButtonLabel: t('undo', 'Undo'),
                timeoutInMs: 6000,
                inline: true,
                onActionButtonClick: () => {
                  void updateQueueEntry(createdQueueEntryUuid, {
                    endedAt: new Date().toISOString(),
                  })
                    .then(() => {
                      mutateQueueEntries();

                      showSnackbar({
                        kind: 'success',
                        title: t('patientRemoved', 'Patient removed'),
                        subtitle: t('patientRemovedSuccessfully', 'Patient removed from queue successfully'),
                      });
                    })
                    .catch((error) => {
                      showSnackbar({
                        kind: 'error',
                        title: t('patientRemovedFailed', 'Error removing patient from queue'),
                        subtitle: getErrorMessage(error) || t('unknownError', 'An unknown error occurred'),
                      });
                    });
                },
              }
            : {};

          showSnackbar({
            kind: 'success',
            isLowContrast: true,
            title: t('patientMovedToQueueLocation', 'Patient moved to {{queueLocationName}}', {
              queueLocationName: queueLocationName ? queueLocationName : 'Service location',
            }),
            ...undoOptions,
          });
          mutateQueueEntries();
        })
        .catch((error) => {
          if (isDuplicateQueueEntryError(error)) {
            showSnackbar({
              title: t('patientAlreadyInQueue', 'Patient already in queue'),
              kind: 'warning',
              isLowContrast: false,
              subtitle: t('duplicateQueueEntry', 'This patient is already in the selected queue.'),
            });
            // Our view of the patient's entries was stale, so refresh it to drop the service
            mutateQueueEntries();
          } else {
            showSnackbar({
              title: t('queueEntryError', 'Error adding patient to the queue'),
              kind: 'error',
              isLowContrast: false,
              subtitle: getErrorMessage(error) || t('unknownError', 'An unknown error occurred'),
            });
          }
          throw error;
        });
    },
    [
      defaultStatusConceptUuid,
      mutateQueueEntries,
      sortWeight,
      t,
      trigger,
      visitQueueNumberAttributeUuid,
      getValues,
      queueLocations,
    ],
  );

  useEffect(() => {
    setOnSubmit?.(onSubmit);
  }, [onSubmit, setOnSubmit]);

  useEffect(() => {
    if (queueLocation && queueService) {
      const isServiceValid = memoizedQueues.some((queue) => queue.uuid === queueService);
      if (!isServiceValid) {
        setValue('queueService', '', { shouldValidate: isDataLoaded });
        setValue('priority', '', { shouldValidate: isDataLoaded });
      }
    }
  }, [queueLocation, memoizedQueues, queueService, setValue, isDataLoaded]);

  useEffect(() => {
    // A prefilled service is not known to be offered until the entries have loaded, so hold off on
    // the priority that would let it be submitted
    if (queueService && priorities.length > 0 && !isLoadingQueueEntries) {
      const isPriorityValid = priorities.some((p) => p.uuid === priority);
      if (!isPriorityValid) {
        const defaultPriority = priorities.find((p) => p.uuid === defaultPriorityConceptUuid) || priorities[0];
        setValue('priority', defaultPriority.uuid, { shouldValidate: false });
      }
    } else if (queueService && priorities.length === 0 && priority !== '') {
      setValue('priority', '', { shouldValidate: false });
    } else if (!queueService && priority !== '') {
      setValue('priority', '', { shouldValidate: false });
      clearErrors('priority');
    }
  }, [queueService, priorities, priority, defaultPriorityConceptUuid, isLoadingQueueEntries, setValue, clearErrors]);

  useEffect(() => {
    if (!queueLocation) {
      setValue('queueService', '', { shouldValidate: false });
      setValue('priority', '', { shouldValidate: false });
      clearErrors(['queueService', 'priority']);
    }
  }, [queueLocation, setValue, clearErrors]);

  return (
    /*
     * Do not style this component directly. It is used in multiple contexts:
     * 1. As an extension in the Visit form in the Patient Chart
     * 2. In the Add patient to queue modal
     *
     * Instead, use the parent component's styling context or create a wrapper component with specific styles.
     */
    <Stack gap={5}>
      <ResponsiveWrapper>
        <FormGroup legendText={t('queueLocation', 'Queue Location')}>
          <Controller
            name="queueLocation"
            control={control}
            render={({ field }) =>
              isLoadingQueueLocations ? (
                <SelectSkeleton />
              ) : (
                <Select
                  {...field}
                  labelText=""
                  id="queueLocation"
                  invalid={!!errors.queueLocation}
                  invalidText={errors.queueLocation?.message}
                  onChange={(event) => {
                    field.onChange(event.target.value);
                    if (event.target.value !== queueLocation) {
                      setValue('queueService', '', { shouldValidate: false });
                      setValue('priority', '', { shouldValidate: false });
                      clearErrors(['queueService', 'priority']);
                    }
                  }}>
                  <SelectItem text={t('selectQueueLocation', 'Select a queue location')} value="" />
                  {queueLocations.map((location) => (
                    <SelectItem key={location.id} text={location.name} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </Select>
              )
            }
          />
        </FormGroup>
      </ResponsiveWrapper>

      {queueLocation && (
        <FormGroup legendText={t('service', 'Service')}>
          <Controller
            name="queueService"
            control={control}
            render={({ field }) =>
              isLoadingServices ? (
                <SelectSkeleton />
              ) : !queues.length ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  subtitle={t('configureServices', 'Please configure services to continue.')}
                  title={t('noServicesConfigured', 'No services configured')}
                />
              ) : (
                <Select
                  {...field}
                  labelText=""
                  id="queueService"
                  helperText={isPatientInEveryQueue ? patientInEveryQueueMessage : undefined}
                  invalid={!!errors.queueService}
                  invalidText={isPatientInEveryQueue ? patientInEveryQueueMessage : errors.queueService?.message}
                  onChange={(event) => {
                    field.onChange(event.target.value);
                    if (event.target.value !== queueService) {
                      setValue('priority', '', { shouldValidate: false });
                      clearErrors('priority');
                    }
                  }}>
                  <SelectItem text={t('selectQueueService', 'Select a queue service')} value="" />
                  {memoizedQueues?.map((service) => (
                    <SelectItem key={service.uuid} text={service.name} value={service.uuid}>
                      {service.name}
                    </SelectItem>
                  ))}
                </Select>
              )
            }
          />
          {queueEntriesError && (
            <InlineNotification
              kind="warning"
              lowContrast
              title={t('activeQueueEntriesUnavailable', 'Cannot check the patient’s current queues')}
              subtitle={t(
                'activeQueueEntriesUnavailableDetail',
                'The list shows all services, including the queues this patient is already in. If you select one of those, the system rejects the entry when you save.',
              )}
            />
          )}
        </FormGroup>
      )}
      {/* Status section of the form would go here; historical version of this code can be found at
      https://github.com/openmrs/openmrs-esm-patient-management/blame/6c31e5ff2579fc89c2fd0d12c13510a1f2e913e0/packages/esm-service-queues-app/src/patient-search/visit-form-queue-fields/visit-form-queue-fields.component.tsx#L115 */}

      {queueLocation && queueService && (
        <FormGroup legendText={t('priority', 'Priority')}>
          <Controller
            name="priority"
            control={control}
            render={({ field }) =>
              isLoadingServices ? (
                <RadioButtonGroup name="priority">
                  <RadioButtonSkeleton />
                  <RadioButtonSkeleton />
                  <RadioButtonSkeleton />
                </RadioButtonGroup>
              ) : !priorities?.length ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  title={t('noPrioritiesForServiceTitle', 'No priorities available')}>
                  {t(
                    'noPrioritiesForService',
                    'The selected service does not have any allowed priorities. This is an error in configuration. Please contact your system administrator.',
                  )}
                </InlineNotification>
              ) : (
                <RadioButtonGroup
                  {...field}
                  id="priority"
                  valueSelected={field.value}
                  onChange={(uuid) => field.onChange(uuid)}>
                  {priorities.map(({ uuid, display }) => (
                    <RadioButton key={uuid} labelText={display} value={uuid} />
                  ))}
                </RadioButtonGroup>
              )
            }
          />
        </FormGroup>
      )}
    </Stack>
  );
});

export default QueueFields;
