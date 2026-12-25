import { create } from 'zustand';
import {
  AIDifficulty,
  ActionType,
  AudioSettings,
  CombatAnimation,
  DamagePopup,
  GamePhase,
  MatchSummary,
  MoveRecord,
  Player,
  PlayerStats,
  Position,
  ProjectileEffect,
  Tile,
  TileBurstEffect,
  UndoSnapshot,
  Unit,
  UnitType,
} from '../types';
import { DIFFICULTY_CONFIG, MORALE, UNIT_ABILITIES, UNIT_STATS, formatCoord } from '../constants';
import {
  calculateDamage,
  computeKnockback,
  createInitialArmies,
  findBestAttackPosition,
  generateMap,
  getAttackableUnits,
  getCrossAoETiles,
  getDistance,
  getReachableTiles,
  getUnitAt,
  isPositionEqual,
} from '../services/gameEngine';
import { getBestMoveLocal } from '../services/aiLogic';
import { soundEngine } from '../services/soundEngine';

const INITIAL_STATS: PlayerStats = {
  wins: 0,
  losses: 0,
  matchesPlayed: 0,
  totalTurnsPlayed: 0,
  fastestWinTurns: null,
  winStreak: 0,
  bestStreak: 0,
  totalDamageDealt: 0,
};

const INITIAL_AUDIO: AudioSettings = {
  muted: false,
  volume: 0.7,
};

const makeId = () => Math.random().toString(36).slice(2, 10);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const cloneUnits = (units: Unit[]): Unit[] =>
  units.map((u) => ({
    ...u,
    position: { ...u.position },
    abilityCooldown: u.abilityCooldown ?? 0,
    fortifiedTurns: u.fortifiedTurns ?? 0,
  }));

interface GameStoreState {
  hasSavedMatch: boolean;
  units: Unit[];
  tiles: Tile[][];
  currentTurn: Player;
  turnCount: number;
  difficulty: AIDifficulty;
  history: MoveRecord[];
  matchDamageDealt: number;
  stats: PlayerStats;
  audio: AudioSettings;

  phase: GamePhase;
  selectedUnitId: string | null;
  abilityTargeting: boolean;
  hoveredTargetId: string | null;
  activeAiUnitId: string | null;
  isAiThinking: boolean;
  damagePopups: DamagePopup[];
  projectiles: ProjectileEffect[];
  tileBursts: TileBurstEffect[];
  boardShake: boolean;
  combatAnimation: CombatAnimation | null;
  turnBanner: { text: string; side: Player } | null;
  lastMatchSummary: MatchSummary | null;
  undoStack: UndoSnapshot[];
  sessionId: number;

  setDifficulty: (difficulty: AIDifficulty) => void;
  startNewGame: (difficulty?: AIDifficulty) => void;
  resumeSavedGame: () => void;
  returnToMenu: () => void;
  selectUnit: (unitId: string | null) => void;
  toggleAbilityTargeting: () => void;
  cancelAbilityTargeting: () => void;
  setHoveredTarget: (unitId: string | null) => void;
  moveUnitTo: (unitId: string, pos: Position) => boolean;
  commandUnitAttack: (attackerId: string, defenderId: string) => void;
  castUnitAbility: (unitId: string, targetPos: Position) => void;
  undoLastMove: () => void;
  handleTileClick: (pos: Position) => void;
  handleUnitClick: (targetUnit: Unit) => void;
  endTurn: () => void;
  toggleMute: () => void;
  setVolume: (volume: number) => void;
  resetStats: () => void;
}

const createFreshMatch = () => {
  const tiles = generateMap();
  const units = createInitialArmies(tiles);
  return { tiles, units };
};

const STORAGE_KEY = 'iron-and-oak-save-v1';

interface PersistedPayload {
  hasSavedMatch: boolean;
  units: Unit[];
  tiles: Tile[][];
  currentTurn: Player;
  turnCount: number;
  difficulty: AIDifficulty;
  history: MoveRecord[];
  matchDamageDealt: number;
  stats: PlayerStats;
  audio: AudioSettings;
}

const loadSavedPayload = (): Partial<PersistedPayload> | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Support both legacy zustand persist wrapper ({ state: {...} }) and flat format
    const data: Partial<PersistedPayload> = parsed?.state ?? parsed;
    if (data?.audio) {
      soundEngine.configure(data.audio.muted, data.audio.volume);
    }
    if (Array.isArray(data?.units)) {
      data.units = data.units.map((u) => ({
        ...u,
        abilityCooldown: u.abilityCooldown ?? 0,
        fortifiedTurns: u.fortifiedTurns ?? 0,
      }));
    }
    return data;
  } catch {
    return null;
  }
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export const useGameStore = create<GameStoreState>()((set, get) => {
  const scheduleSave = () => {
    if (typeof window === 'undefined') return;
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        const s = get();
        const payload: PersistedPayload = {
          hasSavedMatch: s.hasSavedMatch,
          units: s.units,
          tiles: s.tiles,
          currentTurn: s.currentTurn,
          turnCount: s.turnCount,
          difficulty: s.difficulty,
          history: s.history.slice(0, 60),
          matchDamageDealt: s.matchDamageDealt,
          stats: s.stats,
          audio: s.audio,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore quota / privacy mode errors cleanly
      }
    }, 450);
  };

  const pushHistory = (record: Omit<MoveRecord, 'id' | 'timestamp'>) => {
        set((state) => ({
          history: [
            {
              ...record,
              id: makeId(),
              timestamp: Date.now(),
            },
            ...state.history,
          ].slice(0, 120),
        }));
      };

      const triggerShake = () => {
        // Impact feedback is handled locally on the hit unit to avoid full-board recomposite
      };

      const spawnPopup = (
        position: Position,
        damage: number,
        isCrit: boolean,
        moraleDamage?: number,
        label?: string,
        isHeal = false
      ) => {
        const id = makeId();
        set((state) => ({
          damagePopups: [
            ...state.damagePopups,
            { id, position, damage, moraleDamage, isCrit, isHeal, label },
          ],
        }));
        setTimeout(() => {
          set((state) => ({
            damagePopups: state.damagePopups.filter((p) => p.id !== id),
          }));
        }, 900);
      };

      const spawnProjectile = (
        from: Position,
        to: Position,
        unitType: UnitType,
        owner: Player,
        variant: ProjectileEffect['variant'] = 'NORMAL'
      ) => {
        if (!UNIT_STATS[unitType].isRanged && variant === 'NORMAL') return;
        const id = makeId();
        set((state) => ({
          projectiles: [...state.projectiles, { id, from, to, unitType, owner, variant }],
        }));
        setTimeout(() => {
          set((state) => ({
            projectiles: state.projectiles.filter((p) => p.id !== id),
          }));
        }, 240);
      };

      const spawnTileBursts = (positions: Position[], kind: TileBurstEffect['kind']) => {
        const created = positions.map((position) => ({ id: makeId(), position, kind }));
        const ids = new Set(created.map((c) => c.id));
        set((state) => ({ tileBursts: [...state.tileBursts, ...created] }));
        setTimeout(() => {
          set((state) => ({
            tileBursts: state.tileBursts.filter((b) => !ids.has(b.id)),
          }));
        }, 420);
      };

      const showBanner = (text: string, side: Player, runId: number) => {
        set({ turnBanner: { text, side } });
        setTimeout(() => {
          if (get().sessionId === runId) {
            set({ turnBanner: null });
          }
        }, 1050);
      };

      const checkAndFinalizeWin = (): boolean => {
        const state = get();
        if (state.phase !== 'PLAYING') return true;

        const humans = state.units.filter((u) => u.owner === Player.HUMAN);
        const ai = state.units.filter((u) => u.owner === Player.AI);

        if (humans.length === 0 || ai.length === 0) {
          const winner = ai.length === 0 ? Player.HUMAN : Player.AI;
          const isVictory = winner === Player.HUMAN;
          const nextWins = state.stats.wins + (isVictory ? 1 : 0);
          const nextLosses = state.stats.losses + (isVictory ? 0 : 1);
          const nextStreak = isVictory ? state.stats.winStreak + 1 : 0;
          const nextFastest = isVictory
            ? state.stats.fastestWinTurns === null
              ? state.turnCount
              : Math.min(state.stats.fastestWinTurns, state.turnCount)
            : state.stats.fastestWinTurns;

          soundEngine.playGameEnd(isVictory);

          set({
            phase: isVictory ? 'VICTORY' : 'DEFEAT',
            hasSavedMatch: false,
            isAiThinking: false,
            abilityTargeting: false,
            combatAnimation: null,
            activeAiUnitId: null,
            selectedUnitId: null,
            hoveredTargetId: null,
            undoStack: [],
            lastMatchSummary: {
              winner,
              turns: state.turnCount,
              playerUnitsLeft: humans.length,
              enemyUnitsLeft: ai.length,
              damageDealt: state.matchDamageDealt,
              difficulty: state.difficulty,
            },
            stats: {
              wins: nextWins,
              losses: nextLosses,
              matchesPlayed: state.stats.matchesPlayed + 1,
              totalTurnsPlayed: state.stats.totalTurnsPlayed + state.turnCount,
              fastestWinTurns: nextFastest,
              winStreak: nextStreak,
              bestStreak: Math.max(state.stats.bestStreak, nextStreak),
              totalDamageDealt: state.stats.totalDamageDealt + state.matchDamageDealt,
            },
          });

          scheduleSave();
          return true;
        }

        scheduleSave();
        return false;
      };

      const executeAbilitySequence = async (
        unitId: string,
        targetPos: Position,
        runId: number
      ): Promise<void> => {
        const initial = get();
        if (initial.sessionId !== runId || initial.phase !== 'PLAYING') return;

        const caster = initial.units.find((u) => u.id === unitId);
        if (!caster || caster.hasAttacked || (caster.abilityCooldown ?? 0) > 0) return;

        const ability = UNIT_ABILITIES[caster.type];
        const casterName = UNIT_STATS[caster.type].name;

        set({
          abilityTargeting: false,
          selectedUnitId: null,
          hoveredTargetId: null,
          undoStack: [], // Commit turn actions once ability fires
        });

        // 1. SELF ABILITIES (PHALANX / RALLY)
        if (ability.id === 'PHALANX') {
          soundEngine.playBuff(true);
          spawnTileBursts([caster.position], 'SHIELD');
          spawnPopup(caster.position, 3, false, 0, '+3 SAVUNMA', true);

          set((s) => ({
            units: s.units.map((u) =>
              u.id === caster.id
                ? {
                    ...u,
                    fortifiedTurns: 1,
                    morale: Math.min(MORALE.MAX, u.morale + 20),
                    hasMoved: true,
                    hasAttacked: true,
                    abilityCooldown: ability.cooldown,
                  }
                : u
            ),
          }));

          pushHistory({
            turn: initial.turnCount,
            actor: caster.owner,
            unitType: caster.type,
            unitName: casterName,
            action: 'ABILITY',
            to: caster.position,
            summary: `${casterName}, Mızrak Duvarı kurdu (+3 Savunma, +20 Moral).`,
          });
          return;
        }

        if (ability.id === 'RALLY') {
          soundEngine.playBuff(false);
          const affected = initial.units.filter(
            (u) => u.owner === caster.owner && getDistance(caster.position, u.position) <= 1
          );
          spawnTileBursts(
            affected.map((a) => a.position),
            'HEAL'
          );
          spawnPopup(caster.position, 4, false, 0, 'SAVAŞ NARASI', true);

          set((s) => ({
            units: s.units.map((u) => {
              if (u.id === caster.id) {
                return {
                  ...u,
                  hp: Math.min(u.maxHp, u.hp + 4),
                  morale: Math.min(MORALE.MAX, u.morale + 25),
                  hasMoved: true,
                  hasAttacked: true,
                  abilityCooldown: ability.cooldown,
                };
              }
              if (u.owner === caster.owner && getDistance(caster.position, u.position) <= 1) {
                return { ...u, morale: Math.min(MORALE.MAX, u.morale + 25) };
              }
              return u;
            }),
          }));

          pushHistory({
            turn: initial.turnCount,
            actor: caster.owner,
            unitType: caster.type,
            unitName: casterName,
            action: 'ABILITY',
            to: caster.position,
            summary: `${casterName} Savaş Narası attı (+4 Can, ${affected.length} birliğe +25 Moral).`,
          });
          return;
        }

        // 2. AoE ABILITIES (FIREBALL / VOLLEY)
        if (ability.id === 'FIREBALL' || ability.id === 'VOLLEY') {
          const isFire = ability.id === 'FIREBALL';
          if (isFire) {
            soundEngine.playAttack(UnitType.MAGE);
            spawnProjectile(caster.position, targetPos, caster.type, caster.owner, 'FIREBALL');
          } else {
            soundEngine.playVolley();
            spawnProjectile(caster.position, targetPos, caster.type, caster.owner, 'VOLLEY');
          }

          await wait(200);
          if (get().sessionId !== runId) return;

          const blastTiles = getCrossAoETiles(targetPos);
          if (isFire) {
            soundEngine.playFireball();
            triggerShake();
            spawnTileBursts(blastTiles, 'FIRE');
          } else {
            soundEngine.playImpact(false);
            spawnTileBursts(blastTiles, 'VOLLEY');
          }

          const dmg = isFire ? 5 : 3;
          const moraleDmg = isFire ? 20 : 9;
          const live = get();
          let hitCount = 0;
          let totalDamageDone = 0;
          const removedIds = new Set<string>();

          const updatedUnits = live.units.map((u) => {
            if (u.id === caster.id) {
              return {
                ...u,
                hasMoved: true,
                hasAttacked: true,
                abilityCooldown: ability.cooldown,
              };
            }
            if (u.owner !== caster.owner && blastTiles.some((t) => isPositionEqual(t, u.position))) {
              hitCount++;
              totalDamageDone += dmg;
              const newHp = Math.max(0, u.hp - dmg);
              const newMorale = Math.max(0, u.morale - moraleDmg);
              const dead = newHp <= 0;
              const broken = !dead && newMorale <= 0;
              if (dead || broken) removedIds.add(u.id);
              spawnPopup(
                u.position,
                dmg,
                dead || isFire,
                moraleDmg,
                broken ? 'BOZGUN' : isFire ? 'ALEV' : 'YAĞMUR'
              );
              return { ...u, hp: newHp, morale: newMorale };
            }
            return u;
          });

          set((s) => ({
            units: updatedUnits.filter((u) => !removedIds.has(u.id)),
            matchDamageDealt:
              caster.owner === Player.HUMAN
                ? s.matchDamageDealt + totalDamageDone
                : s.matchDamageDealt,
          }));

          pushHistory({
            turn: live.turnCount,
            actor: caster.owner,
            unitType: caster.type,
            unitName: casterName,
            action: 'ABILITY',
            from: caster.position,
            to: targetPos,
            damage: totalDamageDone,
            summary: `${casterName}, ${formatCoord(targetPos)} noktasına ${ability.name} kullandı (${hitCount} hedef, toplam -${totalDamageDone} Can).`,
          });

          await wait(240);
          if (get().sessionId !== runId) return;
          checkAndFinalizeWin();
          return;
        }

        // 3. TARGETED ENEMY ABILITIES (PIERCE_BOLT / SHOCK_CHARGE / STRIKE)
        const target = getUnitAt(initial.units, targetPos);
        if (!target || target.owner === caster.owner) return;

        set({
          combatAnimation: {
            active: true,
            attackerId: caster.id,
            defenderId: target.id,
            type: caster.type,
          },
        });

        soundEngine.playAttack(caster.type);
        if (ability.id === 'PIERCE_BOLT') {
          spawnProjectile(caster.position, target.position, caster.type, caster.owner, 'PIERCE');
        }

        await wait(200);
        if (get().sessionId !== runId) return;

        const live = get();
        const liveCaster = live.units.find((u) => u.id === caster.id);
        const liveTarget = live.units.find((u) => u.id === target.id);
        if (!liveCaster || !liveTarget) {
          set({ combatAnimation: null });
          return;
        }

        let dmg = 8;
        let moraleDmg = 32;
        let label = 'DELİCİ';
        let finalTargetPos = liveTarget.position;
        let extraSummary = '';

        if (ability.id === 'SHOCK_CHARGE') {
          const kb = computeKnockback(
            liveCaster.position,
            liveTarget.position,
            live.units,
            live.tiles
          );
          dmg = calculateDamage(liveCaster, liveTarget, live.tiles) + 2 + (kb.collided ? 3 : 0);
          moraleDmg = dmg * MORALE.DAMAGE_MULTIPLIER;
          finalTargetPos = kb.knockedPos;
          label = kb.collided ? 'ÇARPIŞMA!' : 'GERİ İTTİ';
          if (kb.collided) {
            spawnTileBursts([liveTarget.position], 'COLLISION');
            extraSummary = ' ve engele çarptırdı (+3 bonus)';
          } else {
            extraSummary = ` ve ${formatCoord(kb.knockedPos)} karesine itti`;
          }
        } else if (ability.id === 'STRIKE') {
          dmg = calculateDamage(liveCaster, liveTarget, live.tiles) + 3;
          moraleDmg = dmg * MORALE.DAMAGE_MULTIPLIER;
          label = 'AĞIR DARBE';
        }

        const newHp = Math.max(0, liveTarget.hp - dmg);
        const newMorale = Math.max(0, liveTarget.morale - moraleDmg);
        const isDead = newHp <= 0;
        const isBroken = !isDead && newMorale <= 0;

        triggerShake();
        if (isBroken) soundEngine.playRout();
        else soundEngine.playImpact(true);

        spawnPopup(finalTargetPos, dmg, true, moraleDmg, isBroken ? 'BOZGUN' : label);

        set((s) => {
          let nextUnits = s.units.map((u) => {
            if (u.id === liveTarget.id) {
              return { ...u, hp: newHp, morale: newMorale, position: finalTargetPos };
            }
            if (u.id === liveCaster.id) {
              return {
                ...u,
                hasMoved: true,
                hasAttacked: true,
                abilityCooldown: ability.cooldown,
              };
            }
            return u;
          });
          if (isDead || isBroken) {
            nextUnits = nextUnits.filter((u) => u.id !== liveTarget.id);
          }
          return {
            units: nextUnits,
            matchDamageDealt:
              liveCaster.owner === Player.HUMAN ? s.matchDamageDealt + dmg : s.matchDamageDealt,
          };
        });

        pushHistory({
          turn: live.turnCount,
          actor: liveCaster.owner,
          unitType: liveCaster.type,
          unitName: casterName,
          action: isDead ? 'ELIMINATE' : isBroken ? 'ROUT' : 'ABILITY',
          from: liveCaster.position,
          to: finalTargetPos,
          targetName: UNIT_STATS[liveTarget.type].name,
          damage: dmg,
          moraleDamage: moraleDmg,
          summary: `${casterName} ${ability.name} ile ${UNIT_STATS[liveTarget.type].name} birliğine -${dmg} Can vurdu${extraSummary}.`,
        });

        await wait(240);
        if (get().sessionId !== runId) return;

        set({ combatAnimation: null });
        checkAndFinalizeWin();
      };

      const performAttackSequence = async (
        attackerId: string,
        defenderId: string,
        runId: number
      ): Promise<void> => {
        const initial = get();
        if (initial.sessionId !== runId || initial.phase !== 'PLAYING') return;

        const attacker = initial.units.find((u) => u.id === attackerId);
        const defender = initial.units.find((u) => u.id === defenderId);
        if (!attacker || !defender) return;

        const dist = getDistance(attacker.position, defender.position);
        if (dist > UNIT_STATS[attacker.type].attackRange) return;

        set({
          combatAnimation: {
            active: true,
            attackerId: attacker.id,
            defenderId: defender.id,
            type: attacker.type,
            isCounter: false,
          },
          abilityTargeting: false,
          hoveredTargetId: null,
          undoStack: [], // Combat commits the turn state
        });

        soundEngine.playAttack(attacker.type);
        spawnProjectile(attacker.position, defender.position, attacker.type, attacker.owner);

        await wait(185);
        if (get().sessionId !== runId) return;

        const afterWindup = get();
        const liveAttacker = afterWindup.units.find((u) => u.id === attackerId);
        const liveDefender = afterWindup.units.find((u) => u.id === defenderId);
        if (!liveAttacker || !liveDefender) {
          set({ combatAnimation: null });
          return;
        }

        const damage = calculateDamage(liveAttacker, liveDefender, afterWindup.tiles);
        const moraleDamage = damage * MORALE.DAMAGE_MULTIPLIER;
        const newHp = Math.max(0, liveDefender.hp - damage);
        const newMorale = Math.max(0, liveDefender.morale - moraleDamage);
        const isDead = newHp <= 0;
        const isBroken = !isDead && newMorale <= 0;
        const isBonus =
          liveAttacker.type === UnitType.PIKEMAN && liveDefender.type === UnitType.CAVALRY;

        if (isDead || isBonus) triggerShake();
        if (isBroken) soundEngine.playRout();
        else soundEngine.playImpact(isDead || isBonus);

        spawnPopup(
          liveDefender.position,
          damage,
          isDead || isBonus,
          moraleDamage,
          isBroken ? 'BOZGUN' : isBonus ? 'KRİTİK' : undefined
        );

        const attackerName = UNIT_STATS[liveAttacker.type].name;
        const defenderName = UNIT_STATS[liveDefender.type].name;

        set((state) => {
          let nextUnits = state.units.map((u) =>
            u.id === defenderId ? { ...u, hp: newHp, morale: newMorale } : u
          );
          if (isDead || isBroken) {
            nextUnits = nextUnits.filter((u) => u.id !== defenderId);
          }
          nextUnits = nextUnits.map((u) =>
            u.id === attackerId ? { ...u, hasAttacked: true, hasMoved: true } : u
          );

          return {
            units: nextUnits,
            selectedUnitId: null,
            matchDamageDealt:
              liveAttacker.owner === Player.HUMAN
                ? state.matchDamageDealt + damage
                : state.matchDamageDealt,
          };
        });

        if (isDead) {
          pushHistory({
            turn: afterWindup.turnCount,
            actor: liveAttacker.owner,
            unitType: liveAttacker.type,
            unitName: attackerName,
            action: 'ELIMINATE',
            from: liveAttacker.position,
            to: liveDefender.position,
            targetName: defenderName,
            damage,
            moraleDamage,
            summary: `${attackerName}, ${defenderName} birliğini yok etti (-${damage} Can).`,
          });
        } else if (isBroken) {
          pushHistory({
            turn: afterWindup.turnCount,
            actor: liveAttacker.owner,
            unitType: liveDefender.type,
            unitName: defenderName,
            action: 'ROUT',
            to: liveDefender.position,
            targetName: attackerName,
            damage,
            moraleDamage,
            summary: `${defenderName} morali çöktü ve savaş alanından kaçtı.`,
          });
        } else {
          pushHistory({
            turn: afterWindup.turnCount,
            actor: liveAttacker.owner,
            unitType: liveAttacker.type,
            unitName: attackerName,
            action: 'ATTACK',
            from: liveAttacker.position,
            to: liveDefender.position,
            targetName: defenderName,
            damage,
            moraleDamage,
            summary: `${attackerName} → ${defenderName} (-${damage} Can, -${moraleDamage} Moral).`,
          });
        }

        await wait(210);
        if (get().sessionId !== runId) return;

        // Counter-attack
        if (!isDead && !isBroken) {
          const preCounter = get();
          const curAttacker = preCounter.units.find((u) => u.id === attackerId);
          const curDefender = preCounter.units.find((u) => u.id === defenderId);

          if (curAttacker && curDefender) {
            const counterDist = getDistance(curDefender.position, curAttacker.position);
            if (counterDist <= UNIT_STATS[curDefender.type].attackRange) {
              set({
                combatAnimation: {
                  active: true,
                  attackerId: curDefender.id,
                  defenderId: curAttacker.id,
                  type: curDefender.type,
                  isCounter: true,
                },
              });

              soundEngine.playAttack(curDefender.type);
              spawnProjectile(
                curDefender.position,
                curAttacker.position,
                curDefender.type,
                curDefender.owner
              );

              await wait(185);
              if (get().sessionId !== runId) return;

              const postCounter = get();
              const latestAttacker = postCounter.units.find((u) => u.id === attackerId);
              const latestDefender = postCounter.units.find((u) => u.id === defenderId);

              if (latestAttacker && latestDefender) {
                const counterDamage = calculateDamage(
                  latestDefender,
                  latestAttacker,
                  postCounter.tiles
                );
                const counterMorale = counterDamage * MORALE.DAMAGE_MULTIPLIER;
                const attNewHp = Math.max(0, latestAttacker.hp - counterDamage);
                const attNewMorale = Math.max(0, latestAttacker.morale - counterMorale);
                const attDead = attNewHp <= 0;
                const attBroken = !attDead && attNewMorale <= 0;

                if (attDead) triggerShake();
                if (attBroken) soundEngine.playRout();
                else soundEngine.playImpact(attDead);

                spawnPopup(
                  latestAttacker.position,
                  counterDamage,
                  attDead,
                  counterMorale,
                  attBroken ? 'BOZGUN' : 'KARŞI'
                );

                set((state) => {
                  let nextUnits = state.units.map((u) =>
                    u.id === attackerId ? { ...u, hp: attNewHp, morale: attNewMorale } : u
                  );
                  if (attDead || attBroken) {
                    nextUnits = nextUnits.filter((u) => u.id !== attackerId);
                  }
                  return {
                    units: nextUnits,
                    matchDamageDealt:
                      latestDefender.owner === Player.HUMAN
                        ? state.matchDamageDealt + counterDamage
                        : state.matchDamageDealt,
                  };
                });

                pushHistory({
                  turn: postCounter.turnCount,
                  actor: latestDefender.owner,
                  unitType: latestDefender.type,
                  unitName: defenderName,
                  action: attDead ? 'ELIMINATE' : attBroken ? 'ROUT' : 'COUNTER',
                  from: latestDefender.position,
                  to: latestAttacker.position,
                  targetName: attackerName,
                  damage: counterDamage,
                  moraleDamage: counterMorale,
                  summary: attDead
                    ? `${defenderName} karşı saldırıyla ${attackerName} birliğini düşürdü (-${counterDamage} Can).`
                    : attBroken
                      ? `${attackerName} karşı saldırı sonrası paniğe kapılıp kaçtı.`
                      : `${defenderName} karşı saldırı yaptı (-${counterDamage} Can).`,
                });

                await wait(195);
                if (get().sessionId !== runId) return;
              }
            }
          }
        }

        set({ combatAnimation: null });
        checkAndFinalizeWin();
      };

      const runAITurn = async (runId: number) => {
        set({ isAiThinking: true });
        await wait(280);
        if (get().sessionId !== runId || get().phase !== 'PLAYING') return;

        const maxActions = DIFFICULTY_CONFIG[get().difficulty].actionsPerTurn;
        const actedUnitIds = new Set<string>();

        for (let step = 0; step < maxActions; step++) {
          const state = get();
          if (state.sessionId !== runId || state.phase !== 'PLAYING') return;

          const aiUnitsRemaining = state.units.filter(
            (u) => u.owner === Player.AI && !actedUnitIds.has(u.id)
          );
          if (aiUnitsRemaining.length === 0) break;

          const action = await getBestMoveLocal(
            { units: state.units, tiles: state.tiles },
            state.difficulty,
            actedUnitIds
          );

          if (get().sessionId !== runId || get().phase !== 'PLAYING') return;
          if (action.type === ActionType.WAIT || action.unitId === 'none') break;

          actedUnitIds.add(action.unitId);
          set({ activeAiUnitId: action.unitId });

          if (action.type === ActionType.ABILITY && action.abilityTargetPos) {
            await executeAbilitySequence(action.unitId, action.abilityTargetPos, runId);
            if (get().sessionId !== runId || get().phase !== 'PLAYING') return;
            await wait(170);
            continue;
          }

          if (
            (action.type === ActionType.MOVE || action.type === ActionType.MOVE_AND_ATTACK) &&
            action.moveTarget
          ) {
            const mover = get().units.find((u) => u.id === action.unitId);
            if (mover) {
              const fromPos = { ...mover.position };
              soundEngine.playMove(mover.type);

              set((s) => ({
                units: s.units.map((u) =>
                  u.id === action.unitId
                    ? { ...u, position: action.moveTarget!, hasMoved: true }
                    : u
                ),
              }));

              pushHistory({
                turn: get().turnCount,
                actor: Player.AI,
                unitType: mover.type,
                unitName: UNIT_STATS[mover.type].name,
                action: 'MOVE',
                from: fromPos,
                to: action.moveTarget,
                summary: `${UNIT_STATS[mover.type].name} ${formatCoord(fromPos)} → ${formatCoord(action.moveTarget)} konumuna ilerledi.`,
              });

              await wait(240);
              if (get().sessionId !== runId || get().phase !== 'PLAYING') return;
            }
          }

          if (
            (action.type === ActionType.ATTACK || action.type === ActionType.MOVE_AND_ATTACK) &&
            action.attackTargetId
          ) {
            await performAttackSequence(action.unitId, action.attackTargetId, runId);
            if (get().sessionId !== runId || get().phase !== 'PLAYING') return;
          }

          await wait(150);
        }

        if (get().sessionId !== runId || get().phase !== 'PLAYING') return;

        // Start Human Turn: recover morale & tick cooldowns/fortify
        set((state) => ({
          units: state.units.map((u) => {
            if (u.owner === Player.HUMAN) {
              const recovery = u.morale < MORALE.MAX ? MORALE.RECOVERY_PER_TURN : 0;
              return {
                ...u,
                morale: Math.min(MORALE.MAX, u.morale + recovery),
                hasMoved: false,
                hasAttacked: false,
                abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1),
                fortifiedTurns: Math.max(0, (u.fortifiedTurns ?? 0) - 1),
              };
            }
            return { ...u, hasMoved: false, hasAttacked: false };
          }),
          currentTurn: Player.HUMAN,
          turnCount: state.turnCount + 1,
          isAiThinking: false,
          activeAiUnitId: null,
          undoStack: [],
        }));

        soundEngine.playTurnChange(true);
        showBanner('SENİN TURUN', Player.HUMAN, runId);
        scheduleSave();
      };

      const saved = loadSavedPayload();
      const initialMatch =
        saved?.tiles && saved?.units && saved.units.length > 0
          ? { tiles: saved.tiles, units: saved.units }
          : createFreshMatch();

      return {
        hasSavedMatch: Boolean(saved?.hasSavedMatch),
        units: initialMatch.units,
        tiles: initialMatch.tiles,
        currentTurn: saved?.currentTurn ?? Player.HUMAN,
        turnCount: saved?.turnCount ?? 1,
        difficulty: saved?.difficulty ?? 'normal',
        history: Array.isArray(saved?.history) ? saved.history : [],
        matchDamageDealt: saved?.matchDamageDealt ?? 0,
        stats: saved?.stats ? { ...INITIAL_STATS, ...saved.stats } : INITIAL_STATS,
        audio: saved?.audio ? { ...INITIAL_AUDIO, ...saved.audio } : INITIAL_AUDIO,

        phase: 'TITLE_MENU',
        selectedUnitId: null,
        abilityTargeting: false,
        hoveredTargetId: null,
        activeAiUnitId: null,
        isAiThinking: false,
        damagePopups: [],
        projectiles: [],
        tileBursts: [],
        boardShake: false,
        combatAnimation: null,
        turnBanner: null,
        lastMatchSummary: null,
        undoStack: [],
        sessionId: 1,

        setDifficulty: (difficulty) => {
          set({ difficulty });
          scheduleSave();
        },

        startNewGame: (requestedDifficulty) => {
          const diff = requestedDifficulty ?? get().difficulty;
          const nextSession = get().sessionId + 1;
          const { tiles, units } = createFreshMatch();

          soundEngine.playTurnChange(true);

          set({
            sessionId: nextSession,
            phase: 'PLAYING',
            hasSavedMatch: true,
            difficulty: diff,
            tiles,
            units,
            currentTurn: Player.HUMAN,
            turnCount: 1,
            selectedUnitId: null,
            abilityTargeting: false,
            hoveredTargetId: null,
            activeAiUnitId: null,
            isAiThinking: false,
            damagePopups: [],
            projectiles: [],
            tileBursts: [],
            boardShake: false,
            combatAnimation: null,
            lastMatchSummary: null,
            matchDamageDealt: 0,
            undoStack: [],
            history: [
              {
                id: makeId(),
                turn: 1,
                actor: Player.HUMAN,
                unitName: 'Komutanlık',
                action: 'TURN',
                summary: `Savaş başladı (${DIFFICULTY_CONFIG[diff].label}). Taşları sürükle, Q ile özel yetenek kullan.`,
                timestamp: Date.now(),
              },
            ],
          });

          showBanner('SENİN TURUN', Player.HUMAN, nextSession);
          scheduleSave();
        },

        resumeSavedGame: () => {
          const state = get();
          if (!state.hasSavedMatch || state.units.length === 0) {
            state.startNewGame();
            return;
          }
          const nextSession = state.sessionId + 1;
          soundEngine.playSelect();

          set({
            sessionId: nextSession,
            phase: 'PLAYING',
            currentTurn: Player.HUMAN,
            isAiThinking: false,
            activeAiUnitId: null,
            combatAnimation: null,
            selectedUnitId: null,
            abilityTargeting: false,
            hoveredTargetId: null,
            undoStack: [],
          });
        },

        returnToMenu: () => {
          const nextSession = get().sessionId + 1;
          soundEngine.playSelect();
          set({
            sessionId: nextSession,
            phase: 'TITLE_MENU',
            isAiThinking: false,
            activeAiUnitId: null,
            combatAnimation: null,
            selectedUnitId: null,
            abilityTargeting: false,
            hoveredTargetId: null,
            turnBanner: null,
            undoStack: [],
          });
        },

        selectUnit: (unitId) => {
          if (unitId && get().selectedUnitId !== unitId) {
            soundEngine.playSelect();
          }
          set({ selectedUnitId: unitId, abilityTargeting: false, hoveredTargetId: null });
        },

        toggleAbilityTargeting: () => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.isAiThinking ||
            state.combatAnimation?.active
          ) {
            return;
          }
          const selected = state.units.find((u) => u.id === state.selectedUnitId);
          if (
            !selected ||
            selected.owner !== Player.HUMAN ||
            selected.hasAttacked ||
            (selected.abilityCooldown ?? 0) > 0
          ) {
            return;
          }

          const ability = UNIT_ABILITIES[selected.type];
          if (ability.targetMode === 'SELF') {
            void executeAbilitySequence(selected.id, selected.position, state.sessionId);
            return;
          }

          soundEngine.playSelect();
          set({ abilityTargeting: !state.abilityTargeting, hoveredTargetId: null });
        },

        cancelAbilityTargeting: () => set({ abilityTargeting: false }),

        setHoveredTarget: (unitId) => {
          if (get().hoveredTargetId !== unitId) {
            set({ hoveredTargetId: unitId });
          }
        },

        castUnitAbility: (unitId, targetPos) => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.isAiThinking ||
            state.combatAnimation?.active
          ) {
            return;
          }
          void executeAbilitySequence(unitId, targetPos, state.sessionId);
        },

        undoLastMove: () => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.isAiThinking ||
            state.combatAnimation?.active ||
            state.undoStack.length === 0
          ) {
            return;
          }
          const last = state.undoStack[state.undoStack.length - 1];
          soundEngine.playSelect();
          set({
            units: last.units,
            history: last.history,
            matchDamageDealt: last.matchDamageDealt,
            undoStack: state.undoStack.slice(0, -1),
            selectedUnitId: null,
            abilityTargeting: false,
            hoveredTargetId: null,
          });
          scheduleSave();
        },

        moveUnitTo: (unitId, pos) => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.combatAnimation?.active ||
            state.isAiThinking
          ) {
            return false;
          }

          const unit = state.units.find((u) => u.id === unitId);
          if (!unit || unit.owner !== Player.HUMAN || unit.hasMoved) return false;

          const reachable = getReachableTiles(unit, state.units, state.tiles);
          if (!reachable.some((p) => isPositionEqual(p, pos))) return false;

          const snapshot: UndoSnapshot = {
            units: cloneUnits(state.units),
            history: state.history,
            matchDamageDealt: state.matchDamageDealt,
          };

          const fromPos = { ...unit.position };
          const movedUnit: Unit = { ...unit, position: pos, hasMoved: true };
          const nextUnits = state.units.map((u) => (u.id === unit.id ? movedUnit : u));

          soundEngine.playMove(unit.type);

          const hasReadyAbility = !movedUnit.hasAttacked && (movedUnit.abilityCooldown ?? 0) === 0;
          const canAttackAfterMove =
            !movedUnit.hasAttacked &&
            (getAttackableUnits(movedUnit, nextUnits).length > 0 || hasReadyAbility);

          set({
            units: nextUnits,
            selectedUnitId: canAttackAfterMove ? movedUnit.id : null,
            abilityTargeting: false,
            hoveredTargetId: null,
            undoStack: [...state.undoStack, snapshot].slice(-10),
          });

          pushHistory({
            turn: state.turnCount,
            actor: Player.HUMAN,
            unitType: unit.type,
            unitName: UNIT_STATS[unit.type].name,
            action: 'MOVE',
            from: fromPos,
            to: pos,
            summary: `${UNIT_STATS[unit.type].name} ${formatCoord(fromPos)} → ${formatCoord(pos)} karesine geçti.`,
          });

          scheduleSave();
          return true;
        },

        commandUnitAttack: (attackerId, defenderId) => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.combatAnimation?.active ||
            state.isAiThinking
          ) {
            return;
          }

          const attacker = state.units.find((u) => u.id === attackerId);
          const defender = state.units.find((u) => u.id === defenderId);
          if (
            !attacker ||
            !defender ||
            attacker.owner !== Player.HUMAN ||
            defender.owner !== Player.AI ||
            attacker.hasAttacked
          ) {
            return;
          }

          const runId = state.sessionId;
          const dist = getDistance(attacker.position, defender.position);

          if (dist <= UNIT_STATS[attacker.type].attackRange) {
            void performAttackSequence(attacker.id, defender.id, runId);
            return;
          }

          if (!attacker.hasMoved) {
            const reachable = getReachableTiles(attacker, state.units, state.tiles);
            const attackPos = findBestAttackPosition(attacker, defender, reachable, state.tiles);
            if (attackPos && !isPositionEqual(attackPos, attacker.position)) {
              const fromPos = { ...attacker.position };
              soundEngine.playMove(attacker.type);

              set((s) => ({
                units: s.units.map((u) =>
                  u.id === attacker.id ? { ...u, position: attackPos, hasMoved: true } : u
                ),
                selectedUnitId: null,
                abilityTargeting: false,
                hoveredTargetId: null,
                undoStack: [],
              }));

              pushHistory({
                turn: state.turnCount,
                actor: Player.HUMAN,
                unitType: attacker.type,
                unitName: UNIT_STATS[attacker.type].name,
                action: 'MOVE',
                from: fromPos,
                to: attackPos,
                summary: `${UNIT_STATS[attacker.type].name} ${formatCoord(fromPos)} → ${formatCoord(attackPos)} hücum etti.`,
              });

              setTimeout(() => {
                if (get().sessionId === runId) {
                  void performAttackSequence(attacker.id, defender.id, runId);
                }
              }, 180);
            }
          }
        },

        handleTileClick: (pos) => {
          const state = get();
          if (!state.selectedUnitId) return;
          if (state.abilityTargeting) {
            state.castUnitAbility(state.selectedUnitId, pos);
            return;
          }
          state.moveUnitTo(state.selectedUnitId, pos);
        },

        handleUnitClick: (targetUnit) => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.combatAnimation?.active ||
            state.isAiThinking
          ) {
            return;
          }

          if (state.abilityTargeting && state.selectedUnitId) {
            state.castUnitAbility(state.selectedUnitId, targetUnit.position);
            return;
          }

          if (targetUnit.owner === Player.HUMAN) {
            if (state.currentTurn === Player.HUMAN) {
              const nextId = state.selectedUnitId === targetUnit.id ? null : targetUnit.id;
              if (nextId) soundEngine.playSelect();
              set({ selectedUnitId: nextId, abilityTargeting: false, hoveredTargetId: null });
            }
            return;
          }

          const selected = state.units.find((u) => u.id === state.selectedUnitId);
          if (
            selected &&
            selected.owner === Player.HUMAN &&
            state.currentTurn === Player.HUMAN &&
            !selected.hasAttacked
          ) {
            const reachable = selected.hasMoved
              ? []
              : getReachableTiles(selected, state.units, state.tiles);
            const attackPos = findBestAttackPosition(selected, targetUnit, reachable, state.tiles);
            if (attackPos) {
              state.commandUnitAttack(selected.id, targetUnit.id);
              return;
            }
          }

          soundEngine.playSelect();
          set({ selectedUnitId: targetUnit.id, abilityTargeting: false, hoveredTargetId: null });
        },

        endTurn: () => {
          const state = get();
          if (
            state.phase !== 'PLAYING' ||
            state.currentTurn !== Player.HUMAN ||
            state.isAiThinking ||
            state.combatAnimation?.active
          ) {
            return;
          }

          const runId = state.sessionId;

          set((s) => ({
            units: s.units.map((u) => {
              if (u.owner === Player.AI) {
                const recovery = u.morale < MORALE.MAX ? MORALE.RECOVERY_PER_TURN : 0;
                return {
                  ...u,
                  morale: Math.min(MORALE.MAX, u.morale + recovery),
                  hasMoved: false,
                  hasAttacked: false,
                  abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1),
                  fortifiedTurns: Math.max(0, (u.fortifiedTurns ?? 0) - 1),
                };
              }
              return { ...u, hasMoved: false, hasAttacked: false };
            }),
            currentTurn: Player.AI,
            selectedUnitId: null,
            abilityTargeting: false,
            hoveredTargetId: null,
            undoStack: [],
          }));

          soundEngine.playTurnChange(false);
          showBanner('DÜŞMAN TURU', Player.AI, runId);
          scheduleSave();
          void runAITurn(runId);
        },

        toggleMute: () => {
          const nextMuted = !get().audio.muted;
          const vol = get().audio.volume;
          soundEngine.configure(nextMuted, vol);
          set({ audio: { muted: nextMuted, volume: vol } });
          if (!nextMuted) soundEngine.playSelect();
          scheduleSave();
        },

        setVolume: (volume) => {
          const clamped = Math.max(0, Math.min(1, volume));
          const muted = clamped <= 0.01;
          soundEngine.configure(muted, clamped);
          set({ audio: { muted, volume: clamped } });
          scheduleSave();
        },

        resetStats: () => {
          set({ stats: INITIAL_STATS });
          scheduleSave();
        },
      };
});
