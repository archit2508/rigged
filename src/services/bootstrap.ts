import { readFirebaseEnvConfig } from './firebaseConfig.ts';
import { createFirebaseBackendServices } from './firebaseAdapter.ts';
import {
  createLocalBackendServices,
  getBackendServices,
  setBackendServices,
} from './localAdapter.ts';
import type { BackendServices } from './types.ts';

/**
 * Activates Firebase cloud services when VITE_FIREBASE_* env vars are present;
 * otherwise keeps the zero-network LocalAdapter active seamlessly.
 */
export function initBackendServices(): BackendServices {
  const config = readFirebaseEnvConfig();
  if (config) {
    const firebaseServices = createFirebaseBackendServices(config);
    setBackendServices(firebaseServices);
    return firebaseServices;
  }
  const local = createLocalBackendServices();
  setBackendServices(local);
  return getBackendServices();
}
