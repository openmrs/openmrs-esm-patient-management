import { defineConfigSchema, getAsyncLifecycle, getSyncLifecycle } from '@openmrs/esm-framework';
import { configSchema } from './config-schema';
import { createLeftPanelLink } from './left-panel-link.component';

const moduleName = '@openmrs/esm-bed-management-app';

const options = {
  featureName: 'bed-management',
  moduleName,
};

export const importTranslation = require.context('../translations', false, /.json$/, 'lazy');

export function startupApp() {
  defineConfigSchema(moduleName, configSchema);
}

export const root = getAsyncLifecycle(() => import('./root.component'), options);

export const adminCardLink = getAsyncLifecycle(() => import('./admin-card-link.component'), options);

export const wardBedsAdministration = getAsyncLifecycle(
  () => import('./bed-administration/bed-administration-table.component'),
  options,
);

export const summaryLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-management',
    // t('summary', 'Summary')
    title: 'Summary',
  }),
  options,
);

export const adminLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-administration',
    // t('bedAllocation', 'Bed allocation')
    title: 'Bed allocation',
  }),
  options,
);

export const bedTypeLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-types',
    // t('bedTypes', 'Bed types')
    title: 'Bed types',
  }),
  options,
);

export const bedTagLeftPanelLink = getSyncLifecycle(
  createLeftPanelLink({
    name: 'bed-tags',
    // t('bedTags', 'Bed tags')
    title: 'Bed tags',
  }),
  options,
);

export const bedFormWorkspace = getAsyncLifecycle(
  () => import('./bed-administration/form/bed-form.workspace'),
  options,
);

export const deleteBedTagModal = getAsyncLifecycle(() => import('./bed-tag/delete-bed-tag-form.modal'), options);

export const deleteBedTypeModal = getAsyncLifecycle(() => import('./bed-type/delete-bed-type-form.modal'), options);

export const deleteBedModal = getAsyncLifecycle(() => import('./bed-administration/delete-bed.modal'), options);

export const editBedTagModal = getAsyncLifecycle(() => import('./bed-tag/edit-tag-form.component'), options);

export const editBedTypeModal = getAsyncLifecycle(() => import('./bed-type/edit-bed-type.component'), options);

export const newBedTagModal = getAsyncLifecycle(() => import('./bed-tag/new-tag-form.component'), options);

export const newBedTypeModal = getAsyncLifecycle(() => import('./bed-type/new-bed-type-form.component'), options);
