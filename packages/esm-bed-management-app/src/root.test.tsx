import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useLayoutType, useLeftNav } from '@openmrs/esm-framework';
import Root from './root.component';

vi.mock('./home.component', () => ({
  default: () => <div>Bed management home</div>,
}));

describe('Root', () => {
  it('leaves the left nav to the app shell on desktop', () => {
    // The framework mock returns 'desktop', which isDesktop rejects, so a desktop-only nav would never render here
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
    window.history.pushState({}, '', '/openmrs/spa/bed-management');

    render(<Root />);

    expect(screen.getByText('Bed management home')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(useLeftNav).toHaveBeenCalledWith({ name: 'bed-management-left-panel-slot', basePath: window.spaBase });
  });
});
