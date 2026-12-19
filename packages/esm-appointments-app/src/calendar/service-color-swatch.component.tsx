import React from 'react';
import styles from './service-color-swatch.scss';

interface ServiceColorSwatchProps {
  color?: string;
  testId?: string;
}

const ServiceColorSwatch: React.FC<ServiceColorSwatchProps> = ({ color, testId }) => (
  <span className={styles.swatch} style={{ backgroundColor: color }} data-testid={testId} aria-hidden="true" />
);

export default ServiceColorSwatch;
