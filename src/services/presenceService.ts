import { onDisconnect, onValue, ref, remove, serverTimestamp, set } from 'firebase/database';
import { db } from '../lib/firebase';

/**
 * Регистрирует текущего игрока в узле /presence/{uid} с автоудалением при закрытии вкладки.
 */
export function trackPresence(uid: string): () => void {
  const connectedRef = ref(db, '.info/connected');
  const userPresenceRef = ref(db, `presence/${uid}`);

  const unsubscribe = onValue(connectedRef, (snapshot) => {
    if (snapshot.val() !== true) {
      return;
    }

    void onDisconnect(userPresenceRef)
      .remove()
      .then(() =>
        set(userPresenceRef, {
          online: true,
          connectedAt: serverTimestamp(),
        })
      );
  });

  return () => {
    unsubscribe();
    void remove(userPresenceRef);
  };
}

/**
 * Подписка на живой счётчик игроков онлайн.
 */
export function subscribeOnlineCount(onCountChange: (count: number) => void): () => void {
  const presenceRef = ref(db, 'presence');

  return onValue(
    presenceRef,
    (snapshot) => {
      onCountChange(snapshot.exists() ? snapshot.size : 0);
    },
    () => {
      onCountChange(0);
    }
  );
}