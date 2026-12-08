import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsApp } from './App.tsx';
import '../../web/src/styles.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <OpsApp />
  </React.StrictMode>
);
