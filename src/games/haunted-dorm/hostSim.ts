import {
  BARRICADE_LEVELS,
  BED_LEVELS,
  CHARM_LEVELS,
  CONSOLE_LEVELS,
  DOOR_LEVELS,
  FRIDGE_LEVELS,
  GHOST_LEVELS,
  REPAIR_LEVELS,
  SHIELD_LEVELS,
  TESLA_LEVELS,
  THORNS_LEVELS,
  TRAP_LEVELS,
  TURRET_LEVELS,
  countBuildingInRoom,
  getBedMaxHp,
  getBuildingMaxHp,
  getDoorMaxHp,
  getEffectiveCost,
  getGhostBaseStat,
  getGhostEffectiveCooldownMs,
  getGhostEffectiveDamage,
  getGhostEffectiveMaxHp,
  getHunterUpgradeCost,
  getHunterUpgradeLevel,
  getMonsterArchetype,
  getRoomEnergyPerSec,
  getRoomGoldPerSec,
  getRoomTurretDamageMult,
  getRoomTurretFireRateMult,
  getRoomTurretRange,
} from './catalog';
import { getActiveEventId, pickWeightedRandomEvent } from './events';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  findNextWaypoint,
  getRoomIndexAtTile,
  moveWithCollision,
  planGhostBreachStep,
  tileToWorldCenter,
  worldToTile,
} from './map';
import {
  computeHunterModifiers,
  computeSurvivorModifiers,
  pickRandomSinglePerkId,
  rollPerkChoices,
} from './perks';
import { createLootboxes } from './sync';
import {
  EVENT_GAP_MAX_MS,
  EVENT_GAP_MIN_MS,
  FLASH_KNOCKBACK_PX,
  FLASH_STUN_MS,
  GHOST_DASH_COOLDOWN_MS,
  GHOST_DASH_DURATION_MS,
  GHOST_RAGE_COOLDOWN_MS,
  GHOST_RAGE_DURATION_MS,
  GHOST_SPECIAL_RADIUS,
  PERK_PICK_TIMEOUT_MS,
  PERK_WAVE_OFFSETS_MS,
  REPAIR_COOLDOWN_MS,
  SPECTATOR_ACTION_COOLDOWN_MS,
  SPECTATOR_REVEAL_DURATION_MS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileKey,
  type DormRoomState,
  type GhostMatchStats,
  type HauntedDormState,
  type WorldPos,
} from './types';

export interface HostSimRuntime {
  botPos: Record<string, WorldPos>;
  ghostPos: WorldPos | null;
  turretCd: Record<string, number>;
  botBuildTimer: Record<number, number>;
  botGoldSpent: Record<string, number>;
  survivorTurretDmg: Record<string, number>;
  survivorDoorDmg: Record<string, number>;
  survivorSupportUsed: Record<string, number>;
  ghostStats: GhostMatchStats;
  lastSpecReqAt: number;
  lastThunderAt: number;
}

export function createHostSimRuntime(): HostSimRuntime {
  return {
    botPos: {},
    ghostPos: null,
    turretCd: {},
    botBuildTimer: {},
    botGoldSpent: {},
    survivorTurretDmg: {},
    survivorDoorDmg: {},
    survivorSupportUsed: {},
    ghostStats: {
      damageDealt: 0,
      doorsBroken: 0,
      buildingsDestroyed: 0,
      playersEliminated: 0,
      soulsCollected: 0,
      finalLevel: 1,
    },
    lastSpecReqAt: 0,
    lastThunderAt: 0,
  };
}

function randomRange(min: number, max: number): number {
  return min + Math.floor(Math.random() * Math.max(1, max - min + 1));
}

function isGhostInsideOrInDoorway(
  ghostX: number,
  ghostY: number,
  roomIndex: number
): boolean {
  const tile = worldToTile(ghostX, ghostY);
  if (getRoomIndexAtTile(tile.col, tile.row) === roomIndex) {
    return true;
  }
  const doorCenter = tileToWorldCenter(DORM_ROOMS[roomIndex].doorTile);
  return Math.hypot(ghostX - doorCenter.x, ghostY - doorCenter.y) < 34;
}

/**
 * Авторитативный шаг симуляции хоста. Возвращает словарь обновлений для Firebase update().
 */
export function runHostSimulationTick(
  st: HauntedDormState,
  runtime: HostSimRuntime,
  now: number,
  dt: number
): Record<string, unknown> {
  if (st.phase === 'finished') return {};

  const updates: Record<string, unknown> = {};
  const dormRooms = st.dormRooms ?? {};
  const survivors = st.survivors ?? {};
  const ghost = { ...st.ghost };

  const isNightmare = st.mode === 'nightmare';
  const isHumanHunter = st.mode === 'hunter' && Boolean(st.hunterUid);
  const hMods = computeHunterModifiers(ghost.perkIds);

  // Кэш модификаторов перков каждого выжившего на текущий тик
  const survModsMap: Record<string, ReturnType<typeof computeSurvivorModifiers>> = {};
  Object.values(survivors).forEach((actor) => {
    if (!actor) return;
    survModsMap[actor.uid] = computeSurvivorModifiers(actor.perkIds);
  });

  // 1. Бег ИИ-ботов (выбор комнаты с бонусом + подбор лутбоксов на пути)
  const freeRoomsList = DORM_ROOMS.filter(
    (d) => !dormRooms[String(d.index)]?.locked
  );
  const claimedThisTick = new Set<number>();

  Object.values(survivors).forEach((actor) => {
    if (!actor || !actor.isBot || actor.state !== 'running') return;

    const botPos = runtime.botPos[actor.uid] ?? { x: actor.x, y: actor.y };
    runtime.botPos[actor.uid] = botPos;

    // Если рядом есть лутбокс и рядом нет живого игрока — бот подбирает его
    if (st.lootboxes) {
      for (const box of Object.values(st.lootboxes)) {
        if (!box || box.opened) continue;
        const dBot = Math.hypot(box.x - botPos.x, box.y - botPos.y);
        if (dBot <= 26) {
          const humanNear = Object.values(survivors).some(
            (s) =>
              s &&
              !s.isBot &&
              s.state === 'running' &&
              Math.hypot(box.x - s.x, box.y - s.y) < 56
          );
          if (!humanNear) {
            updates[`lootboxes/${box.id}/opened`] = true;
            updates[`lootboxes/${box.id}/openedBy`] = actor.uid;
            updates[`lootboxes/${box.id}/openedByName`] = actor.name;
            updates[`lootboxes/${box.id}/openedAt`] = now;
            if (box.rewardType === 'perk') {
              const pId = pickRandomSinglePerkId(
                'survivor',
                actor.perkIds ?? [],
                ['common', 'rare']
              );
              if (pId) {
                const nextIds = [...(actor.perkIds ?? []), pId];
                updates[`survivors/${actor.uid}/perkIds`] = nextIds;
                updates[`survivorStats/${actor.uid}/perksCount`] = nextIds.length;
              }
            } else if (box.rewardType === 'bed_boost') {
              updates[`survivors/${actor.uid}/bonusBedLevels`] =
                (actor.bonusBedLevels ?? 0) + 1;
            }
          }
          break;
        }
      }
    }

    let targetIdx = actor.targetRoomIndex;
    const targetRoom =
      targetIdx !== null ? dormRooms[String(targetIdx)] : null;

    if (
      targetIdx === null ||
      !targetRoom ||
      targetRoom.locked ||
      claimedThisTick.has(targetIdx)
    ) {
      const candidates = freeRoomsList.filter(
        (d) => !claimedThisTick.has(d.index)
      );
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const pa = tileToWorldCenter(a.bedTile);
          const pb = tileToWorldCenter(b.bedTile);
          const perkBonusA = dormRooms[String(a.index)]?.starterPerkLabel
            ? -115
            : 0;
          const perkBonusB = dormRooms[String(b.index)]?.starterPerkLabel
            ? -115
            : 0;
          return (
            Math.hypot(pa.x - botPos.x, pa.y - botPos.y) +
            perkBonusA -
            (Math.hypot(pb.x - botPos.x, pb.y - botPos.y) + perkBonusB)
          );
        });
        targetIdx = candidates[0].index;
        updates[`survivors/${actor.uid}/targetRoomIndex`] = targetIdx;
      } else {
        targetIdx = null;
      }
    }

    if (targetIdx !== null) {
      const def = DORM_ROOMS[targetIdx];
      const bedPos = tileToWorldCenter(def.bedTile);
      const distToBed = Math.hypot(bedPos.x - botPos.x, bedPos.y - botPos.y);

      if (distToBed <= 24 && !claimedThisTick.has(targetIdx)) {
        claimedThisTick.add(targetIdx);
        const sMods = survModsMap[actor.uid];
        const bedLevel = Math.min(
          BED_LEVELS.length,
          1 + (actor.bonusBedLevels ?? 0)
        );
        const bedMax = getBedMaxHp(bedLevel, sMods);
        const doorMax = getDoorMaxHp(1, sMods);

        updates[`dormRooms/${targetIdx}/ownerUid`] = actor.uid;
        updates[`dormRooms/${targetIdx}/ownerName`] = actor.name;
        updates[`dormRooms/${targetIdx}/ownerAvatar`] = actor.avatar;
        updates[`dormRooms/${targetIdx}/isBot`] = true;
        updates[`dormRooms/${targetIdx}/locked`] = true;
        updates[`dormRooms/${targetIdx}/doorBroken`] = false;
        updates[`dormRooms/${targetIdx}/doorBrokenAt`] = 0;
        updates[`dormRooms/${targetIdx}/alive`] = true;
        updates[`dormRooms/${targetIdx}/bedLevel`] = bedLevel;
        updates[`dormRooms/${targetIdx}/bedMaxHp`] = bedMax;
        updates[`dormRooms/${targetIdx}/bedHp`] = bedMax;
        updates[`dormRooms/${targetIdx}/doorMaxHp`] = doorMax;
        updates[`dormRooms/${targetIdx}/doorHp`] = doorMax;

        updates[`survivors/${actor.uid}/state`] = 'sleeping';
        updates[`survivors/${actor.uid}/roomIndex`] = targetIdx;
        updates[`survivors/${actor.uid}/moving`] = false;
        updates[`survivors/${actor.uid}/vx`] = 0;
        updates[`survivors/${actor.uid}/vy`] = 0;
        updates[`survivors/${actor.uid}/x`] = Math.round(bedPos.x);
        updates[`survivors/${actor.uid}/y`] = Math.round(bedPos.y);
        updates[`survivorStats/${actor.uid}/maxBedLevel`] = bedLevel;
      } else {
        const wp = findNextWaypoint(
          botPos,
          def.bedTile,
          dormRooms,
          false,
          false
        );
        if (wp) {
          const dx = wp.x - botPos.x;
          const dy = wp.y - botPos.y;
          const dist = Math.hypot(dx, dy) || 1;
          const botSpeed = 132;
          const step = Math.min(dist, botSpeed * dt);
          const vx = (dx / dist) * (step / dt);
          const vy = (dy / dist) * (step / dt);
          botPos.x += (dx / dist) * step;
          botPos.y += (dy / dist) * step;

          updates[`survivors/${actor.uid}/x`] = Math.round(botPos.x);
          updates[`survivors/${actor.uid}/y`] = Math.round(botPos.y);
          updates[`survivors/${actor.uid}/vx`] = Math.round(vx);
          updates[`survivors/${actor.uid}/vy`] = Math.round(vy);
          updates[`survivors/${actor.uid}/moving`] = true;
          if (Math.abs(dx) > 0.5) {
            updates[`survivors/${actor.uid}/facing`] =
              dx < 0 ? 'left' : 'right';
          }
        }
      }
    }
  });

  // 2. Смена монстра игроком-Охотником во время подготовки
  if (
    isHumanHunter &&
    st.hunterInput?.selectedMonsterId &&
    st.hunterInput.selectedMonsterId !== ghost.monsterId &&
    st.phase === 'prep'
  ) {
    const nextMonster = st.hunterInput.selectedMonsterId;
    const nextMax = getGhostEffectiveMaxHp(
      ghost.level,
      ghost.hpUpgrades,
      st.mode,
      nextMonster,
      hMods
    );
    ghost.monsterId = nextMonster;
    ghost.maxHp = nextMax;
    ghost.hp = nextMax;
    updates.ghost = ghost;
  }

  const allRunners = Object.values(survivors).filter(
    (a) => Boolean(a) && a.state === 'running'
  );
  if (st.phase === 'prep') {
    const allAsleep =
      Object.values(survivors).length > 0 && allRunners.length === 0;
    if (now >= st.prepEndsAt) {
      updates.phase = 'playing';
      ghost.aiState = 'patrol';
      ghost.vx = 0;
      ghost.vy = 0;
      updates.ghost = ghost;
    } else if (allAsleep && st.prepEndsAt - now > 3000) {
      const newStart = now + 3000;
      updates.prepEndsAt = newStart;
      updates.startedAt = newStart;
      updates.endsAt = newStart + (st.endsAt - st.startedAt);
      updates.nextEventAt = newStart + randomRange(32_000, 50_000);
    }
    return updates;
  }

  // 3. Проверка рассвета (победа выживших)
  if (now >= st.endsAt) {
    const totalSec = Math.round((st.endsAt - st.startedAt) / 1000);
    updates.phase = 'finished';
    updates.winner = 'survivors';
    updates.winReason = 'dawn';
    Object.values(dormRooms).forEach((rm) => {
      if (rm && rm.locked && rm.alive) {
        updates[`dormRooms/${rm.index}/survivedSec`] = totalSec;
        if (rm.ownerUid) {
          updates[`survivorStats/${rm.ownerUid}/survivedSec`] = totalSec;
        }
      }
    });
    runtime.ghostStats.finalLevel = ghost.level;
    updates['ghost/stats'] = { ...runtime.ghostStats };
    return updates;
  }

  // 4. Глобальные события ночи (10 случайных событий)
  let activeEvent = st.activeEvent ? { ...st.activeEvent } : null;
  if (activeEvent && now >= activeEvent.endsAt) {
    activeEvent = null;
    updates.activeEvent = null;
    updates.nextEventAt =
      now + randomRange(EVENT_GAP_MIN_MS, EVENT_GAP_MAX_MS);
  } else if (!activeEvent && now >= (st.nextEventAt ?? 0)) {
    const picked = pickWeightedRandomEvent(st.lastEventId ?? null);
    activeEvent = {
      id: picked.id,
      startedAt: now,
      endsAt: now + picked.durationMs,
      lastStrikeAt: 0,
      strikeX: 0,
      strikeY: 0,
    };
    updates.activeEvent = activeEvent;
    updates.lastEventId = picked.id;

    // Событие «Ночной джекпот»: спавнит 2 ценных ящика в коридорах
    if (picked.id === 'night_jackpot') {
      const jackpotBoxes = createLootboxes(
        2,
        true,
        st.lootboxes,
        'jackpot'
      );
      Object.entries(jackpotBoxes).forEach(([id, box]) => {
        updates[`lootboxes/${id}`] = box;
      });
    }
  }

  const activeEventId = getActiveEventId(
    { ...st, activeEvent },
    now
  );

  // Событие «Грозовой фронт»: каждые 3 сек удар молнии
  if (
    activeEvent &&
    activeEventId === 'thunderstorm' &&
    now - runtime.lastThunderAt >= 3000
  ) {
    runtime.lastThunderAt = now;
    const hitGhost = Math.random() < 0.65;
    const sx = hitGhost
      ? ghost.x
      : 160 + Math.random() * (WORLD_WIDTH - 320);
    const sy = hitGhost
      ? ghost.y
      : 220 + Math.random() * (WORLD_HEIGHT - 360);
    updates['activeEvent/lastStrikeAt'] = now;
    updates['activeEvent/strikeX'] = Math.round(sx);
    updates['activeEvent/strikeY'] = Math.round(sy);
    if (hitGhost) {
      const stormDmg = Math.max(20, Math.round(ghost.maxHp * 0.06));
      ghost.hp = Math.max(1, ghost.hp - stormDmg);
      ghost.revealedUntil = Math.max(ghost.revealedUntil ?? 0, now + 4500);
      ghost.stunUntil = Math.max(ghost.stunUntil, now + 350);
    }
  }

  // 5. Волны рогалик-перков (1:15, 2:30, 3:45) + автовыбор по таймеру 12с
  const elapsedMs = now - st.startedAt;
  const issued = st.perkWavesIssued ?? 0;
  if (
    issued < PERK_WAVE_OFFSETS_MS.length &&
    elapsedMs >= PERK_WAVE_OFFSETS_MS[issued]
  ) {
    const waveNum = issued + 1;
    updates.perkWavesIssued = waveNum;

    Object.values(survivors).forEach((actor) => {
      if (!actor || actor.state === 'dead') return;
      const owned = actor.perkIds ?? [];
      if (actor.isBot) {
        const autoPerk = pickRandomSinglePerkId('survivor', owned);
        if (autoPerk) {
          const nextIds = [...owned, autoPerk];
          updates[`survivors/${actor.uid}/perkIds`] = nextIds;
          updates[`survivorStats/${actor.uid}/perksCount`] = nextIds.length;
        }
      } else {
        const choices = rollPerkChoices('survivor', owned, 3);
        if (choices.length > 0) {
          updates[`survivors/${actor.uid}/pendingPerkChoices`] = choices;
          updates[`survivors/${actor.uid}/pendingPerkWave`] = waveNum;
          updates[`survivors/${actor.uid}/pendingPerkDeadlineAt`] =
            now + PERK_PICK_TIMEOUT_MS;
        }
      }
    });

    const gOwned = ghost.perkIds ?? [];
    if (isHumanHunter) {
      const gChoices = rollPerkChoices('hunter', gOwned, 3);
      if (gChoices.length > 0) {
        ghost.pendingPerkChoices = gChoices;
        ghost.pendingPerkWave = waveNum;
        ghost.pendingPerkDeadlineAt = now + PERK_PICK_TIMEOUT_MS;
      }
    } else {
      const autoGhostPerk = pickRandomSinglePerkId('hunter', gOwned);
      if (autoGhostPerk) {
        const nextIds = [...gOwned, autoGhostPerk];
        ghost.perkIds = nextIds;
        const nextMods = computeHunterModifiers(nextIds);
        const nextMax = getGhostEffectiveMaxHp(
          ghost.level,
          ghost.hpUpgrades,
          st.mode,
          ghost.monsterId,
          nextMods
        );
        const delta = Math.max(0, nextMax - ghost.maxHp);
        ghost.maxHp = nextMax;
        ghost.hp = Math.min(nextMax, ghost.hp + delta);
      }
    }
  }

  // Автовыбор просроченных перков для выживших
  Object.values(survivors).forEach((actor) => {
    if (!actor || actor.isBot || actor.state === 'dead') return;
    if (
      actor.pendingPerkChoices &&
      actor.pendingPerkChoices.length > 0 &&
      actor.pendingPerkDeadlineAt &&
      now >= actor.pendingPerkDeadlineAt
    ) {
      const pick = actor.pendingPerkChoices[0];
      const nextIds = [...(actor.perkIds ?? [])];
      if (!nextIds.includes(pick)) nextIds.push(pick);
      updates[`survivors/${actor.uid}/perkIds`] = nextIds;
      updates[`survivors/${actor.uid}/pendingPerkChoices`] = null;
      updates[`survivors/${actor.uid}/pendingPerkDeadlineAt`] = 0;
      updates[`survivorStats/${actor.uid}/perksCount`] = nextIds.length;
    }
  });

  // Автовыбор просроченного перка для игрока-Охотника
  if (
    ghost.pendingPerkChoices &&
    ghost.pendingPerkChoices.length > 0 &&
    ghost.pendingPerkDeadlineAt &&
    now >= ghost.pendingPerkDeadlineAt
  ) {
    const pick = ghost.pendingPerkChoices[0];
    const nextIds = [...(ghost.perkIds ?? [])];
    if (!nextIds.includes(pick)) nextIds.push(pick);
    ghost.perkIds = nextIds;
    ghost.pendingPerkChoices = null;
    ghost.pendingPerkDeadlineAt = 0;
  }

  const livingLockedRooms = Object.values(dormRooms).filter(
    (r) => Boolean(r) && r.locked && r.alive
  );
  const livingRunners = allRunners;

  if (livingLockedRooms.length === 0 && livingRunners.length === 0) {
    runtime.ghostStats.finalLevel = ghost.level;
    updates.phase = 'finished';
    updates.winner = 'hunter';
    updates.winReason = 'all_eliminated';
    updates['ghost/stats'] = { ...runtime.ghostStats };
    return updates;
  }

  // 6. Запросы наблюдателей («Поддержка двери» и «Подсветка»)
  const specReq = st.lastSpectatorRequest;
  if (specReq && specReq.requestedAt > runtime.lastSpecReqAt) {
    runtime.lastSpecReqAt = specReq.requestedAt;
    const specActor = survivors[specReq.uid];
    if (
      specActor &&
      specActor.state === 'dead' &&
      now - (specActor.lastSpectatorActionAt ?? 0) >=
        SPECTATOR_ACTION_COOLDOWN_MS - 1500
    ) {
      if (specReq.action === 'reveal_hunter') {
        ghost.revealedUntil = now + SPECTATOR_REVEAL_DURATION_MS;
        updates[`survivors/${specReq.uid}/lastSpectatorActionAt`] = now;
        runtime.survivorSupportUsed[specReq.uid] =
          (runtime.survivorSupportUsed[specReq.uid] ?? 0) + 1;
        updates[`survivorStats/${specReq.uid}/supportUsed`] =
          runtime.survivorSupportUsed[specReq.uid];
      } else if (
        specReq.action === 'support_door' &&
        specReq.targetRoomIndex !== null
      ) {
        const tRoom = dormRooms[String(specReq.targetRoomIndex)];
        if (tRoom && tRoom.locked && tRoom.alive) {
          if (tRoom.doorBroken) {
            const heal = Math.round(tRoom.bedMaxHp * 0.1);
            updates[`dormRooms/${tRoom.index}/bedHp`] = Math.min(
              tRoom.bedMaxHp,
              tRoom.bedHp + heal
            );
          } else {
            const heal = Math.round(tRoom.doorMaxHp * 0.1);
            updates[`dormRooms/${tRoom.index}/doorHp`] = Math.min(
              tRoom.doorMaxHp,
              tRoom.doorHp + heal
            );
          }
          updates[`survivors/${specReq.uid}/lastSpectatorActionAt`] = now;
          runtime.survivorSupportUsed[specReq.uid] =
            (runtime.survivorSupportUsed[specReq.uid] ?? 0) + 1;
          updates[`survivorStats/${specReq.uid}/supportUsed`] =
            runtime.survivorSupportUsed[specReq.uid];
        }
      }
    }
  }

  // 7. Души, пассивный реген и поджог на Охотнике
  const arch = getMonsterArchetype(ghost.monsterId);
  const ghostFloat = runtime.ghostPos ?? { x: ghost.x, y: ghost.y };
  runtime.ghostPos = ghostFloat;

  const soulsPerSec =
    (3 + hMods.flatSoulsPerSec) *
    hMods.soulsMult *
    (activeEventId === 'hunter_frenzy' ? 1.2 : 1);
  ghost.souls = Math.round(((ghost.souls ?? 0) + soulsPerSec * dt) * 10) / 10;
  runtime.ghostStats.soulsCollected += soulsPerSec * dt;

  // Пассивная регенерация от перков
  if (hMods.hpRegenPct > 0 && ghost.hp > 0) {
    ghost.hp = Math.min(
      ghost.maxHp,
      ghost.hp + ghost.maxHp * (hMods.hpRegenPct / 100) * dt
    );
  }

  // Горение от стихийных перков выживших
  if (now < (ghost.burnUntil ?? 0) && (ghost.burnDps ?? 0) > 0) {
    ghost.hp = Math.max(1, ghost.hp - ghost.burnDps * dt);
  }

  // Синхронизация maxHp при росте от перков
  const targetMaxHp = getGhostEffectiveMaxHp(
    ghost.level,
    ghost.hpUpgrades,
    st.mode,
    ghost.monsterId,
    hMods
  );
  if (targetMaxHp > ghost.maxHp) {
    ghost.hp = Math.min(targetMaxHp, ghost.hp + (targetMaxHp - ghost.maxHp));
    ghost.maxHp = targetMaxHp;
  }

  const grantGhostXpAndSouls = (xpGain: number, soulsGain: number) => {
    const effXp = Math.round(xpGain * hMods.xpMult);
    const effSouls =
      Math.round(
        soulsGain *
          hMods.soulsMult *
          (activeEventId === 'hunter_frenzy' ? 1.2 : 1) *
          10
      ) / 10;

    ghost.xp += effXp;
    ghost.souls = Math.round((ghost.souls + effSouls) * 10) / 10;
    runtime.ghostStats.soulsCollected += effSouls;

    let curStat = getGhostBaseStat(ghost.level, st.mode);
    while (ghost.level < GHOST_LEVELS.length && ghost.xp >= curStat.xpToNext) {
      ghost.xp -= curStat.xpToNext;
      ghost.level += 1;
      const nextMaxHp = getGhostEffectiveMaxHp(
        ghost.level,
        ghost.hpUpgrades,
        st.mode,
        ghost.monsterId,
        hMods
      );
      const hpDelta = Math.max(0, nextMaxHp - ghost.maxHp);
      ghost.maxHp = nextMaxHp;
      ghost.hp = Math.min(
        nextMaxHp,
        ghost.hp + hpDelta + Math.round(nextMaxHp * 0.14)
      );
      curStat = getGhostBaseStat(ghost.level, st.mode);
    }
  };

  // 8. Обработка активного навыка выжившего «Вспышка» (отброс + оглушение 2с)
  for (const rm of livingLockedRooms) {
    if (
      rm.flashRequestedAt &&
      rm.flashRequestedAt > (ghost.lastFlashProcessedAt ?? 0)
    ) {
      ghost.lastFlashProcessedAt = rm.flashRequestedAt;
      const def = DORM_ROOMS[rm.index];
      const roomCenter = {
        x: (def.innerX + def.innerW / 2) * TILE_SIZE,
        y: (def.innerY + def.innerH / 2) * TILE_SIZE,
      };
      if (Math.hypot(ghostFloat.x - roomCenter.x, ghostFloat.y - roomCenter.y) <= 260) {
        const sMods = rm.ownerUid ? survModsMap[rm.ownerUid] : undefined;
        const rawStun = FLASH_STUN_MS + (sMods?.flashStunBonusMs ?? 0);
        const effStun = Math.max(
          500,
          Math.round(rawStun * (1 - hMods.stunResistPct))
        );
        ghost.stunUntil = Math.max(ghost.stunUntil, now + effStun);
        ghost.lastFlashFxAt = now;

        const dx = ghostFloat.x - roomCenter.x;
        const dy = ghostFloat.y - roomCenter.y;
        const d = Math.hypot(dx, dy) || 1;
        const pushed = moveWithCollision(
          ghostFloat.x,
          ghostFloat.y,
          (dx / d) * FLASH_KNOCKBACK_PX,
          (dy / d) * FLASH_KNOCKBACK_PX,
          14,
          dormRooms,
          true,
          true
        );
        ghostFloat.x = pushed.x;
        ghostFloat.y = pushed.y;
        ghost.x = Math.round(pushed.x);
        ghost.y = Math.round(pushed.y);
      }
    }
  }

  const isRaging = now < ghost.rageUntil;
  const isDashing = now < ghost.dashUntil;
  const isPhaseShift = now < (ghost.phaseShiftUntil ?? 0);
  const isSlowed = now < ghost.slowUntil;
  const isStunned = now < ghost.stunUntil;

  const rageCdMs = getGhostEffectiveCooldownMs(
    GHOST_RAGE_COOLDOWN_MS,
    ghost,
    hMods
  );
  const specialCdMs = getGhostEffectiveCooldownMs(
    arch.specialCooldownMs,
    ghost,
    hMods
  );
  const dashCdMs = getGhostEffectiveCooldownMs(
    GHOST_DASH_COOLDOWN_MS,
    ghost,
    hMods
  );

  const triggerMonsterSpecial = () => {
    ghost.lastSpecialAt = now;
    ghost.lastSpecialFxAt = now;
    ghost.lastSpecialFxType = ghost.monsterId;
    const radius = Math.round(GHOST_SPECIAL_RADIUS * hMods.specialRadiusMult);
    const power = hMods.specialPowerMult;

    if (ghost.monsterId === 'reaper') {
      livingLockedRooms.forEach((rm) => {
        const def = DORM_ROOMS[rm.index];
        const center = {
          x: (def.innerX + def.innerW / 2) * TILE_SIZE,
          y: (def.innerY + def.innerH / 2) * TILE_SIZE,
        };
        if (Math.hypot(center.x - ghost.x, center.y - ghost.y) <= radius) {
          updates[`dormRooms/${rm.index}/empUntil`] =
            now + Math.round(4500 * power);
        }
      });
    } else if (ghost.monsterId === 'vampire') {
      let drained = 0;
      livingLockedRooms.forEach((rm) => {
        if (rm.doorBroken) return;
        const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
        if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= radius) {
          const steal = Math.round(
            getGhostEffectiveDamage(ghost, st.mode, activeEventId, hMods, now) *
              1.4 *
              power
          );
          const nextHp = Math.max(1, rm.doorHp - steal);
          updates[`dormRooms/${rm.index}/doorHp`] = nextHp;
          drained += steal;
          runtime.ghostStats.damageDealt += steal;
        }
      });
      const heal =
        Math.round(ghost.maxHp * 0.16 * power) + Math.round(drained * 0.4);
      ghost.hp = Math.min(ghost.maxHp, ghost.hp + heal);
    } else if (ghost.monsterId === 'phantom') {
      ghost.phaseShiftUntil = now + Math.round(3500 * power);
    } else if (ghost.monsterId === 'berserker') {
      const baseDmg = getGhostEffectiveDamage(
        ghost,
        st.mode,
        activeEventId,
        hMods,
        now
      );
      const slamDmg = Math.round(baseDmg * 2.6 * power);
      const blockMs = Math.round((6 + hMods.repairBlockSecBonus) * 1000);
      livingLockedRooms.forEach((rm) => {
        if (rm.doorBroken) return;
        const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
        if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= 135 * hMods.specialRadiusMult) {
          const nextHp = Math.max(0, rm.doorHp - slamDmg);
          updates[`dormRooms/${rm.index}/doorHp`] = nextHp;
          updates[`dormRooms/${rm.index}/repairBlockedUntil`] = now + blockMs;
          runtime.ghostStats.damageDealt += slamDmg;
          if (rm.ownerUid) {
            runtime.survivorDoorDmg[rm.ownerUid] =
              (runtime.survivorDoorDmg[rm.ownerUid] ?? 0) + slamDmg;
            updates[`survivorStats/${rm.ownerUid}/doorDamageTaken`] =
              runtime.survivorDoorDmg[rm.ownerUid];
          }
          if (nextHp <= 0) {
            updates[`dormRooms/${rm.index}/doorBroken`] = true;
            updates[`dormRooms/${rm.index}/doorBrokenAt`] = now;
            runtime.ghostStats.doorsBroken += 1;
          }
        }
      });
    } else if (ghost.monsterId === 'lich') {
      livingLockedRooms.forEach((rm) => {
        const def = DORM_ROOMS[rm.index];
        const center = {
          x: (def.innerX + def.innerW / 2) * TILE_SIZE,
          y: (def.innerY + def.innerH / 2) * TILE_SIZE,
        };
        if (Math.hypot(center.x - ghost.x, center.y - ghost.y) <= radius) {
          updates[`dormRooms/${rm.index}/frostSlowUntil`] =
            now + Math.round(6000 * power);
        }
      });
      ghost.hp = Math.min(
        ghost.maxHp,
        ghost.hp + Math.round(ghost.maxHp * 0.15 * power)
      );
    }
  };

  const getGhostAttackCooldownMs = (): number => {
    let cd = isNightmare ? 880 : 1020;
    cd /= 1 + (ghost.speedUpgrades ?? 0) * 0.05;
    cd /= hMods.attackSpeedMult;
    if (ghost.monsterId === 'berserker') {
      const missingRatio = 1 - ghost.hp / Math.max(1, ghost.maxHp);
      cd *= 1 - missingRatio * 0.35;
    }
    if (isRaging) cd *= 0.58;
    if (now < ghost.slowUntil) {
      const effSlow = ghost.slowFactor * (1 - hMods.slowResistPct);
      cd *= 1 + effSlow;
    }
    return Math.max(290, cd);
  };

  const applyLifesteal = (dealtDmg: number) => {
    const vampRatio =
      (ghost.monsterId === 'vampire' ? 0.22 : 0) + hMods.lifestealPct;
    if (vampRatio > 0 && dealtDmg > 0) {
      ghost.hp = Math.min(
        ghost.maxHp,
        ghost.hp + Math.max(1, Math.round(dealtDmg * vampRatio))
      );
    }
  };

  const inspectRoomDefenses = (rm: DormRoomState) => {
    const tiles = rm.tiles ?? {};
    let fridgeLvl = 0;
    let thornsLvl = 0;
    let shieldLvl = 0;
    let trapLvl = 0;
    let charmLvl = 0;
    Object.values(tiles).forEach((b) => {
      if (!b || b.hp <= 0) return;
      if (b.type === 'fridge') fridgeLvl = Math.max(fridgeLvl, b.level);
      if (b.type === 'thorns') thornsLvl = Math.max(thornsLvl, b.level);
      if (b.type === 'shield') shieldLvl = Math.max(shieldLvl, b.level);
      if (b.type === 'trap') trapLvl = Math.max(trapLvl, b.level);
      if (b.type === 'charm') charmLvl = Math.max(charmLvl, b.level);
    });
    return { fridgeLvl, thornsLvl, shieldLvl, trapLvl, charmLvl };
  };

  const attackRoomDoor = (targetRoom: DormRoomState) => {
    const { fridgeLvl, thornsLvl, shieldLvl, trapLvl, charmLvl } =
      inspectRoomDefenses(targetRoom);
    const sMods = targetRoom.ownerUid
      ? survModsMap[targetRoom.ownerUid]
      : undefined;

    if (fridgeLvl > 0) {
      const fStat = FRIDGE_LEVELS[Math.min(FRIDGE_LEVELS.length - 1, fridgeLvl - 1)];
      ghost.slowUntil = now + 2400;
      ghost.slowFactor = Math.max(ghost.slowFactor, fStat.value / 100);
    }

    if (trapLvl > 0 && now >= targetRoom.trapCooldownUntil) {
      const trStat = TRAP_LEVELS[Math.min(TRAP_LEVELS.length - 1, trapLvl - 1)];
      const rawStun =
        trStat.value * 1000 + (sMods?.trapDurBonusMs ?? 0);
      ghost.stunUntil =
        now + Math.max(400, Math.round(rawStun * (1 - hMods.stunResistPct)));
      updates[`dormRooms/${targetRoom.index}/trapCooldownUntil`] = now + 18_000;
      return;
    }

    if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
    const doorCenter = tileToWorldCenter(DORM_ROOMS[targetRoom.index].doorTile);
    ghost.lastAttackAt = now;
    ghost.lastAttackX = doorCenter.x;
    ghost.lastAttackY = doorCenter.y;

    const bypassedShield =
      hMods.shieldBypassChance > 0 && Math.random() < hMods.shieldBypassChance;
    if (now < targetRoom.shieldUntil && !bypassedShield) {
      ghost.lastAttackDmg = 0;
      return;
    }

    const baseDmg =
      getGhostEffectiveDamage(ghost, st.mode, activeEventId, hMods, now) *
      hMods.doorDmgMult;
    const effArmor = Math.max(0, (sMods?.doorArmor ?? 0) - hMods.armorPenPct);
    const dmg = Math.max(1, Math.round(baseDmg * (1 - effArmor)));

    ghost.lastAttackDmg = dmg;
    applyLifesteal(dmg);
    const nextHp = Math.max(0, targetRoom.doorHp - dmg);
    runtime.ghostStats.damageDealt += dmg;

    if (targetRoom.ownerUid) {
      runtime.survivorDoorDmg[targetRoom.ownerUid] =
        (runtime.survivorDoorDmg[targetRoom.ownerUid] ?? 0) + dmg;
      updates[`survivorStats/${targetRoom.ownerUid}/doorDamageTaken`] =
        runtime.survivorDoorDmg[targetRoom.ownerUid];
    }

    if (
      shieldLvl > 0 &&
      nextHp > 0 &&
      nextHp / targetRoom.doorMaxHp <= 0.3 &&
      now >= targetRoom.shieldCooldownUntil
    ) {
      const shStat = SHIELD_LEVELS[Math.min(SHIELD_LEVELS.length - 1, shieldLvl - 1)];
      updates[`dormRooms/${targetRoom.index}/shieldUntil`] =
        now + Math.round(shStat.value * 1000) + (sMods?.shieldDurBonusMs ?? 0);
      updates[`dormRooms/${targetRoom.index}/shieldCooldownUntil`] = now + 28_000;
    }

    if (thornsLvl > 0) {
      const thStat = THORNS_LEVELS[Math.min(THORNS_LEVELS.length - 1, thornsLvl - 1)];
      const rawReflect =
        (thStat.value + dmg * 0.22) * (sMods?.thornsReflectMult ?? 1);
      const reflect = Math.round(rawReflect * (1 - hMods.thornsResistPct));
      ghost.hp = Math.max(0, ghost.hp - reflect);
    }

    updates[`dormRooms/${targetRoom.index}/doorHp`] = nextHp;
    grantGhostXpAndSouls(11, 4);

    if (nextHp <= 0) {
      updates[`dormRooms/${targetRoom.index}/doorBroken`] = true;
      updates[`dormRooms/${targetRoom.index}/doorBrokenAt`] = now;
      runtime.ghostStats.doorsBroken += 1;
      grantGhostXpAndSouls(28, 22);

      if (charmLvl > 0 && now >= targetRoom.charmCooldownUntil) {
        const chStat =
          CHARM_LEVELS[Math.min(CHARM_LEVELS.length - 1, charmLvl - 1)];
        const rawStun =
          chStat.value * 1000 + (sMods?.charmStunBonusMs ?? 0);
        updates[`dormRooms/${targetRoom.index}/charmCooldownUntil`] =
          now + 35_000;
        ghost.stunUntil =
          now + Math.max(500, Math.round(rawStun * (1 - hMods.stunResistPct)));
        const outPos = tileToWorldCenter(DORM_ROOMS[targetRoom.index].outsideTile);
        ghostFloat.x = outPos.x;
        ghostFloat.y = outPos.y;
        ghost.x = Math.round(outPos.x);
        ghost.y = Math.round(outPos.y);
      } else {
        ghost.stunUntil = Math.max(ghost.stunUntil, now + 1100);
        ghost.aiState = 'breaching_room';
      }
    }
  };

  const attackRoomBuilding = (
    targetRoom: DormRoomState,
    col: number,
    row: number
  ) => {
    const k = tileKey(col, row);
    const b = targetRoom.tiles?.[k];
    if (!b || b.hp <= 0) return;

    if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
    const pos = tileToWorldCenter({ col, row });
    const sMods = targetRoom.ownerUid
      ? survModsMap[targetRoom.ownerUid]
      : undefined;
    const barMult = b.type === 'barricade' ? hMods.barricadeDmgMult : 1;
    const dmg = Math.max(
      1,
      Math.round(
        getGhostEffectiveDamage(ghost, st.mode, activeEventId, hMods, now) *
          hMods.buildingDmgMult *
          barMult
      )
    );
    ghost.lastAttackAt = now;
    ghost.lastAttackX = pos.x;
    ghost.lastAttackY = pos.y;
    ghost.lastAttackDmg = dmg;
    applyLifesteal(dmg);
    runtime.ghostStats.damageDealt += dmg;

    const { thornsLvl } = inspectRoomDefenses(targetRoom);
    if (thornsLvl > 0) {
      const thStat = THORNS_LEVELS[Math.min(THORNS_LEVELS.length - 1, thornsLvl - 1)];
      const reflect = Math.round(
        thStat.value *
          0.6 *
          (sMods?.thornsReflectMult ?? 1) *
          (1 - hMods.thornsResistPct)
      );
      ghost.hp = Math.max(0, ghost.hp - reflect);
    }

    const nextHp = Math.max(0, b.hp - dmg);
    if (nextHp <= 0) {
      updates[`dormRooms/${targetRoom.index}/tiles/${k}`] = null;
      runtime.ghostStats.buildingsDestroyed += 1;
      grantGhostXpAndSouls(24, 25);
      ghost.hp = Math.min(
        ghost.maxHp,
        ghost.hp + Math.round(ghost.maxHp * (0.05 + hMods.breakHealPct))
      );
    } else {
      updates[`dormRooms/${targetRoom.index}/tiles/${k}/hp`] = nextHp;
      grantGhostXpAndSouls(9, 5);
    }
  };

  const attackRoomBed = (targetRoom: DormRoomState) => {
    if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
    const bedPos = tileToWorldCenter(DORM_ROOMS[targetRoom.index].bedTile);
    const dmg = Math.max(
      1,
      Math.round(
        getGhostEffectiveDamage(ghost, st.mode, activeEventId, hMods, now) *
          hMods.bedDmgMult
      )
    );
    ghost.lastAttackAt = now;
    ghost.lastAttackX = bedPos.x;
    ghost.lastAttackY = bedPos.y;
    ghost.lastAttackDmg = dmg;
    applyLifesteal(dmg);
    runtime.ghostStats.damageDealt += dmg;

    const nextBedHp = Math.max(0, targetRoom.bedHp - dmg);
    updates[`dormRooms/${targetRoom.index}/bedHp`] = nextBedHp;

    if (nextBedHp <= 0) {
      const survivedSec = Math.max(1, Math.round((now - st.startedAt) / 1000));
      updates[`dormRooms/${targetRoom.index}/alive`] = false;
      updates[`dormRooms/${targetRoom.index}/survivedSec`] = survivedSec;
      runtime.ghostStats.playersEliminated += 1;
      if (targetRoom.ownerUid && survivors[targetRoom.ownerUid]) {
        updates[`survivors/${targetRoom.ownerUid}/state`] = 'dead';
        updates[`survivorStats/${targetRoom.ownerUid}/survivedSec`] = survivedSec;
      }
      grantGhostXpAndSouls(95, 120);
      ghost.hp = Math.min(
        ghost.maxHp,
        ghost.hp + Math.round(ghost.maxHp * (0.14 + hMods.killHealPct))
      );
      ghost.targetRoomIndex = null;
      ghost.siegeRoomIndex = null;
      ghost.aiState = 'patrol';
    } else {
      grantGhostXpAndSouls(12, 6);
    }
  };

  const stepGhostToward = (target: WorldPos, speed: number) => {
    const dx = target.x - ghostFloat.x;
    const dy = target.y - ghostFloat.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, speed * dt);
    const vx = (dx / d) * (step / dt);
    const vy = (dy / d) * (step / dt);
    ghostFloat.x += (dx / d) * step;
    ghostFloat.y += (dy / d) * step;
    ghost.x = Math.round(ghostFloat.x);
    ghost.y = Math.round(ghostFloat.y);
    ghost.vx = Math.round(vx);
    ghost.vy = Math.round(vy);
    ghost.moving = true;
    if (Math.abs(dx) > 0.5) ghost.facing = dx < 0 ? 'left' : 'right';
  };

  const stopGhostMotion = () => {
    ghost.vx = 0;
    ghost.vy = 0;
    ghost.moving = false;
  };

  // 9. Логика Охотника (игрок vs ИИ)
  if (isHumanHunter && st.hunterInput) {
    const hi = st.hunterInput;

    if (
      hi.upgradeStat &&
      hi.upgradeRequestedAt > (ghost.lastUpgradeProcessedAt ?? 0)
    ) {
      ghost.lastUpgradeProcessedAt = hi.upgradeRequestedAt;
      const curLvl = getHunterUpgradeLevel(ghost, hi.upgradeStat);
      const cost = getHunterUpgradeCost(hi.upgradeStat, curLvl);
      if (cost !== null && ghost.souls >= cost) {
        ghost.souls = Math.round((ghost.souls - cost) * 10) / 10;
        if (hi.upgradeStat === 'dmg') ghost.dmgUpgrades = curLvl + 1;
        else if (hi.upgradeStat === 'speed') ghost.speedUpgrades = curLvl + 1;
        else if (hi.upgradeStat === 'cd') ghost.cdUpgrades = curLvl + 1;
        else if (hi.upgradeStat === 'hp') {
          ghost.hpUpgrades = curLvl + 1;
          const nextMax = getGhostEffectiveMaxHp(
            ghost.level,
            ghost.hpUpgrades,
            st.mode,
            ghost.monsterId,
            hMods
          );
          const delta = Math.max(0, nextMax - ghost.maxHp);
          ghost.maxHp = nextMax;
          ghost.hp = Math.min(
            nextMax,
            ghost.hp + delta + Math.round(nextMax * 0.14)
          );
        }
      }
    }

    if (!isStunned) {
      ghostFloat.x = hi.x;
      ghostFloat.y = hi.y;
      ghost.x = hi.x;
      ghost.y = hi.y;
      ghost.vx = hi.vx ?? 0;
      ghost.vy = hi.vy ?? 0;
      ghost.facing = hi.facing;
      ghost.moving = hi.moving;
    } else {
      stopGhostMotion();
    }

    if (
      hi.rageRequestedAt > ghost.lastRageAt &&
      now - ghost.lastRageAt >= rageCdMs
    ) {
      ghost.lastRageAt = now;
      ghost.rageUntil = now + GHOST_RAGE_DURATION_MS + hMods.rageDurBonusMs;
    }
    if (
      hi.specialRequestedAt > ghost.lastSpecialAt &&
      now - ghost.lastSpecialAt >= specialCdMs
    ) {
      triggerMonsterSpecial();
    }
    if (
      hi.dashRequestedAt > ghost.lastDashAt &&
      now - ghost.lastDashAt >= dashCdMs
    ) {
      ghost.lastDashAt = now;
      ghost.dashUntil = now + GHOST_DASH_DURATION_MS + hMods.dashDurBonusMs;
    }

    const altarCenter = tileToWorldCenter(GHOST_SPAWN_TILE);
    if (
      Math.hypot(ghost.x - (altarCenter.x + 22), ghost.y - altarCenter.y) <= 78
    ) {
      ghost.aiState = 'healing';
      ghost.hp = Math.min(
        ghost.maxHp,
        ghost.hp + ghost.maxHp * 0.16 * hMods.altarHealMult * dt
      );
    } else {
      ghost.aiState = 'patrol';
    }

    if (!isStunned) {
      let acted = false;
      let bestBuilding: {
        rm: DormRoomState;
        col: number;
        row: number;
        dist: number;
      } | null = null;

      for (const rm of livingLockedRooms) {
        if (!rm.doorBroken) continue;
        const tiles = rm.tiles ?? {};
        for (const [tk, b] of Object.entries(tiles)) {
          if (!b || b.hp <= 0) continue;
          const [cs, rs] = tk.split('_');
          const col = Number(cs);
          const row = Number(rs);
          const bp = tileToWorldCenter({ col, row });
          const dist = Math.hypot(bp.x - ghost.x, bp.y - ghost.y);
          if (dist <= 58 && (!bestBuilding || dist < bestBuilding.dist)) {
            bestBuilding = { rm, col, row, dist };
          }
        }
      }

      if (bestBuilding) {
        ghost.targetRoomIndex = bestBuilding.rm.index;
        ghost.aiState = 'breaching_room';
        attackRoomBuilding(bestBuilding.rm, bestBuilding.col, bestBuilding.row);
        acted = true;
      }

      if (!acted) {
        for (const rm of livingLockedRooms) {
          if (!rm.doorBroken) continue;
          const bedPos = tileToWorldCenter(DORM_ROOMS[rm.index].bedTile);
          if (Math.hypot(bedPos.x - ghost.x, bedPos.y - ghost.y) <= 58) {
            ghost.targetRoomIndex = rm.index;
            ghost.aiState = 'breaching_room';
            attackRoomBed(rm);
            acted = true;
            break;
          }
        }
      }

      if (!acted) {
        for (const rm of livingLockedRooms) {
          if (rm.doorBroken) continue;
          const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
          if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= 58) {
            ghost.targetRoomIndex = rm.index;
            ghost.aiState = 'attacking_door';
            attackRoomDoor(rm);
            acted = true;
            break;
          }
        }
      }

      if (!acted) ghost.targetRoomIndex = null;
    }
  } else {
    const hpRatio = ghost.hp / ghost.maxHp;
    const siegeTooLong =
      ghost.siegeRoomIndex !== null &&
      ghost.siegeStartedAt > 0 &&
      now - ghost.siegeStartedAt > 16_000 &&
      hpRatio < 0.72;

    if (
      (hpRatio < 0.48 || siegeTooLong) &&
      ghost.aiState !== 'retreating' &&
      ghost.aiState !== 'healing'
    ) {
      ghost.aiState = 'retreating';
      ghost.targetRoomIndex = null;
      ghost.targetRunnerUid = null;
      ghost.siegeRoomIndex = null;
      ghost.siegeStartedAt = 0;
    } else if (ghost.aiState === 'healing' && hpRatio >= 0.94) {
      ghost.aiState = 'patrol';
    }

    let moveSpeed = (isNightmare ? 138 : 116) * arch.speedMult * hMods.moveSpeedMult;
    if (activeEventId === 'blood_moon') moveSpeed *= 1.12;
    if (activeEventId === 'hunter_frenzy') moveSpeed *= 1.35;
    if (activeEventId === 'anomaly_fog') moveSpeed *= 0.88;
    if (isRaging) moveSpeed *= 1.24;
    if (isDashing) moveSpeed *= 1.5;
    if (isPhaseShift) moveSpeed *= 1.65;
    if (isSlowed) {
      const effSlow = Math.min(0.5, ghost.slowFactor) * (1 - hMods.slowResistPct);
      moveSpeed *= 1 - effSlow;
    }

    if (isStunned) {
      stopGhostMotion();
    } else if (ghost.aiState === 'retreating' || ghost.aiState === 'healing') {
      const altarPos = tileToWorldCenter(GHOST_SPAWN_TILE);
      const dist = Math.hypot(
        altarPos.x - ghostFloat.x,
        altarPos.y - ghostFloat.y
      );
      if (dist <= 26) {
        ghost.aiState = 'healing';
        stopGhostMotion();
        ghost.hp = Math.min(
          ghost.maxHp,
          ghost.hp + ghost.maxHp * 0.16 * hMods.altarHealMult * dt
        );
      } else {
        const wp = findNextWaypoint(
          ghostFloat,
          GHOST_SPAWN_TILE,
          dormRooms,
          true,
          true
        );
        if (wp) stepGhostToward(wp, moveSpeed * 1.22);
        else stopGhostMotion();
      }
    } else {
      const nearestRunner =
        livingRunners.length > 0
          ? [...livingRunners].sort(
              (a, b) =>
                Math.hypot(a.x - ghostFloat.x, a.y - ghostFloat.y) -
                Math.hypot(b.x - ghostFloat.x, b.y - ghostFloat.y)
            )[0]
          : null;

      if (
        nearestRunner &&
        Math.hypot(
          nearestRunner.x - ghostFloat.x,
          nearestRunner.y - ghostFloat.y
        ) < 320
      ) {
        ghost.aiState = 'hunting_runner';
        ghost.targetRunnerUid = nearestRunner.uid;
        const wp = findNextWaypoint(
          ghostFloat,
          worldToTile(nearestRunner.x, nearestRunner.y),
          dormRooms,
          true,
          true
        );
        if (wp) {
          stepGhostToward(wp, moveSpeed * (1.06 + hMods.runnerHuntSpeedBonus));
        } else {
          stopGhostMotion();
        }
      } else {
        let currentTarget =
          ghost.targetRoomIndex !== null
            ? dormRooms[String(ghost.targetRoomIndex)]
            : null;

        if (!currentTarget || !currentTarget.locked || !currentTarget.alive) {
          const breached = livingLockedRooms.filter((r) => r.doorBroken);
          const pool = breached.length > 0 ? breached : livingLockedRooms;
          const sorted = [...pool].sort((a, b) => {
            const pa = tileToWorldCenter(DORM_ROOMS[a.index].outsideTile);
            const pb = tileToWorldCenter(DORM_ROOMS[b.index].outsideTile);
            return (
              Math.hypot(pa.x - ghostFloat.x, pa.y - ghostFloat.y) -
              Math.hypot(pb.x - ghostFloat.x, pb.y - ghostFloat.y)
            );
          });
          if (sorted.length > 0) {
            const pick =
              sorted.length > 1 && breached.length === 0 && Math.random() < 0.4
                ? sorted[1]
                : sorted[0];
            ghost.targetRoomIndex = pick.index;
            ghost.siegeRoomIndex = pick.index;
            ghost.siegeStartedAt = now;
            currentTarget = pick;
          }
        }

        if (currentTarget) {
          const def = DORM_ROOMS[currentTarget.index];
          if (currentTarget.doorBroken) {
            ghost.aiState = 'breaching_room';
            const plan = planGhostBreachStep(
              ghostFloat,
              def,
              currentTarget,
              dormRooms
            );

            if (plan) {
              if (plan.targetBuildingTile) {
                const bp = tileToWorldCenter(plan.targetBuildingTile);
                if (Math.hypot(bp.x - ghostFloat.x, bp.y - ghostFloat.y) <= 56) {
                  stopGhostMotion();
                  if (Math.abs(bp.x - ghostFloat.x) > 2) {
                    ghost.facing = bp.x < ghostFloat.x ? 'left' : 'right';
                  }
                  attackRoomBuilding(
                    currentTarget,
                    plan.targetBuildingTile.col,
                    plan.targetBuildingTile.row
                  );
                } else {
                  stepGhostToward(plan.waypoint, moveSpeed);
                }
              } else {
                const bedPos = tileToWorldCenter(def.bedTile);
                if (
                  Math.hypot(bedPos.x - ghostFloat.x, bedPos.y - ghostFloat.y) <= 56
                ) {
                  stopGhostMotion();
                  if (Math.abs(bedPos.x - ghostFloat.x) > 2) {
                    ghost.facing = bedPos.x < ghostFloat.x ? 'left' : 'right';
                  }
                  attackRoomBed(currentTarget);
                } else {
                  stepGhostToward(plan.waypoint, moveSpeed);
                }
              }
            } else {
              stopGhostMotion();
            }
          } else {
            const goalPos = tileToWorldCenter(def.outsideTile);
            if (
              Math.hypot(goalPos.x - ghostFloat.x, goalPos.y - ghostFloat.y) <= 16
            ) {
              ghostFloat.x = goalPos.x;
              ghostFloat.y = goalPos.y;
              ghost.x = Math.round(goalPos.x);
              ghost.y = Math.round(goalPos.y);
              stopGhostMotion();
              ghost.aiState = 'attacking_door';
              if (ghost.siegeRoomIndex !== currentTarget.index) {
                ghost.siegeRoomIndex = currentTarget.index;
                ghost.siegeStartedAt = now;
              }
              const doorCenter = tileToWorldCenter(def.doorTile);
              if (Math.abs(doorCenter.x - ghostFloat.x) > 2) {
                ghost.facing = doorCenter.x < ghostFloat.x ? 'left' : 'right';
              }

              if (now - ghost.lastRageAt >= rageCdMs && Math.random() < 0.08) {
                ghost.lastRageAt = now;
                ghost.rageUntil = now + 5000 + hMods.rageDurBonusMs;
              }
              if (
                ghost.level >= 3 &&
                now - ghost.lastSpecialAt >= specialCdMs &&
                Math.random() < 0.09
              ) {
                triggerMonsterSpecial();
              }

              attackRoomDoor(currentTarget);
            } else {
              ghost.aiState = 'chasing_door';
              const wp = findNextWaypoint(
                ghostFloat,
                def.outsideTile,
                dormRooms,
                true,
                true
              );
              if (wp) stepGhostToward(wp, moveSpeed);
              else stopGhostMotion();
            }
          }
        } else {
          stopGhostMotion();
        }
      }
    }
  }

  // 10. Поимка незапертых бегунов
  if (!isStunned) {
    for (const runner of livingRunners) {
      if (Math.hypot(runner.x - ghost.x, runner.y - ghost.y) <= 28) {
        const survivedSec = Math.max(1, Math.round((now - st.startedAt) / 1000));
        updates[`survivors/${runner.uid}/state`] = 'dead';
        updates[`survivors/${runner.uid}/moving`] = false;
        updates[`survivors/${runner.uid}/vx`] = 0;
        updates[`survivors/${runner.uid}/vy`] = 0;
        updates[`survivorStats/${runner.uid}/survivedSec`] = survivedSec;
        runtime.ghostStats.playersEliminated += 1;
        ghost.hp = Math.min(
          ghost.maxHp,
          ghost.hp + Math.round(ghost.maxHp * hMods.killHealPct)
        );
        grantGhostXpAndSouls(75, 110);
      }
    }
  }

  // 11. Турели, Тесла-вышки (перки: криты, крио, поджог, цепная молния, анти-босс), Ремонт и Боты
  let totalTurretDmg = 0;
  let maxTeslaStunMs = 0;
  const dodgeChance =
    hMods.turretDodgeChance + (activeEventId === 'anomaly_fog' ? 0.15 : 0);

  for (const rm of livingLockedRooms) {
    const def = DORM_ROOMS[rm.index];
    const tiles = rm.tiles ?? {};
    const roomEmpd = now < rm.empUntil;
    const sMods = rm.ownerUid ? survModsMap[rm.ownerUid] : undefined;
    const fireRateMult = getRoomTurretFireRateMult(rm, now, sMods);
    const isRegenSurge = activeEventId === 'regen_surge';

    let repairPctPerSec = 0;
    let roomDealtThisTick = 0;

    for (const [tk, b] of Object.entries(tiles)) {
      if (!b || b.hp <= 0) continue;
      if (b.type === 'repair') {
        const rs = REPAIR_LEVELS[Math.min(REPAIR_LEVELS.length - 1, b.level - 1)];
        repairPctPerSec +=
          rs.value * (sMods?.repairMult ?? 1) * (isRegenSurge ? 1.5 : 1);
      } else if ((b.type === 'turret' || b.type === 'tesla') && !roomEmpd) {
        const [cStr, rStr] = tk.split('_');
        const tp = tileToWorldCenter({ col: Number(cStr), row: Number(rStr) });
        const isTesla = b.type === 'tesla';
        const statList = isTesla ? TESLA_LEVELS : TURRET_LEVELS;
        const ts = statList[Math.min(statList.length - 1, b.level - 1)];
        const effRange = getRoomTurretRange(
          ts.range,
          isTesla,
          activeEventId,
          sMods
        );
        const effInterval = Math.max(
          220,
          Math.round(ts.fireIntervalMs / fireRateMult)
        );
        const dist = Math.hypot(ghost.x - tp.x, ghost.y - tp.y);
        const cdKey = `${rm.index}_${tk}`;
        const last = runtime.turretCd[cdKey] ?? 0;

        if (dist <= effRange && now - last >= effInterval) {
          runtime.turretCd[cdKey] = now;
          if (Math.random() < dodgeChance) {
            continue;
          }

          let shotDmg =
            ts.value * getRoomTurretDamageMult(rm, isTesla, sMods);

          // Крит от перков
          if (sMods && sMods.critChance > 0 && Math.random() < sMods.critChance) {
            shotDmg *= 1.65 + sMods.critDmgBonus;
          }
          // Анти-босс и добивание
          if (sMods && ghost.level >= 6 && sMods.antiBossDmgMult > 1) {
            shotDmg *= sMods.antiBossDmgMult;
          }
          if (
            sMods &&
            sMods.executeLowHpPct > 0 &&
            ghost.hp / Math.max(1, ghost.maxHp) < 0.35
          ) {
            shotDmg *= 1 + sMods.executeLowHpPct;
          }
          // Доп. цепная молния от стихийных перков
          if (
            sMods &&
            sMods.chainLightningChance > 0 &&
            Math.random() < sMods.chainLightningChance
          ) {
            shotDmg *= 1.45;
          }
          // Крио-эффект от перков
          if (sMods && sMods.frostChance > 0 && Math.random() < sMods.frostChance) {
            ghost.slowUntil = Math.max(ghost.slowUntil, now + 1800);
            ghost.slowFactor = Math.max(ghost.slowFactor, 0.25);
          }
          // Поджог от перков
          if (sMods && sMods.burnDpsPct > 0) {
            ghost.burnUntil = Math.max(ghost.burnUntil ?? 0, now + 3000);
            ghost.burnDps = Math.max(
              ghost.burnDps ?? 0,
              Math.round(ghost.maxHp * sMods.burnDpsPct)
            );
          }

          if (isTesla) {
            shotDmg *= 1 - hMods.teslaResistPct;
            const rawStun = 350 + (sMods?.teslaStunBonusMs ?? 0);
            maxTeslaStunMs = Math.max(
              maxTeslaStunMs,
              Math.round(rawStun * (1 - hMods.stunResistPct))
            );
          }

          const finalShot = Math.max(1, Math.round(shotDmg));
          totalTurretDmg += finalShot;
          roomDealtThisTick += finalShot;
        }
      }
    }

    if (roomDealtThisTick > 0 && rm.ownerUid) {
      runtime.survivorTurretDmg[rm.ownerUid] =
        (runtime.survivorTurretDmg[rm.ownerUid] ?? 0) + roomDealtThisTick;
      updates[`survivorStats/${rm.ownerUid}/turretDamage`] =
        runtime.survivorTurretDmg[rm.ownerUid];
    }

    // Ремонт + перки регена + событие «Прилив регенерации»
    const totalDoorRegenPct =
      (repairPctPerSec + (sMods?.doorRegenPct ?? 0) + (isRegenSurge ? 3 : 0));
    const totalBedRegenPct =
      (repairPctPerSec + (sMods?.bedRegenPct ?? 0) + (isRegenSurge ? 3 : 0));

    if (totalDoorRegenPct > 0 && now >= (rm.repairBlockedUntil ?? 0) && !rm.doorBroken) {
      const curHp =
        typeof updates[`dormRooms/${rm.index}/doorHp`] === 'number'
          ? (updates[`dormRooms/${rm.index}/doorHp`] as number)
          : rm.doorHp;
      if (curHp > 0 && curHp < rm.doorMaxHp) {
        updates[`dormRooms/${rm.index}/doorHp`] = Math.min(
          rm.doorMaxHp,
          Math.round(curHp + rm.doorMaxHp * (totalDoorRegenPct / 100) * dt)
        );
      }
    }
    if (totalBedRegenPct > 0) {
      const curBedHp =
        typeof updates[`dormRooms/${rm.index}/bedHp`] === 'number'
          ? (updates[`dormRooms/${rm.index}/bedHp`] as number)
          : rm.bedHp;
      if (curBedHp > 0 && curBedHp < rm.bedMaxHp) {
        updates[`dormRooms/${rm.index}/bedHp`] = Math.min(
          rm.bedMaxHp,
          Math.round(curBedHp + rm.bedMaxHp * (totalBedRegenPct / 100) * dt)
        );
      }
    }

    // Экономика и развитие ИИ-ботов
    if (rm.isBot && rm.ownerUid) {
      const nextG = rm.gold + getRoomGoldPerSec(rm, activeEventId, sMods) * DT_CLAMP(dt);
      const nextE = rm.energy + getRoomEnergyPerSec(rm, activeEventId, sMods) * DT_CLAMP(dt);
      updates[`dormRooms/${rm.index}/gold`] = Math.round(nextG * 10) / 10;
      updates[`dormRooms/${rm.index}/energy`] = Math.round(nextE * 10) / 10;

      const lastAct = runtime.botBuildTimer[rm.index] ?? 0;
      if (now - lastAct >= 2200) {
        runtime.botBuildTimer[rm.index] = now;
        const ghostInBotRoom = isGhostInsideOrInDoorway(ghost.x, ghost.y, rm.index);
        const spendGold = (amt: number) => {
          runtime.botGoldSpent[rm.ownerUid!] =
            (runtime.botGoldSpent[rm.ownerUid!] ?? 0) + amt;
          updates[`survivorStats/${rm.ownerUid}/goldSpent`] =
            runtime.botGoldSpent[rm.ownerUid!];
        };

        if (
          rm.doorBroken &&
          !ghostInBotRoom &&
          now - rm.lastRepairAt >= REPAIR_COOLDOWN_MS &&
          now >= (rm.repairBlockedUntil ?? 0)
        ) {
          updates[`dormRooms/${rm.index}/doorBroken`] = false;
          updates[`dormRooms/${rm.index}/doorBrokenAt`] = 0;
          updates[`dormRooms/${rm.index}/doorHp`] = Math.round(rm.doorMaxHp * 0.4);
          updates[`dormRooms/${rm.index}/lastRepairAt`] = now;
          continue;
        }

        const underAttack =
          ghost.targetRoomIndex === rm.index &&
          (ghost.aiState === 'attacking_door' ||
            ghost.aiState === 'breaching_room');
        const discount = sMods?.costDiscount ?? 0;
        const nextDoor = DOOR_LEVELS[rm.doorLevel];
        const nextBed = BED_LEVELS[rm.bedLevel];
        const bedAllowed =
          Boolean(nextBed) &&
          (!nextBed.reqDoorLevel || rm.doorLevel >= nextBed.reqDoorLevel);
        const dCost = nextDoor
          ? getEffectiveCost(
              nextDoor.goldCost,
              nextDoor.energyCost,
              activeEventId,
              discount
            )
          : null;
        const bCost = nextBed
          ? getEffectiveCost(
              nextBed.goldCost,
              nextBed.energyCost,
              activeEventId,
              discount
            )
          : null;

        if (
          underAttack &&
          !rm.doorBroken &&
          nextDoor &&
          dCost &&
          nextG >= dCost.goldCost &&
          nextE >= dCost.energyCost
        ) {
          const maxD = getDoorMaxHp(nextDoor.level, sMods);
          updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
          updates[`dormRooms/${rm.index}/doorMaxHp`] = maxD;
          updates[`dormRooms/${rm.index}/doorHp`] = maxD;
          updates[`dormRooms/${rm.index}/gold`] = nextG - dCost.goldCost;
          updates[`dormRooms/${rm.index}/energy`] = nextE - dCost.energyCost;
          updates[`survivorStats/${rm.ownerUid}/maxDoorLevel`] = nextDoor.level;
          spendGold(dCost.goldCost);
        } else {
          const emptyTile = def.buildableTiles.find((t) => {
            const b = tiles[tileKey(t.col, t.row)];
            return !b || b.hp <= 0;
          });
          const turrets = countBuildingInRoom(rm, 'turret');
          const consoles = countBuildingInRoom(rm, 'console');
          const repairs = countBuildingInRoom(rm, 'repair');
          const barricades = countBuildingInRoom(rm, 'barricade');
          const t1Cost = getEffectiveCost(
            TURRET_LEVELS[0].goldCost,
            0,
            activeEventId,
            discount
          );

          if (emptyTile && turrets < 2 && nextG >= t1Cost.goldCost) {
            const hp = getBuildingMaxHp('turret', 1, sMods);
            updates[
              `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
            ] = { type: 'turret', level: 1, hp, maxHp: hp };
            updates[`dormRooms/${rm.index}/gold`] = nextG - t1Cost.goldCost;
            spendGold(t1Cost.goldCost);
          } else if (
            bedAllowed &&
            nextBed &&
            bCost &&
            nextG >= bCost.goldCost &&
            nextE >= bCost.energyCost &&
            rm.bedLevel <= rm.doorLevel + 2
          ) {
            const nextBedHp = getBedMaxHp(nextBed.level, sMods);
            updates[`dormRooms/${rm.index}/bedLevel`] = nextBed.level;
            updates[`dormRooms/${rm.index}/bedMaxHp`] = nextBedHp;
            updates[`dormRooms/${rm.index}/bedHp`] = nextBedHp;
            updates[`dormRooms/${rm.index}/gold`] = nextG - bCost.goldCost;
            updates[`dormRooms/${rm.index}/energy`] = nextE - bCost.energyCost;
            updates[`survivorStats/${rm.ownerUid}/maxBedLevel`] = nextBed.level;
            spendGold(bCost.goldCost);
          } else if (
            !rm.doorBroken &&
            nextDoor &&
            dCost &&
            nextG >= dCost.goldCost &&
            nextE >= dCost.energyCost &&
            (nextBed?.reqDoorLevel
              ? rm.doorLevel < nextBed.reqDoorLevel
              : rm.doorLevel < rm.bedLevel)
          ) {
            const maxD = getDoorMaxHp(nextDoor.level, sMods);
            updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
            updates[`dormRooms/${rm.index}/doorMaxHp`] = maxD;
            updates[`dormRooms/${rm.index}/doorHp`] = maxD;
            updates[`dormRooms/${rm.index}/gold`] = nextG - dCost.goldCost;
            updates[`dormRooms/${rm.index}/energy`] = nextE - dCost.energyCost;
            updates[`survivorStats/${rm.ownerUid}/maxDoorLevel`] = nextDoor.level;
            spendGold(dCost.goldCost);
          } else if (
            emptyTile &&
            barricades === 0 &&
            rm.doorLevel >= 2 &&
            nextG >= BARRICADE_LEVELS[0].goldCost
          ) {
            const nearDoorTile = [...def.buildableTiles]
              .filter((t) => {
                const b = tiles[tileKey(t.col, t.row)];
                return !b || b.hp <= 0;
              })
              .sort(
                (a, b) =>
                  Math.hypot(a.col - def.insideTile.col, a.row - def.insideTile.row) -
                  Math.hypot(b.col - def.insideTile.col, b.row - def.insideTile.row)
              )[0];
            if (nearDoorTile) {
              const barCost = getEffectiveCost(
                BARRICADE_LEVELS[0].goldCost,
                0,
                activeEventId,
                discount
              );
              const hp = getBuildingMaxHp('barricade', 1, sMods);
              updates[
                `dormRooms/${rm.index}/tiles/${tileKey(nearDoorTile.col, nearDoorTile.row)}`
              ] = { type: 'barricade', level: 1, hp, maxHp: hp };
              updates[`dormRooms/${rm.index}/gold`] = nextG - barCost.goldCost;
              spendGold(barCost.goldCost);
            }
          } else if (
            emptyTile &&
            consoles === 0 &&
            rm.bedLevel >= 5 &&
            nextG >= CONSOLE_LEVELS[0].goldCost
          ) {
            const cCost = getEffectiveCost(
              CONSOLE_LEVELS[0].goldCost,
              0,
              activeEventId,
              discount
            );
            const hp = getBuildingMaxHp('console', 1, sMods);
            updates[
              `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
            ] = { type: 'console', level: 1, hp, maxHp: hp };
            updates[`dormRooms/${rm.index}/gold`] = nextG - cCost.goldCost;
            spendGold(cCost.goldCost);
          } else if (
            emptyTile &&
            repairs === 0 &&
            rm.doorLevel >= 3 &&
            nextG >= REPAIR_LEVELS[0].goldCost
          ) {
            const rCost = getEffectiveCost(
              REPAIR_LEVELS[0].goldCost,
              0,
              activeEventId,
              discount
            );
            const hp = getBuildingMaxHp('repair', 1, sMods);
            updates[
              `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
            ] = { type: 'repair', level: 1, hp, maxHp: hp };
            updates[`dormRooms/${rm.index}/gold`] = nextG - rCost.goldCost;
            spendGold(rCost.goldCost);
          } else {
            const upgEntry = Object.entries(tiles).find(
              ([, b]) =>
                b && b.hp > 0 && b.type === 'turret' && b.level < TURRET_LEVELS.length
            );
            if (upgEntry && upgEntry[1]) {
              const nextT = TURRET_LEVELS[upgEntry[1].level];
              if (nextT) {
                const uCost = getEffectiveCost(
                  nextT.goldCost,
                  nextT.energyCost,
                  activeEventId,
                  discount
                );
                if (nextG >= uCost.goldCost && nextE >= uCost.energyCost) {
                  const nextHp = getBuildingMaxHp('turret', nextT.level, sMods);
                  updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/level`] =
                    nextT.level;
                  updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/hp`] = nextHp;
                  updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/maxHp`] =
                    nextHp;
                  updates[`dormRooms/${rm.index}/gold`] = nextG - uCost.goldCost;
                  updates[`dormRooms/${rm.index}/energy`] =
                    nextE - uCost.energyCost;
                  spendGold(uCost.goldCost);
                }
              }
            }
          }
        }
      }
    }
  }

  if (totalTurretDmg > 0) {
    const isRevealed = now < (ghost.revealedUntil ?? 0);
    const armorFactor = Math.max(0.35, 1 - hMods.armorPct + (isRevealed ? 0.1 : 0));
    let dmgTaken = totalTurretDmg * hMods.turretDmgTakenMult * armorFactor;
    if (ghost.monsterId === 'phantom') dmgTaken *= 0.82;
    if (isPhaseShift) dmgTaken *= 0.55;
    if (activeEventId === 'hunter_frenzy') dmgTaken *= 1.15;
    ghost.hp = Math.max(0, Math.round(ghost.hp - dmgTaken));
  }

  if (maxTeslaStunMs > 0 && !isPhaseShift) {
    ghost.stunUntil = Math.max(ghost.stunUntil, now + maxTeslaStunMs);
  }

  runtime.ghostStats.finalLevel = ghost.level;
  ghost.stats = { ...runtime.ghostStats };
  updates.ghost = ghost;

  if (ghost.hp <= 0) {
    const totalSec = Math.max(1, Math.round((now - st.startedAt) / 1000));
    updates.phase = 'finished';
    updates.winner = 'survivors';
    updates.winReason = 'monster_slain';
    livingLockedRooms.forEach((rm) => {
      updates[`dormRooms/${rm.index}/survivedSec`] = totalSec;
      if (rm.ownerUid) {
        updates[`survivorStats/${rm.ownerUid}/survivedSec`] = totalSec;
      }
    });
  }

  return updates;
}

function DT_CLAMP(dt: number): number {
  return Math.min(0.5, Math.max(0.05, dt));
}