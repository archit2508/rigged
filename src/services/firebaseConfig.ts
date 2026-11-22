export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  useEmulator: boolean;
}

export function parseFirebaseEnvConfig(
  env: Record<string, string | boolean | undefined>,
): FirebaseEnvConfig | null {
  const get = (key: string): string => {
    const v = env[key];
    return typeof v === 'string' ? v.trim() : '';
  };

  const apiKey = get('VITE_FIREBASE_API_KEY');
  const authDomain = get('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = get('VITE_FIREBASE_PROJECT_ID');
  const storageBucket = get('VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = get('VITE_FIREBASE_MESSAGING_SENDER_ID');
  const appId = get('VITE_FIREBASE_APP_ID');
  const useEmulator = get('VITE_FIREBASE_USE_EMULATOR') === '1';

  if (!apiKey || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
    messagingSenderId,
    appId,
    useEmulator,
  };
}

export function readFirebaseEnvConfig(): FirebaseEnvConfig | null {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> })
    .env;
  if (!metaEnv) return null;
  return parseFirebaseEnvConfig(metaEnv);
}
