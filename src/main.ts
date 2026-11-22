import './style.css';
import { initBackendServices } from './services/bootstrap.ts';
import { RiggedApp } from './ui/app.ts';

initBackendServices();

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root #app element not found');
}

const app = new RiggedApp(root);

// Expose a clean debug handle for automated verification & future SDK hooks
(window as unknown as { __RIGGED_APP__?: RiggedApp }).__RIGGED_APP__ = app;
