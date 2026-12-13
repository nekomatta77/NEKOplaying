# Project Rules: NEKOplay (Web Party Game Platform)

## Tech Stack
- React + TypeScript + Vite (strict TS, no `any`).
- Tailwind CSS v4 (`@tailwindcss/vite`, configured via `@import "tailwindcss";` in `src/index.css`, do NOT create `tailwind.config.js`).
- Framer Motion for UI animations, Lucide React for icons.
- Firebase v10+ modular SDK: **Anonymous Auth** + **Realtime Database (RTDB)** ONLY. No VPS, no Firestore.

## Design System (Dark Neo-Arcade / Bento)
- Interface language: **Russian**.
- Theme: deep dark background (`#0B0E14`), elevated Bento cards (`#131824` with `border-white/10`), subtle radial glow accents (violet/indigo/cyan/emerald).
- Tactile gaming buttons: 3D bottom border (`border-b-4 active:border-b-0 active:translate-y-1`) with crisp feedback.
- Responsive: desktop-first Bento layout that cleanly adapts to mobile phones.

## Architecture & Multiplayer Sync
- All games live inside `src/games/<GameId>/` and are registered in `src/games/registry.ts`.
- Auth: silent Firebase `signInAnonymously()`. User chooses only a nickname + avatar (stored in `localStorage` + synced to RTDB).
- RTDB structure:
  - `/rooms/{roomCode}`: `{ id, gameId, hostUid, hostName, status: 'waiting' | 'playing' | 'finished', isPublic, maxPlayers, createdAt, players: { [uid]: { uid, name, avatar, isReady, joinedAt } }, gameState: {} }`
- Presence & Cleanup: ALWAYS attach `onDisconnect()` for the player node when joining a room. If the host leaves or the room becomes empty, transfer host or remove the room cleanly.

## Assets & Code Hygiene
- Keep repository lightweight: avatars in WebP (max 256x256) or crisp SVG/DiceBear presets — never commit multi-megabyte PNGs.
- NEVER edit or commit `.env.local`.
- Always run `npm run build` after major changes to verify zero TypeScript/Vite errors.