import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { getDatabase, onValue, ref } from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.databaseURL) {
  console.error(
    '[NEKOplaying] Не найдены переменные окружения Firebase. Проверь файл .env.local и настройки Vercel.'
  );
}

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

let authInitPromise: Promise<string> | null = null;

/**
 * Тихий анонимный вход с сохранением существующей сессии при F5.
 */
export function ensureAnonymousAuth(): Promise<string> {
  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser.uid);
  }

  if (authInitPromise) {
    return authInitPromise;
  }

  authInitPromise = new Promise<string>((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        unsubscribe();
        if (user) {
          resolve(user.uid);
          return;
        }
        try {
          const credential = await signInAnonymously(auth);
          resolve(credential.user.uid);
        } catch (error) {
          authInitPromise = null;
          reject(error);
        }
      },
      (error) => {
        unsubscribe();
        authInitPromise = null;
        reject(error);
      }
    );
  });

  return authInitPromise;
}

/**
 * Синхронизация разницы времени между клиентом и сервером Firebase.
 */
let serverTimeOffset = 0;

const offsetRef = ref(db, '.info/serverTimeOffset');
onValue(offsetRef, (snapshot) => {
  const value = snapshot.val();
  if (typeof value === 'number') {
    serverTimeOffset = value;
  }
});

export function getServerNow(): number {
  return Date.now() + serverTimeOffset;
}