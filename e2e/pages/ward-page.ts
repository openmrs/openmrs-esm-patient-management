import { type Page } from '@playwright/test';

export class WardPage {
  constructor(readonly page: Page) {}

  readonly manageAdmissionRequestsButton = () => this.page.getByRole('button', { name: 'Manage' });
  readonly cancelButton = () => this.page.getByRole('button', { name: 'Cancel' });
  readonly saveButton = () => this.page.getByRole('button', { name: 'Save' });
  readonly clinicalNotesField = () => this.page.getByRole('textbox', { name: /clinical notes/i });
  readonly wardAdmissionNoteField = () => this.page.getByRole('textbox', { name: /write your notes/i });
  readonly cancelAdmissionRequestHeading = () => this.page.getByText('Cancel admission request');
  readonly transferButton = () => this.page.getByRole('button', { name: 'Transfers' });
  readonly swapButton = () => this.page.getByRole('tab', { name: 'Bed swap' });
  readonly searchLocationInput = () => this.page.getByRole('searchbox', { name: 'Search locations' });

  async clickPatientCard(patientName: string) {
    // Wait for patient to be loaded - use first() to avoid strict mode violation
    await this.page
      .locator(`[class*="wardPatientCard"]:has-text("${patientName}")`)
      .first()
      .waitFor({ state: 'visible' });

    // Click the patient card directly
    await this.page.locator(`[class*="wardPatientCard"]:has-text("${patientName}")`).first().click({ force: true });
  }

  async goTo() {
    await this.page.goto('home/ward');
  }

  async openBedsTab() {
    await this.page.getByRole('tab', { name: 'Beds' }).click();
  }

  async openWardViewTab() {
    await this.page.getByRole('tab', { name: 'Ward view' }).click();
  }

  async clickManageAdmissionRequests() {
    await this.manageAdmissionRequestsButton().click();
  }

  async waitForAdmissionRequest(patientName: string) {
    // Wait for the admission request to appear in the list
    // Note: API polling in test setup ensures data is available, so shorter timeout is sufficient
    await this.page
      .locator('[class*="admissionRequestCard"]')
      .filter({ hasText: patientName })
      .first()
      .waitFor({ state: 'visible', timeout: 5000 });
  }

  async clickPatientNotesButton() {
    await this.page.getByRole('button', { name: 'Patient Note' }).click();
  }

  async clickCancelAdmissionButton(patientName: string) {
    await this.page
      .locator(`[class*="admissionRequestCard"]:has-text("${patientName}") button`)
      .filter({ hasText: 'Cancel' })
      .first()
      .click();
  }

  async fillWardAdmissionNote(note: string) {
    await this.wardAdmissionNoteField().fill(note);
  }

  async clickSaveButton() {
    await this.saveButton().click();
  }

  async expectAdmissionRequestCancelled() {
    await this.page.getByText(/admission request cancelled/i).waitFor({ state: 'visible' });
  }

  async waitForPatientInWardView(patientName: string) {
    await this.page
      .locator(`[class*="wardPatientCard"]:has-text("${patientName}")`)
      .first()
      .waitFor({ state: 'visible' });
  }

  async clickAdmitPatientButton(patientName: string) {
    await this.page
      .locator(`[class*="admissionRequestCard"]:has-text("${patientName}") button`)
      .filter({ hasText: 'Admit patient' })
      .first()
      .click();
  }

  async clickTransferPatientButton(patientName: string) {
    await this.page
      .locator('[class*="admissionRequestCard"]')
      .filter({ hasText: patientName })
      .getByRole('button', { name: 'Transfer patient', exact: true })
      .click();
  }

  async selectBedForAdmission(bedNumber: string) {
    // if the ward contains many beds, the bed selection will be a dropdown instead of radio buttons. Handle both cases.
    const bedDropdown = this.page.getByRole('combobox', { name: 'Choose an option' });
    const isDropdownVisible = await bedDropdown
      .waitFor({ state: 'visible', timeout: 1000 })
      .then(() => true)
      .catch(() => false);
    if (isDropdownVisible) {
      await bedDropdown.click();
    }
    await this.page.getByText(new RegExp(`^${bedNumber} · `)).click();
  }

  async confirmAdmission() {
    await this.page.getByRole('button', { name: 'Admit', exact: true }).click();
  }

  ////////////////////////////////////////
  // Edit inpatients notes / View edit history

  async selectEditNoteOption() {
    await this.page.getByRole('button', { name: 'Options' }).click();
    await this.page.getByRole('menuitem', { name: /^edit$/i }).click();
  }

  async fillEditNote(note: string) {
    await this.page.getByRole('textbox', { name: /edit note/i }).fill(note);
  }

  async clickSaveEditButton() {
    await this.page.getByRole('button', { name: 'Save edit' }).click();
  }

  async selectViewEditHistoryOption() {
    await this.page.getByRole('button', { name: 'Options' }).click();
    await this.page.getByRole('menuitem', { name: /view edit history/i }).click();
  }

  ////////////////////////////////////////

  async expectAdmissionSuccessNotification(patientName: string, bedNumber: string) {
    await this.page
      .getByText(new RegExp(`${patientName}\\s+has been successfully admitted and assigned to bed ${bedNumber}`, 'i'))
      .waitFor({ state: 'visible' });
  }
}
