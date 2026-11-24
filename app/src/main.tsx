import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { store } from './state/store.ts';
import { preloadSkin } from './skin.ts';
import './styles/ui24.css';

const sim = new URLSearchParams(location.search).has('sim');
store.connect(sim ? 'sim' : 'ws');
preloadSkin();
store.select(1); // como na UI24, sempre há um canal selecionado

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
