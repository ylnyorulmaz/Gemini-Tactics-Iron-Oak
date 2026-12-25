import React, { useMemo, useState } from 'react';
import { ArrowRight, Flag, Shield, Sparkles, Swords, Undo2, X } from 'lucide-react';
import { MoveActionKind, Player } from '../types';
import { MORALE, TERRAIN_BONUSES, UNIT_ABILITIES, UNIT_STATS, formatCoord } from '../constants';
import { useGameStore } from '../store/useGameStore';
import {
  findBestAttackPosition,
  getReachableTiles,
  previewCombat,
} from '../services/gameEngine';
import { UnitIcon } from './UnitIcon';

type LogFilter = 'all' | 'combat' | 'move';

const isCombatAction = (action: MoveActionKind) =>
  action === 'ATTACK' ||
  action === 'ABILITY' ||
  action === 'COUNTER' ||
  action === 'ELIMINATE' ||
  action === 'ROUT';

export const TacticalSidebar: React.FC = () => {
  const units = useGameStore((s) => s.units);
  const tiles = useGameStore((s) => s.tiles);
  const currentTurn = useGameStore((s) => s.currentTurn);
  const selectedUnitId = useGameStore((s) => s.selectedUnitId);
  const hoveredTargetId = useGameStore((s) => s.hoveredTargetId);
  const abilityTargeting = useGameStore((s) => s.abilityTargeting);
  const undoStack = useGameStore((s) => s.undoStack);
  const history = useGameStore((s) => s.history);
  const isAiThinking = useGameStore((s) => s.isAiThinking);
  const combatAnimation = useGameStore((s) => s.combatAnimation);
  const toggleAbilityTargeting = useGameStore((s) => s.toggleAbilityTargeting);
  const cancelAbilityTargeting = useGameStore((s) => s.cancelAbilityTargeting);
  const undoLastMove = useGameStore((s) => s.undoLastMove);
  const endTurn = useGameStore((s) => s.endTurn);

  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) ?? null,
    [units, selectedUnitId]
  );

  const hoveredTarget = useMemo(
    () => units.find((u) => u.id === hoveredTargetId) ?? null,
    [units, hoveredTargetId]
  );

  const combatForecast = useMemo(() => {
    if (
      !selectedUnit ||
      !hoveredTarget ||
      selectedUnit.owner !== Player.HUMAN ||
      hoveredTarget.owner !== Player.AI
    ) {
      return null;
    }
    const reachable = selectedUnit.hasMoved
      ? []
      : getReachableTiles(selectedUnit, units, tiles);
    const attackPos = findBestAttackPosition(selectedUnit, hoveredTarget, reachable, tiles);
    if (!attackPos) return null;
    return {
      ...previewCombat(selectedUnit, hoveredTarget, tiles, attackPos),
      attackPos,
    };
  }, [selectedUnit, hoveredTarget, units, tiles]);

  const humanUnits = useMemo(() => units.filter((u) => u.owner === Player.HUMAN), [units]);
  const aiUnits = useMemo(() => units.filter((u) => u.owner === Player.AI), [units]);
  const readyHumanCount = useMemo(
    () => humanUnits.filter((u) => !(u.hasMoved && u.hasAttacked)).length,
    [humanUnits]
  );

  const filteredHistory = useMemo(() => {
    if (logFilter === 'combat') return history.filter((h) => isCombatAction(h.action));
    if (logFilter === 'move') return history.filter((h) => h.action === 'MOVE');
    return history;
  }, [history, logFilter]);

  const selectedTerrain = selectedUnit
    ? TERRAIN_BONUSES[tiles[selectedUnit.position.y][selectedUnit.position.x].terrain]
    : null;

  const selectedAbility = selectedUnit ? UNIT_ABILITIES[selectedUnit.type] : null;
  const abilityCooldown = selectedUnit ? (selectedUnit.abilityCooldown ?? 0) : 0;
  const isFortified = selectedUnit ? (selectedUnit.fortifiedTurns ?? 0) > 0 : false;
  const canCastSelectedAbility =
    Boolean(selectedUnit) &&
    selectedUnit!.owner === Player.HUMAN &&
    currentTurn === Player.HUMAN &&
    !selectedUnit!.hasAttacked &&
    abilityCooldown === 0 &&
    !isAiThinking &&
    !combatAnimation?.active;

  return (
    <aside className="w-full lg:w-[368px] lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] bg-[#121824] border-t lg:border-t-0 lg:border-l border-[#232D3F] flex flex-col shrink-0">
      {/* Top Panel: Combat Preview or Selected Unit or Army Overview */}
      <div className="p-4 md:p-5 border-b border-[#232D3F]">
        {combatForecast && selectedUnit && hoveredTarget ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-amber-300 font-medium">
              <span className="flex items-center gap-1.5">
                <Swords size={14} />
                Saldırı Önizlemesi
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {formatCoord(combatForecast.attackPos)} → {formatCoord(hoveredTarget.position)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-md bg-blue-600/25 border border-blue-500/40 flex items-center justify-center text-blue-300 shrink-0">
                  <UnitIcon type={selectedUnit.type} size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {UNIT_STATS[selectedUnit.type].name}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-400">
                    Can {selectedUnit.hp}/{selectedUnit.maxHp}
                  </p>
                </div>
              </div>

              <ArrowRight size={15} className="text-slate-500 shrink-0" />

              <div className="flex items-center gap-2 min-w-0 text-right">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {UNIT_STATS[hoveredTarget.type].name}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-400">
                    Can {hoveredTarget.hp}/{hoveredTarget.maxHp}
                  </p>
                </div>
                <div className="w-8 h-8 rounded-md bg-red-600/25 border border-red-500/40 flex items-center justify-center text-red-300 shrink-0">
                  <UnitIcon type={hoveredTarget.type} size={16} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1F293B] text-xs">
              <div>
                <p className="text-slate-400">Verilecek Hasar</p>
                <p className="text-base font-mono font-semibold text-emerald-400 tabular-nums">
                  -{combatForecast.attackerDamage} Can
                  <span className="text-xs text-slate-400 font-normal ml-1.5">
                    (-{combatForecast.attackerMoraleDamage} Moral)
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-400">Karşı Saldırı</p>
                <p
                  className={`text-base font-mono font-semibold tabular-nums ${
                    combatForecast.defenderCanCounter ? 'text-rose-400' : 'text-slate-300'
                  }`}
                >
                  {combatForecast.defenderCanCounter ? `-${combatForecast.counterDamage} Can` : 'Yok'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
              {combatForecast.willKill && (
                <span className="text-emerald-400 font-semibold">Hedefi yok eder</span>
              )}
              {combatForecast.willRout && (
                <span className="text-amber-300 font-semibold">Morali kırar (Bozgun)</span>
              )}
              {combatForecast.isBonusMatchup && (
                <span className="text-amber-300">Anti-Süvari bonusu (+5)</span>
              )}
              {combatForecast.isPenalizedMatchup && (
                <span className="text-rose-300">Mızrakçı savunması (%50 azalış)</span>
              )}
              {combatForecast.defenderTerrainBonus > 0 && (
                <span>Arazi savunması: +{combatForecast.defenderTerrainBonus}</span>
              )}
              {combatForecast.defenderFortifyBonus > 0 && (
                <span className="text-cyan-300">
                  Mızrak Duvarı: +{combatForecast.defenderFortifyBonus}
                </span>
              )}
            </div>
          </div>
        ) : selectedUnit && selectedTerrain && selectedAbility ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                    selectedUnit.owner === Player.HUMAN
                      ? 'bg-blue-600/20 border-blue-500/45 text-blue-300'
                      : 'bg-red-600/20 border-red-500/45 text-red-300'
                  }`}
                >
                  <UnitIcon type={selectedUnit.type} size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-white leading-tight truncate">
                      {UNIT_STATS[selectedUnit.type].name}
                    </h2>
                    {isFortified && (
                      <span className="text-[11px] font-medium text-cyan-300 whitespace-nowrap">
                        Siper +3
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <span>
                      {selectedUnit.owner === Player.HUMAN ? 'Senin Birliğin' : 'Düşman Birliği'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatCoord(selectedUnit.position)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedTerrain.label}</span>
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-base font-mono font-semibold text-white tabular-nums">
                  {selectedUnit.hp}
                  <span className="text-xs text-slate-400 font-normal">/{selectedUnit.maxHp}</span>
                </div>
                <div
                  className={`text-xs font-mono tabular-nums ${
                    selectedUnit.morale <= MORALE.PANIC_THRESHOLD
                      ? 'text-amber-400 font-semibold'
                      : 'text-sky-300'
                  }`}
                >
                  Moral {Math.floor(selectedUnit.morale)}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#1F293B] text-center">
              <div>
                <p className="text-[11px] text-slate-400">Saldırı</p>
                <p className="text-sm font-mono font-semibold text-white tabular-nums mt-0.5">
                  {UNIT_STATS[selectedUnit.type].damage}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Menzil</p>
                <p className="text-sm font-mono font-semibold text-white tabular-nums mt-0.5">
                  {UNIT_STATS[selectedUnit.type].attackRange}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Hareket</p>
                <p className="text-sm font-mono font-semibold text-white tabular-nums mt-0.5">
                  {UNIT_STATS[selectedUnit.type].moveRange}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Savunma</p>
                <p className="text-sm font-mono font-semibold text-emerald-300 tabular-nums mt-0.5">
                  +{selectedTerrain.defense + (isFortified ? 3 : 0)}
                </p>
              </div>
            </div>

            {/* Signature Unit Ability Box */}
            <div className="p-3 rounded-lg bg-[#0E1420] border border-[#243047] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <Sparkles size={13} />
                  {selectedAbility.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {abilityCooldown > 0
                    ? `${abilityCooldown} tur bekleme`
                    : selectedUnit.hasAttacked
                      ? 'Aksiyon harcandı'
                      : `Hazır · ${selectedAbility.cooldown}t`}
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedAbility.shortDesc}
              </p>

              {selectedUnit.owner === Player.HUMAN && (
                <div className="pt-1 flex items-center justify-between gap-2">
                  {abilityTargeting ? (
                    <button
                      type="button"
                      onClick={cancelAbilityTargeting}
                      className="w-full py-1.5 px-3 rounded-md bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/45 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <X size={13} />
                      <span>Hedeflemeyi İptal Et (Esc)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canCastSelectedAbility}
                      onClick={toggleAbilityTargeting}
                      className="w-full py-1.5 px-3 rounded-md bg-amber-600/20 hover:bg-amber-600/35 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-500/45 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Sparkles size={13} />
                      <span>
                        {selectedAbility.targetMode === 'SELF'
                          ? `${selectedAbility.name} Uygula (Q)`
                          : `${selectedAbility.name} Hedefle (Q)`}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Ordu Durumu</h2>
              <span className="text-xs text-slate-400">Taşı sürükle veya tıkla</span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <p className="text-xs text-blue-300 font-medium">Senin Ordun</p>
                <p className="text-xl font-mono font-semibold text-white tabular-nums mt-0.5">
                  {humanUnits.length}
                  <span className="text-xs text-slate-500 font-normal"> / 10 birlik</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-rose-300 font-medium">Rakip Ordu</p>
                <p className="text-xl font-mono font-semibold text-white tabular-nums mt-0.5">
                  {aiUnits.length}
                  <span className="text-xs text-slate-500 font-normal"> / 10 birlik</span>
                </p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#1F293B] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <Shield size={13} className="text-slate-500 shrink-0" />
              <span>Köy +3</span>
              <span aria-hidden="true">·</span>
              <span>Orman +2</span>
              <span aria-hidden="true">·</span>
              <span>Tepe +1</span>
            </div>
          </div>
        )}
      </div>

      {/* Middle Panel: Structured Move History */}
      <div className="flex-1 min-h-[140px] flex flex-col overflow-hidden">
        <div className="px-4 md:px-5 py-3 flex items-center justify-between gap-2 border-b border-[#1D2638]">
          <h3 className="text-xs font-semibold text-slate-300">Hamle Geçmişi</h3>

          <div className="flex items-center gap-1 p-0.5 bg-[#0E131B] rounded-md border border-[#232D3F]">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'combat', label: 'Savaş' },
                { id: 'move', label: 'Hareket' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLogFilter(tab.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                  logFilter === tab.id
                    ? 'bg-[#222D42] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 max-h-[260px] lg:max-h-none overflow-y-auto px-4 md:px-5 py-2 divide-y divide-[#1A2232]">
          {filteredHistory.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Bu filtrede kayıt bulunmuyor.</p>
          ) : (
            filteredHistory.map((item) => {
              const isHumanActor = item.actor === Player.HUMAN;
              return (
                <div key={item.id} className="py-2.5 text-xs leading-relaxed">
                  <div className="flex items-center justify-between gap-2 mb-0.5 text-[11px]">
                    <span
                      className={`font-medium ${
                        item.action === 'TURN'
                          ? 'text-amber-300'
                          : item.action === 'ABILITY'
                            ? 'text-amber-200'
                            : isHumanActor
                              ? 'text-blue-300'
                              : 'text-rose-300'
                      }`}
                    >
                      {item.action === 'TURN'
                        ? 'Savaş Kaydı'
                        : isHumanActor
                          ? `Sen · ${item.unitName}`
                          : `Rakip · ${item.unitName}`}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">Tur {item.turn}</span>
                  </div>
                  <p className="text-slate-300">{item.summary}</p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Primary Action */}
      <div className="p-4 md:p-5 border-t border-[#232D3F] bg-[#0F1520]">
        {currentTurn === Player.HUMAN ? (
          <div className="flex items-center gap-2">
            {undoStack.length > 0 && (
              <button
                type="button"
                disabled={Boolean(combatAnimation?.active) || isAiThinking}
                onClick={undoLastMove}
                title="Son hareketi geri al (Z)"
                className="py-3 px-3 rounded-lg border border-[#2A374F] bg-[#161F2E] hover:bg-[#1E2A3F] disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 size={15} />
                <span>Geri Al</span>
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(combatAnimation?.active) || isAiThinking}
              onClick={endTurn}
              className="flex-1 py-3 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap"
            >
              <Flag size={16} />
              <span>Turu Bitir</span>
              {readyHumanCount > 0 && (
                <span className="text-xs font-mono text-amber-100/90 tabular-nums">
                  ({readyHumanCount} hazır)
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="w-full py-3 px-4 rounded-lg bg-[#182132] border border-[#28344B] text-slate-300 font-medium text-sm flex items-center justify-center gap-2 whitespace-nowrap">
            <span>Rakip komutan hamle yapıyor...</span>
          </div>
        )}
      </div>
    </aside>
  );
};
