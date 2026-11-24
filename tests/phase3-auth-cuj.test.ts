import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatAuthError } from '../src/services/authErrors.ts';
import { createLocalBackendServices } from '../src/services/localAdapter.ts';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';

const root = process.cwd();
const appTs = readFileSync(resolve(root, 'src/ui/app.ts'), 'utf8');
const firebaseAdapterTs = readFileSync(resolve(root, 'src/services/firebaseAdapter.ts'), 'utf8');

function createMemoryBridge(): PlatformBridge {
  const store = new Map<string, string>();
  return {
    name: 'test-memory',
    getStorage: (k) => store.get(k) ?? null,
    setStorage: (k, v) => void store.set(k, v),
    removeStorage: (k) => void store.delete(k),
    copyToClipboard: async () => true,
    share: async () => true,
    shareImage: async () => true,
    haptic: () => undefined,
    triggerRewardedHint: async () => true,
  };
}

describe('Phase 3 — Auth Error Formatting CUJ', () => {
  it('maps Firebase auth error codes into clear, player-friendly messages', () => {
    assert.equal(formatAuthError({ code: 'auth/invalid-email' }), 'Please enter a valid email address.');
    assert.equal(formatAuthError({ code: 'auth/invalid-credential' }), 'Invalid email or password.');
    assert.equal(formatAuthError({ code: 'auth/weak-password' }), 'Password must be at least 6 characters.');
    assert.equal(
      formatAuthError({ code: 'auth/email-already-in-use' }),
      'That email is already registered—try Sign In or Google.',
    );
    assert.equal(formatAuthError({ code: 'auth/popup-closed-by-user' }), 'Sign-in cancelled.');
    assert.equal(
      formatAuthError({ code: 'auth/operation-not-allowed' }),
      'This sign-in method is not enabled in Firebase Console yet.',
    );
    assert.equal(formatAuthError({ code: 'auth/timeout' }), 'Request timed out—please check your internet connection and retry.');
    assert.equal(formatAuthError({ code: 'auth/unknown-xyz' }), 'Sign-in failed (auth/unknown-xyz).');
    assert.equal(formatAuthError(new Error('Custom failure')), 'Custom failure');
  });
});

describe('Phase 3 — Guest-First Session & Sign-Out Recovery CUJ', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('starts anonymously, persists guest identity, and issues a clean guest session after signOut', async () => {
    const services = createLocalBackendServices();
    const g1 = await services.auth.ensureSignedIn();
    assert.equal(g1.isAnonymous, true);

    const observed: Array<string | null> = [];
    const unsub = services.auth.onAuthStateChanged((u) => observed.push(u?.uid ?? null));
    assert.equal(observed[0], g1.uid);

    await services.auth.signOut();
    assert.equal(services.auth.getCurrentUser(), null);
    assert.equal(observed[observed.length - 1], null);

    const g2 = await services.auth.ensureSignedIn();
    assert.equal(g2.isAnonymous, true);
    assert.notEqual(g2.uid, g1.uid);
    unsub();
  });
});

describe('Phase 3 — Settings, Milestone Save Prompt & Bidirectional Sync Contract Guards', () => {
  it('replaces top-left sound/account/progress clutter with top-right Settings ⚙️ & Milestone Save Progress popup', () => {
    assert.ok(!appTs.includes('id="btn-splash-sound"'), 'Top-left standalone volume button must be removed');
    assert.ok(!appTs.includes('id="btn-splash-account"'), 'Top-left guest/account pill must be removed');
    assert.ok(!appTs.includes('id="splash-progress-pill"'), 'Home 0/6 bootcamp progress pill must be removed');
    assert.ok(appTs.includes('id="btn-splash-settings"'), 'Home top-right must show Settings ⚙️ button');
    assert.ok(appTs.includes('id="settings-modal"'), 'Settings modal must exist');
    assert.ok(appTs.includes('id="btn-settings-sound"'), 'Settings modal must include Sound toggle');
    assert.ok(appTs.includes('id="btn-settings-signout"'), 'Settings modal must include Sign Out (for signed-in users)');
    assert.ok(appTs.includes('id="btn-settings-signin"'), 'Settings modal must allow guests to sign in');
    assert.ok(appTs.includes('SAVE_PROGRESS_MILESTONE = 4'), 'Guest save-progress prompt must trigger after at least 4 cleared levels');
    assert.ok(appTs.includes('clearClearedBootcampIds()'), 'Signing out to Guest must clear local progress so Guest starts fresh at 0 levels');
    assert.ok(appTs.includes("this.openAccountModal('milestone')"), 'Clearing milestone levels must open Save Progress popup');
    assert.ok(appTs.includes('id="btn-account-later"'), 'Milestone popup must include a Maybe Later dismissal');
    assert.ok(appTs.includes('id="btn-auth-google"'), 'Account modal must offer Google Sign-In');
    assert.ok(appTs.includes('id="account-email-form"'), 'Account modal must offer Email/Password');
    assert.ok(appTs.includes('id="btn-auth-toggle-password"'), 'Sign-in modal must include Show/Hide Password toggle');
    assert.ok(
      appTs.includes('id="btn-auth-forgot"') && firebaseAdapterTs.includes('sendPasswordResetEmail('),
      'Sign-in modal must wire Forgot Password via Firebase sendPasswordResetEmail',
    );
    assert.ok(!appTs.includes('sendSignInLinkToEmail'), 'Email Magic Link must not be enabled');
  });

  it('pauses background attract animations when Settings or Account Modal is open and supports bidirectional progress sync', () => {
    assert.ok(
      appTs.includes('this.settingsOpen ||') && appTs.includes('this.accountOpen ||'),
      'Settings and Account modals must pause background attract/simulation',
    );
    assert.ok(
      firebaseAdapterTs.includes('sendEmailVerification(user)'),
      'Email signup should trigger verification email',
    );
    assert.ok(
      firebaseAdapterTs.includes('if (!cloudIds.has(localId))'),
      'Progress syncAll must push locally cleared rooms to cloud (bidirectional merge)',
    );
    assert.ok(
      firebaseAdapterTs.includes('email: profile.email ?? null'),
      'Firestore user profile doc must persist email on account upgrade',
    );
    assert.ok(
      appTs.includes('btn-spinner') && appTs.includes('withAuthTimeout'),
      'Auth actions must display loading spinner and guard against hung network requests',
    );
    assert.ok(
      appTs.includes('this.setAuthFormMode(this.authFormMode, false)'),
      'syncAccountUI must not clear visible auth error messages',
    );
  });
});
