import React, { useMemo } from 'react';
import { z } from 'zod';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Button,
  Form,
  FormGroup,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Stack,
  TextArea,
  TextInput,
} from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { getCoreTranslation, type Location } from '@openmrs/esm-framework';
import type { BedType, BedTypeData } from '../types';

// The backend stores the display name in a varchar(10) column
const displayNameMaxLength = 10;

interface BedAdministrationFormProps {
  allLocations: Location[];
  availableBedTypes: Array<BedType>;
  handleSubmission?: (formData: BedTypeData) => void;
  headerTitle: string;
  initialData: BedTypeData;
  closeModal: () => void;
}

const BedTypeAdministrationForm: React.FC<BedAdministrationFormProps> = ({
  handleSubmission,
  headerTitle,
  initialData,
  closeModal,
}) => {
  const { t } = useTranslation();

  const bedTypeSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1, t('bedTypeNameRequired', 'Name is required')).max(255),
        displayName: z
          .string()
          .trim()
          .min(1, t('bedTypeDisplayNameRequired', 'Display name is required'))
          .max(
            displayNameMaxLength,
            t('bedTypeDisplayNameMaxLength', 'Display name must not exceed {{maxLength}} characters', {
              maxLength: displayNameMaxLength,
            }),
          ),
        description: z.string().max(255),
      }),
    [t],
  );

  const {
    handleSubmit,
    control,
    formState: { isDirty },
  } = useForm<BedTypeData>({
    mode: 'all',
    resolver: zodResolver(bedTypeSchema),
    defaultValues: {
      name: initialData.name || '',
      displayName: initialData.displayName || '',
      description: initialData.description || '',
    },
  });

  const onSubmit = (formData: BedTypeData) => {
    handleSubmission?.(formData);
  };

  return (
    <React.Fragment>
      <ModalHeader title={headerTitle} closeModal={closeModal} />
      <ModalBody hasScrollingContent>
        <Form>
          <Stack gap={3}>
            <FormGroup legendText={''}>
              <Controller
                name="name"
                control={control}
                render={({ field, fieldState }) => (
                  <>
                    <TextInput
                      id="bedName"
                      invalid={!!fieldState.error}
                      invalidText={fieldState.error?.message}
                      labelText={t('bedName', 'Bed name')}
                      placeholder={t('bedNamePlaceholder', 'Name of this bed')}
                      {...field}
                    />
                  </>
                )}
              />
            </FormGroup>
            <FormGroup legendText={''}>
              <Controller
                name="displayName"
                control={control}
                render={({ field, fieldState }) => (
                  <TextInput
                    id="displayName"
                    invalid={!!fieldState.error}
                    invalidText={fieldState.error?.message}
                    labelText={t('displayName', 'Display name')}
                    placeholder={t('displayNamePlaceholder', 'Display name for this bed')}
                    {...field}
                  />
                )}
              />
            </FormGroup>
            <FormGroup legendText="">
              <Controller
                name="description"
                control={control}
                render={({ field, fieldState }) => (
                  <TextArea
                    rows={2}
                    id="description"
                    invalid={!!fieldState.error}
                    invalidText={fieldState.error?.message}
                    labelText={t('description', 'Description')}
                    {...field}
                    placeholder={t('enterBedDescription', 'Enter the bed description')}
                  />
                )}
              />
            </FormGroup>
          </Stack>
        </Form>
      </ModalBody>
      <ModalFooter>
        <Button onClick={closeModal} kind="secondary">
          {getCoreTranslation('cancel', 'Cancel')}
        </Button>
        <Button disabled={!isDirty} onClick={handleSubmit(onSubmit)}>
          <span>{t('save', 'Save')}</span>
        </Button>
      </ModalFooter>
    </React.Fragment>
  );
};

export default BedTypeAdministrationForm;
