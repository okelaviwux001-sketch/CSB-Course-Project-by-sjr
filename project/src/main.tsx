import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const params = new URLSearchParams(location.search);
const Entry = params.get('chapter') === '8' ? React.lazy(() => import('./neural/ChapterEight'))
  : params.get('lab') === 'neuron' ? React.lazy(() => import('./neural/NeuronLab')) : App;

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><React.Suspense fallback={<p>正在载入工坊…</p>}><Entry /></React.Suspense></React.StrictMode>
);
