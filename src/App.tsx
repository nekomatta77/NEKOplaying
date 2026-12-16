import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Gamepad2, Loader2, RefreshCw } from 'lucide-react';
import type { PlayerProfile, RoomData } from './types/platform';
import { DEFAULT_AVATAR_ID, isAvatarId } from './components/Avatars';
import { ArcadeButton } from './components/ui/ArcadeButton';
import { ToastProvider, useToast } from './components/ui/ToastProvider';
import { AuthScreen } from './screens/AuthScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { RoomLobbyScreen } from './screens/RoomLobbyScreen';
import { getGameById } from './games/registry';
import { ensureAnonymousAuth } from './lib/firebase';
import { subscribeOnlineCount, trackPresence } from './services/presenceService';
import {
  bindRoomPresence,
  clearActiveRoomCode,
  createRoom,
  getSortedPlayers,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
  rejoinSavedRoom,
  returnRoomToLobby,
  startGame,
  subscribePublicRooms,
  subscribeRoom,
  togglePlayerReady,
  toggleRoomPrivacy,
  updatePlayerProfileInRoom,
  updateRoomGameMode,
} from './services/roomService';

const PROFILE_STORAGE_KEY = 'nekoverse_profile';
const LEGACY_PROFILE_STORAGE_KEY = 'nekoplaying_profile';

function loadSavedProfile(): PlayerProfile | null {
  try {
    const raw =
      localStorage.getItem(PROFILE_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (typeof parsed.name !== 'string' || parsed.name.trim().length < 2) {
      return null;
    }
    return {
      name: parsed.name.trim().slice(0, 16),
      avatar: isAvatarId(parsed.avatar) ? parsed.avatar : DEFAULT_AVATAR_ID,
    };
  } catch {
    return null;
  }
}

function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Игнорируем ограничения storage
  }
}

function readInviteCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (!code) return null;
    const normalized = normalizeRoomCode(code);
    return normalized.length === 4 ? normalized : null;
  } catch {
    return null;
  }
}

function clearInviteCodeFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Игнорируем
  }
}

function PlatformApp() {
  const { showToast } = useToast();

  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const [profile, setProfile] = useState<PlayerProfile | null>(() => loadSavedProfile());
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(() =>
    readInviteCodeFromUrl()
  );

  const [onlineCount, setOnlineCount] = useState(0);
  const [publicRooms, setPublicRooms] = useState<RoomData[]>([]);

  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomData | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const sessionRestoredRef = useRef(false);
  const prevHostUidRef = useRef<string | null>(null);

  const initAuth = useCallback(async () => {
    setIsInitializing(true);
    setAuthError(null);
    try {
      const userId = await ensureAnonymousAuth();
      setUid(userId);
    } catch (error) {
      console.error('[App] Firebase auth error:', error);
      setAuthError(
        'Не удалось подключиться к Firebase. Проверь ключи в .env.local и убедись, что включён Anonymous Auth.'
      );
    } finally {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  // Глобальный онлайн активен всегда (лёгкий узел /presence)
  useEffect(() => {
    if (!uid) return;
    const stopPresence = trackPresence(uid);
    const stopOnlineCount = subscribeOnlineCount(setOnlineCount);

    return () => {
      stopPresence();
      stopOnlineCount();
    };
  }, [uid]);

  // Подписка на общий список /rooms работает ТОЛЬКО в лобби — не грузит трафик во время матча
  useEffect(() => {
    if (!uid || activeRoomCode) return;
    return subscribePublicRooms(setPublicRooms);
  }, [uid, activeRoomCode]);

  useEffect(() => {
    if (!uid || !profile || sessionRestoredRef.current) return;
    sessionRestoredRef.current = true;

    const restore = async () => {
      if (inviteRoomCode) {
        const res = await joinRoom(inviteRoomCode, uid, profile);
        clearInviteCodeFromUrl();
        setInviteRoomCode(null);
        if (res.ok && res.roomCode) {
          setActiveRoomCode(res.roomCode);
          showToast(`Вы вошли в комнату ${res.roomCode}`, 'success');
          return;
        }
        if (res.errorMessage) {
          showToast(res.errorMessage, 'error');
        }
      }

      const rejoinedCode = await rejoinSavedRoom(uid, profile);
      if (rejoinedCode) {
        setActiveRoomCode(rejoinedCode);
        showToast(`Соединение с комнатой ${rejoinedCode} восстановлено`, 'info');
      }
    };

    void restore();
  }, [uid, profile, inviteRoomCode, showToast]);

  useEffect(() => {
    if (!uid || !activeRoomCode) {
      setActiveRoom(null);
      prevHostUidRef.current = null;
      return;
    }

    const unsubscribe = subscribeRoom(activeRoomCode, uid, (roomData) => {
      if (!roomData) {
        clearActiveRoomCode();
        setActiveRoomCode(null);
        setActiveRoom(null);
        showToast('Комната была закрыта.', 'info');
        return;
      }

      if (
        prevHostUidRef.current &&
        prevHostUidRef.current !== roomData.hostUid &&
        roomData.hostUid === uid
      ) {
        showToast('Предыдущий хост вышел — теперь вы хост комнаты!', 'info');
      }
      prevHostUidRef.current = roomData.hostUid;
      setActiveRoom(roomData);
    });

    return () => {
      unsubscribe();
    };
  }, [uid, activeRoomCode, showToast]);

  // Регистрируем onDisconnect() ровно 1 раз при входе в комнату (зависимость от булева флага, не от объекта)
  const isPlayerInRoom = Boolean(uid && activeRoom?.players?.[uid]);

  useEffect(() => {
    if (!activeRoomCode || !uid || !isPlayerInRoom) return;
    return bindRoomPresence(activeRoomCode, uid);
  }, [activeRoomCode, uid, isPlayerInRoom]);

  const handleAuthComplete = async (nextProfile: PlayerProfile) => {
    saveProfile(nextProfile);
    setProfile(nextProfile);

    if (uid && inviteRoomCode) {
      sessionRestoredRef.current = true;
      setIsBusy(true);
      try {
        const res = await joinRoom(inviteRoomCode, uid, nextProfile);
        clearInviteCodeFromUrl();
        setInviteRoomCode(null);
        if (res.ok && res.roomCode) {
          setActiveRoomCode(res.roomCode);
          showToast(`Вы вошли в комнату ${res.roomCode}`, 'success');
        } else if (res.errorMessage) {
          showToast(res.errorMessage, 'error');
        }
      } finally {
        setIsBusy(false);
      }
    }
  };

  const handleUpdateProfile = async (nextProfile: PlayerProfile) => {
    saveProfile(nextProfile);
    setProfile(nextProfile);
    if (uid && activeRoom) {
      await updatePlayerProfileInRoom(
        activeRoom.code,
        uid,
        nextProfile,
        activeRoom.hostUid === uid
      );
    }
    showToast('Профиль обновлён', 'success');
  };

  const handleCreateRoom = async (payload: {
    gameId: string;
    gameMode?: string;
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    minPlayers: number;
  }) => {
    if (!uid || !profile) return;
    setIsBusy(true);
    try {
      const code = await createRoom({
        ...payload,
        hostUid: uid,
        profile,
      });
      setActiveRoomCode(code);
      showToast(`Комната ${code} создана!`, 'success');
    } catch (error) {
      console.error('[App] createRoom error:', error);
      showToast('Не удалось создать комнату. Проверь правила Firebase.', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoom = async (roomCode: string) => {
    if (!uid || !profile) return;
    setIsBusy(true);
    try {
      const result = await joinRoom(roomCode, uid, profile);
      if (result.ok && result.roomCode) {
        setActiveRoomCode(result.roomCode);
        showToast(`Вы вошли в комнату ${result.roomCode}`, 'success');
      } else {
        showToast(result.errorMessage ?? 'Не удалось войти в комнату.', 'error');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!uid || !activeRoomCode) return;
    const code = activeRoomCode;
    setActiveRoomCode(null);
    setActiveRoom(null);
    await leaveRoom(code, uid);
  };

  const handleToggleReady = async () => {
    if (!uid || !activeRoom) return;
    const current = activeRoom.players?.[uid]?.isReady ?? false;
    await togglePlayerReady(activeRoom.code, uid, !current);
  };

  const handleTogglePrivacy = async () => {
    if (!activeRoom) return;
    const nextPublic = !activeRoom.isPublic;
    await toggleRoomPrivacy(activeRoom.code, nextPublic);
    showToast(
      nextPublic
        ? 'Комната теперь видна в общем списке'
        : 'Комната скрыта — вход только по коду',
      'info'
    );
  };

  const handleChangeGameMode = async (mode: string) => {
    if (!activeRoom) return;
    await updateRoomGameMode(activeRoom.code, mode);
  };

  const handleStartGame = async () => {
    if (!activeRoom) return;
    const game = getGameById(activeRoom.gameId);
    if (!game || !game.createInitialState) {
      showToast('Эта игра ещё находится в разработке.', 'error');
      return;
    }
    const players = getSortedPlayers(activeRoom);
    const initialState = game.createInitialState(
      players,
      activeRoom.gameMode ?? game.defaultMode
    );
    await startGame(activeRoom.code, initialState);
  };

  const handleReturnToLobby = async () => {
    if (!activeRoom) return;
    await returnRoomToLobby(activeRoom.code);
  };

  if (isInitializing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-arcade-glow px-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-to-br from-violet-600 to-cyan-500 shadow-lg shadow-violet-600/30">
          <Gamepad2 className="h-8 w-8 text-white" />
        </div>
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          <span>Подключаемся к серверам NEKOverse...</span>
        </div>
      </div>
    );
  }

  if (authError || !uid) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-arcade-glow px-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-500/30 bg-[#131824] p-6 text-center shadow-2xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold text-white">Ошибка подключения</h1>
          <p className="mt-2 mb-5 text-sm text-slate-400">
            {authError ?? 'Не удалось инициализировать сессию.'}
          </p>
          <ArcadeButton
            variant="violet"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void initAuth()}
          >
            Повторить
          </ArcadeButton>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <AuthScreen
        inviteRoomCode={inviteRoomCode}
        onComplete={(p) => void handleAuthComplete(p)}
      />
    );
  }

  if (activeRoom && activeRoom.status === 'playing') {
    const gameMeta = getGameById(activeRoom.gameId);
    const GameComponent = gameMeta?.component;
    if (GameComponent) {
      return (
        <GameComponent
          room={activeRoom}
          currentUid={uid}
          profile={profile}
          isHost={activeRoom.hostUid === uid}
          onReturnToLobby={handleReturnToLobby}
          onLeaveRoom={handleLeaveRoom}
        />
      );
    }
  }

  if (activeRoom) {
    return (
      <RoomLobbyScreen
        room={activeRoom}
        currentUid={uid}
        isHost={activeRoom.hostUid === uid}
        onToggleReady={handleToggleReady}
        onTogglePrivacy={handleTogglePrivacy}
        onChangeGameMode={handleChangeGameMode}
        onStartGame={handleStartGame}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return (
    <LobbyScreen
      profile={profile}
      onlineCount={onlineCount}
      publicRooms={publicRooms}
      isBusy={isBusy}
      onCreateRoom={handleCreateRoom}
      onJoinRoom={handleJoinRoom}
      onUpdateProfile={handleUpdateProfile}
    />
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PlatformApp />
    </ToastProvider>
  );
}