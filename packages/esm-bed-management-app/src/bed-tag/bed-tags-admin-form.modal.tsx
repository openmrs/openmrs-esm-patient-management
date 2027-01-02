import React, { useMemo } from 'react';
import { z } from 'zod';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Form, FormGroup, ModalBody, ModalFooter, ModalHeader, Stack, TextInput } from '@carbon/react';
import { useTranslation } from 'react-i18next';
import { getCoreTranslation, type Location } from '@openmrs/esm-framework';
import type { BedTagData } from '../types';

interface BedTagAdministrationFormProps {
  allLocations: Location[];
  availableBedTags: Array<BedTagData>;
  handleCreateBedTag?: (formData: BedTagData) => void;
  headerTitle: string;
  initialData: BedTagData;
  closeModal: () => void;
}

const BedTagsAdministrationForm: React.FC<BedTagAdministrationFormProps> = ({
  handleCreateBedTag,
  headerTitle,
  initialData,
  closeModal,
}) => {
  const { t } = useTranslation();

  const bedTagSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1, t('bedTagNameRequired', 'Name is required')).max(255),
      }),
    [t],
  );

  const {
    handleSubmit,
    control,
    formState: { isDirty },
  } = useForm<BedTagData>({
    mode: 'all',
    resolver: zodResolver(bedTagSchema),
    defaultValues: {
      name: initialData.name || '',
    },
  });

  const onSubmit = (formData: BedTagData) => {
    handleCreateBedTag(formData);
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
                      id="bedTag"
                      labelText={t('bedTagName', 'Name of the bed tag')}
                      placeholder={t('bedTagPlaceholder', '')}
                      invalid={!!fieldState.error}
                      invalidText={fieldState.error?.message}
                      {...field}
                    />
                  </>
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

export default BedTagsAdministrationForm;
