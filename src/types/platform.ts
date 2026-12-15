export type AvatarId =
  | 'cyber-cat'
  | 'fire-kitsune'
  | 'astro-shiba'
  | 'neon-panda'
  | 'glitch-bunny'
  | 'jade-dragon'
  | 'arcane-owl'
  | 'cyber-raccoon'
  | 'crystal-axolotl'
  | 'arctic-wolf'
  | 'arcade-frog'
  | 'neon-phantom';

export interface PlayerProfile {
  name: string;
  avatar: AvatarId;
}

export interface RoomPlayer {
  uid: string;
  name: string;
  avatar: AvatarId;
  isReady: boolean;
  joinedAt: number;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface RoomData {
  code: string;
  name: string;
  gameId: string;
  gameMode?: string;
  hostUid: string;
  hostName: string;
  hostAvatar: AvatarId;
  status: RoomStatus;
  isPublic: boolean;
  maxPlayers: number;
  minPlayers: number;
  createdAt: number;
  emptySince?: number | null;
  players?: Record<string, RoomPlayer>;
  gameState?: Record<string, unknown> | null;
}

export interface CreateRoomInput {
  name: string;
  gameId: string;
  gameMode?: string;
  isPublic: boolean;
  maxPlayers: number;
  minPlayers: number;
  hostUid: string;
  profile: PlayerProfile;
}

export type JoinRoomErrorCode =
  | 'NOT_FOUND'
  | 'ROOM_FULL'
  | 'GAME_IN_PROGRESS'
  | 'UNKNOWN';

export interface JoinRoomResult {
  ok: boolean;
  roomCode?: string;
  errorCode?: JoinRoomErrorCode;
  errorMessage?: string;
}

export interface GameComponentProps {
  room: RoomData;
  currentUid: string;
  profile: PlayerProfile;
  isHost: boolean;
  onReturnToLobby: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}