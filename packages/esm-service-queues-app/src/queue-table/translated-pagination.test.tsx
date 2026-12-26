import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import i18next, { type TFunction } from 'i18next';
import { render, screen } from '@testing-library/react';
import TranslatedPagination from './translated-pagination.component';

// The shared react-i18next mock always returns the English default. These tests need real
// translations, so useTranslation is backed by an i18next instance in the language under test.
const translation = vi.hoisted(() => ({ t: null as TFunction }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translation.t }) }));

const frenchTranslations = {
  itemsPerPage: 'Éléments par page :',
  nextPage: 'Page suivante',
  previousPage: 'Page précédente',
  paginationItemRangeText_one: '{{min}}–{{max}} sur {{count}} élément',
  paginationItemRangeText_other: '{{min}}–{{max}} sur {{count}} éléments',
  paginationPageRangeText_one: 'sur {{count}} page',
  paginationPageRangeText_other: 'sur {{count}} pages',
};

async function useLanguage(lng: 'en' | 'fr') {
  const i18n = i18next.createInstance();
  await i18n.init({ lng, resources: lng === 'fr' ? { fr: { translation: frenchTranslations } } : {} });
  translation.t = i18n.t.bind(i18n);
}

describe('TranslatedPagination', () => {
  beforeAll(async () => {
    await useLanguage('en');
  });

  it('renders the English texts by default', () => {
    render(<TranslatedPagination page={1} pageSize={10} pageSizes={[10, 20]} totalItems={25} />);

    expect(screen.getByText('Items per page:')).toBeInTheDocument();
    expect(screen.getByText('1–10 of 25 items')).toBeInTheDocument();
    expect(screen.getByText('of 3 pages')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeInTheDocument();
  });

  it('uses the singular for one item and one page', () => {
    render(<TranslatedPagination page={1} pageSize={10} pageSizes={[10, 20]} totalItems={1} />);

    expect(screen.getByText('1–1 of 1 item')).toBeInTheDocument();
    expect(screen.getByText('of 1 page')).toBeInTheDocument();
  });
});

describe('TranslatedPagination in French', () => {
  beforeAll(async () => {
    await useLanguage('fr');
  });

  it('renders the translated texts instead of the Carbon defaults', () => {
    render(<TranslatedPagination page={1} pageSize={10} pageSizes={[10, 20]} totalItems={25} />);

    expect(screen.getByText('Éléments par page :')).toBeInTheDocument();
    expect(screen.getByText('1–10 sur 25 éléments')).toBeInTheDocument();
    expect(screen.getByText('sur 3 pages')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page suivante' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page précédente' })).toBeInTheDocument();
    expect(screen.queryByText('Items per page:')).not.toBeInTheDocument();
    expect(screen.queryByText('of 3 pages')).not.toBeInTheDocument();
  });

  it('uses the singular for one item and one page', () => {
    render(<TranslatedPagination page={1} pageSize={10} pageSizes={[10, 20]} totalItems={1} />);

    expect(screen.getByText('1–1 sur 1 élément')).toBeInTheDocument();
    expect(screen.getByText('sur 1 page')).toBeInTheDocument();
  });
});
