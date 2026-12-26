import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'sl';

// Trajni predpomnilnik (IndexedDB) vključi vrsto zapisov (outbox): pisanja med
// izpadom povezave se shranijo lokalno in se samodejno pošljejo, ko povezava
// ponovno zaživi. Brez IndexedDB (testno okolje) uporabimo privzeti pomnilniški
// predpomnilnik, da init ne odpove.
export const db =
  typeof indexedDB !== 'undefined'
    ? initializeFirestore(
        app,
        { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
        firebaseConfig.firestoreDatabaseId
      )
    : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

let redirectCheckPromise: Promise<User | null> | null = null;
let inFlightSignIn: Promise<{ status: 'signed_in'; user: User } | { status: 'redirecting' }> | null =
  null;

export function consumeRedirectSignIn(): Promise<User | null> {
  if (!redirectCheckPromise) {
    redirectCheckPromise = getRedirectResult(auth)
      .then((res) => res?.user ?? null)
      .catch((err) => {
        console.warn('Google redirect sign-in check:', err);
        return null;
      });
  }
  return redirectCheckPromise;
}

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

export function isPopupCancelledError(err: unknown): boolean {
  const code = getFirebaseErrorCode(err);
  return code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
}

export function formatGoogleAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const isIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domena (${host || 'neznana'}) ni odobrena za Google prijavo v Firebase Console (Authentication → Settings → Authorized domains).`;
    case 'auth/popup-blocked':
      return isIframe
        ? 'Brskalnik je blokiral pojavno okno za Google prijavo. Dovolite pojavna okna za to stran ali odprite aplikacijo v novem zavihku.'
        : 'Brskalnik je blokiral pojavno okno za Google prijavo. Dovolite pojavna okna in poskusite znova.';
    case 'auth/popup-closed-by-user':
      return 'Prijavno okno je bilo zaprto pred zaključkom prijave.';
    case 'auth/cancelled-popup-request':
      return 'Prijava je bila prekinjena zaradi druge zahteve. Poskusite znova.';
    case 'auth/web-storage-unsupported':
      return 'Brskalnik blokira piškotke ali shrambo tretjih oseb za prijavo. Omogočite piškotke ali odprite aplikacijo v novem zavihku.';
    case 'auth/network-request-failed':
      return 'Omrežna napaka pri povezavi z Google prijavo. Preverite povezavo ali blokator oglasov.';
    case 'auth/operation-not-allowed':
      return 'Prijava z Google računom ni omogočena v nastavitvah Firebase projekta.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Prijava v tem vdelanem oknu ni podprta. Odprite aplikacijo v samostojnem zavihku brskalnika.';
    case 'auth/user-disabled':
      return 'Ta Google uporabniški račun je onemogočen.';
    case 'auth/unverified-email':
      return 'Google račun nima potrjenega e-poštnega naslova.';
    default:
      if (err instanceof Error && err.message && !code) {
        return err.message;
      }
      return code
        ? `Prijava z Google računom ni uspela (${code}).`
        : 'Prijava z Google računom je bila preklicana ali ni uspela.';
  }
}

export async function signInWithGooglePopup(): Promise<
  { status: 'signed_in'; user: User } | { status: 'redirecting' }
> {
  if (inFlightSignIn) {
    return inFlightSignIn;
  }

  inFlightSignIn = (async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        const err = new Error('Google račun nima potrjenega e-poštnega naslova.') as Error & {
          code?: string;
        };
        err.code = 'auth/unverified-email';
        throw err;
      }
      return { status: 'signed_in', user: result.user } as const;
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      const isTopLevel = (() => {
        try {
          return typeof window !== 'undefined' && window.self === window.top;
        } catch {
          return false;
        }
      })();

      if (
        isTopLevel &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return { status: 'redirecting' } as const;
      }

      console.error('Google sign-in error:', code || 'unknown', err);
      throw err;
    } finally {
      inFlightSignIn = null;
    }
  })();

  return inFlightSignIn;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };
