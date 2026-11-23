import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { store } from './state/store.ts';
import './styles/tokens.css';
import './styles/app.css';
import './styles/channel.css';

const sim = new URLSearchParams(location.search).has('sim');
store.connect(sim ? 'sim' : 'ws');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
