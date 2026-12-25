import React from 'react';
import { Play, RotateCcw, Shield, Swords, Volume2, VolumeX } from 'lucide-react';
import { AIDifficulty, Player, UnitType } from '../types';
import { DIFFICULTY_CONFIG, UNIT_ABILITIES, UNIT_STATS } from '../constants';
import { useGameStore } from '../store/useGameStore';
import { UnitIcon } from './UnitIcon';

const ROSTER_OVERVIEW: { type: UnitType; count: number }[] = [
  { type: UnitType.HEAVY_INFANTRY, count: 2 },
  { type: UnitType.CROSSBOW, count: 2 },
  { type: UnitType.CAVALRY, count: 2 },
  { type: UnitType.PIKEMAN, count: 2 },
  { type: UnitType.MAGE, count: 1 },
  { type: UnitType.ARCHER, count: 1 },
];

export const TitleMenu: React.FC = () => {
  const difficulty = useGameStore((s) => s.difficulty);
  const hasSavedMatch = useGameStore((s) => s.hasSavedMatch);
  const turnCount = useGameStore((s) => s.turnCount);
  const units = useGameStore((s) => s.units);
  const stats = useGameStore((s) => s.stats);
  const audio = useGameStore((s) => s.audio);
  const setDifficulty = useGameStore((s) => s.setDifficulty);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const resumeSavedGame = useGameStore((s) => s.resumeSavedGame);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const resetStats = useGameStore((s) => s.resetStats);

  const savedHumanCount = units.filter((u) => u.owner === Player.HUMAN).length;
  const savedAiCount = units.filter((u) => u.owner === Player.AI).length;

  return (
    <div className="min-h-screen w-full bg-[#0E131B] text-[#E6ECF5] flex flex-col">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-[#1E2738]">
        <span className="font-display text-lg font-bold tracking-wide text-white whitespace-nowrap shrink-0">
          Iron &amp; Oak
        </span>

        <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
          <span>8x8 Taktik Tahtası</span>
          <span aria-hidden="true">·</span>
          <span>%100 Çevrimdışı</span>
          <span aria-hidden="true">·</span>
          <span>Yerel Kayıt</span>
        </div>

        <button
          type="button"
          onClick={toggleMute}
          className="px-3.5 py-2 rounded-lg border border-[#273349] bg-[#141B28] hover:bg-[#1B2435] text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          {audio.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          <span>{audio.muted ? 'Ses Kapalı' : 'Ses Açık'}</span>
        </button>
      </header>

      {/* Main 2-Column Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left Column: Core Setup & Launch */}
        <section className="lg:col-span-7 space-y-8 animate-modal-in">
          <div className="space-y-4">
            <p className="text-xs font-medium text-amber-400">Sıra Tabanlı Ortaçağ Stratejisi</p>
            <h1 className="font-display text-4xl md:text-5xl font-bold text-white leading-[1.12] [text-wrap:balance]">
              Araziyi oku, hattı tut, düşman ordusunu dağıt.
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed max-w-xl">
              Taşları satranç gibi sürükleyerek yönet, her birimin özel yeteneğini (Ateş Topu, Şok
              Hücumu, Mızrak Duvarı, Delici Atış) zamanında kullan. Tamamen tarayıcında ve
              çevrimdışı çalışır.
            </p>
          </div>

          {/* Difficulty Selector */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between max-w-md">
              <span className="text-xs font-semibold text-slate-300">Rakip Zorluğu</span>
              <span className="text-xs text-slate-400">{DIFFICULTY_CONFIG[difficulty].label}</span>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#141B28] border border-[#253044] rounded-lg">
              {(['easy', 'normal', 'hard'] as AIDifficulty[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    difficulty === level
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {DIFFICULTY_CONFIG[level].label}
                </button>
              ))}
            </div>

            <p className="text-xs text-slate-400">{DIFFICULTY_CONFIG[difficulty].description}</p>
          </div>

          {/* Primary & Resume CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => startNewGame(difficulty)}
              className="px-6 py-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <Swords size={17} />
              <span>Yeni Savaş Başlat</span>
            </button>

            {hasSavedMatch && savedHumanCount > 0 && savedAiCount > 0 && (
              <button
                type="button"
                onClick={resumeSavedGame}
                className="px-5 py-3 rounded-lg border border-[#2C3A52] bg-[#151D2B] hover:bg-[#1D283B] text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play size={15} />
                <span>Savaşa Devam Et</span>
              </button>
            )}
          </div>

          {hasSavedMatch && savedHumanCount > 0 && savedAiCount > 0 && (
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              Kayıtlı maç · Tur {turnCount} · Senin ordun {savedHumanCount} · Rakip {savedAiCount}
            </p>
          )}

          {/* Career Local Stats */}
          <div className="pt-6 border-t border-[#1E2738]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-slate-300">Kayıtlı Savaş İstatistikleri</h2>
              {stats.matchesPlayed > 0 && (
                <button
                  type="button"
                  onClick={resetStats}
                  className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                >
                  <RotateCcw size={12} />
                  <span>Sıfırla</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div>
                <p className="text-xs text-slate-400">Galibiyet</p>
                <p className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                  {stats.wins}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Mağlubiyet</p>
                <p className="text-2xl font-mono font-semibold text-rose-400 tabular-nums mt-0.5">
                  {stats.losses}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">En İyi Seri</p>
                <p className="text-2xl font-mono font-semibold text-white tabular-nums mt-0.5">
                  {stats.bestStreak}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">En Hızlı Zafer</p>
                <p className="text-2xl font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
                  {stats.fastestWinTurns !== null ? `${stats.fastestWinTurns} tur` : '—'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Army Composition & Tactical Rules */}
        <aside className="lg:col-span-5 bg-[#121824] border border-[#232D3F] rounded-xl p-6 space-y-5 animate-modal-in">
          <div className="flex items-center justify-between pb-3 border-b border-[#1F293B]">
            <h2 className="text-sm font-semibold text-white">Ordu Kompozisyonu</h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">10 Birlik / Taraf</span>
          </div>

          <div className="divide-y divide-[#1B2435]">
            {ROSTER_OVERVIEW.map(({ type, count }) => {
              const info = UNIT_STATS[type];
              const ability = UNIT_ABILITIES[type];
              return (
                <div key={type} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#1A2438] border border-[#2B3A55] flex items-center justify-center text-blue-300 shrink-0">
                    <UnitIcon type={type} size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {count}× {info.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {info.damage} ATK · {info.attackRange} MNZ · {info.moveRange} HRK
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      <span className="text-amber-300/90 font-medium">{ability.name}:</span>{' '}
                      {ability.shortDesc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#1F293B] space-y-1.5 text-xs text-slate-400">
            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Shield size={14} className="text-amber-400" />
              <span>Kontroller ve Kurallar</span>
            </div>
            <p className="leading-relaxed">
              Taşları sürükleyip bırak veya tıkla. <span className="text-slate-200 font-mono">Q</span>{' '}
              ile özel yetenek aç, <span className="text-slate-200 font-mono">Z</span> ile son hareketi
              geri al. Köy (+3), Orman (+2) ve Tepe (+1) savunma sağlar.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
};
