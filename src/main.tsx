import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/mukta/latin-400.css';
import '@fontsource/mukta/latin-600.css';
import './ui/styles.css';
import { App } from './ui/App';
import { StoreProvider } from './data/store';
createRoot(document.getElementById('root')!).render(<StoreProvider><App /></StoreProvider>);
