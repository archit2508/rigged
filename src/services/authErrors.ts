/**
 * Translates Firebase Auth error codes into concise, player-friendly messages.
 */
export function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
    case 'auth/credential-already-in-use':
      return 'That email is already registered—try Sign In or Google.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Console yet.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Auth settings.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in cancelled.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser.';
    case 'auth/network-request-failed':
      return 'Network error—check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts—please wait a moment and retry.';
    case 'auth/timeout':
      return 'Request timed out—please check your internet connection and retry.';
    default:
      if (code) {
        return `Sign-in failed (${code}).`;
      }
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Sign-in failed. Please try again.';
  }
}
