import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import WardHome from './ward-home/ward-home.component';

const Root: React.FC = () => {
  // t('wards', 'Wards')
  const wardViewBasename = window.getOpenmrsSpaBase() + 'home/ward';

  return (
    <main>
      <BrowserRouter basename={wardViewBasename}>
        <Routes>
          <Route path="/" element={<WardHome />} />
          <Route path="/:locationUuid" element={<WardHome />} />
        </Routes>
      </BrowserRouter>
    </main>
  );
};

export default Root;
