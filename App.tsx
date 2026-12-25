import React, { useEffect } from 'react';
import { Home, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { Player } from './types';
import { DIFFICULTY_CONFIG } from './constants';
import { useGameStore } from './store/useGameStore';
import { Board } from './components/Board';
import { TacticalSidebar } from './components/TacticalSidebar';
import { TitleMenu } from './components/TitleMenu';
import { MatchEndModal } from './components/MatchEndModal';

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const turnCount = useGameStore((s) => s.turnCount);
  const currentTurn = useGameStore((s) => s.currentTurn);
  const difficulty = useGameStore((s) => s.difficulty);
  const audio = useGameStore((s) => s.audio);
  const turnBanner = useGameStore((s) => s.turnBanner);
  const abilityTargeting = useGameStore((s) => s.abilityTargeting);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const toggleAbilityTargeting = useGameStore((s) => s.toggleAbilityTargeting);
  const cancelAbilityTargeting = useGameStore((s) => s.cancelAbilityTargeting);
  const undoLastMove = useGameStore((s) => s.undoLastMove);
  const endTurn = useGameStore((s) => s.endTurn);

  // Instant keyboard shortcuts: Q ability, Z undo, Esc cancel/deselect, Space end turn
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        if (abilityTargeting) {
          cancelAbilityTargeting();
        } else {
          selectUnit(null);
        }
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        toggleAbilityTargeting();
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        undoLastMove();
      } else if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        endTurn();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    abilityTargeting,
    selectUnit,
    toggleAbilityTargeting,
    cancelAbilityTargeting,
    undoLastMove,
    endTurn,
  ]);

  if (phase === 'TITLE_MENU') {
    return <TitleMenu />;
  }

  return (
    <div className="min-h-screen w-full bg-[#0E131B] text-[#E6ECF5] flex flex-col">
      {/* Clean 1-Row Sticky Tactical HUD Header */}
      <header className="sticky top-0 h-14 px-4 md:px-6 bg-[#121824] border-b border-[#232D3F] flex items-center justify-between gap-4 shrink-0 z-30">
        <span className="font-display text-base md:text-lg font-bold tracking-wide text-white whitespace-nowrap shrink-0">
          Iron &amp; Oak
        </span>

        <div className="flex items-center gap-2 text-xs md:text-sm min-w-0">
          <span className="font-mono font-semibold text-white tabular-nums whitespace-nowrap">
            Tur {turnCount}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span
            className={`font-semibold whitespace-nowrap ${
              currentTurn === Player.HUMAN ? 'text-blue-300' : 'text-rose-300'
            }`}
          >
            {currentTurn === Player.HUMAN ? 'Senin Turun' : 'Düşman Turu'}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-600">
            ·
          </span>
          <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
            {DIFFICULTY_CONFIG[difficulty].label}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={audio.muted ? 'Sesi aç' : 'Sesi kapat'}
            title={audio.muted ? 'Sesi aç' : 'Sesi kapat'}
            className="p-2 rounded-lg border border-[#253147] bg-[#161E2D] hover:bg-[#1E293D] text-slate-200 transition-colors"
          >
            {audio.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            onClick={() => startNewGame()}
            title="Yeni harita ile yeniden başlat"
            className="px-3 py-1.5 rounded-lg border border-[#253147] bg-[#161E2D] hover:bg-[#1E293D] text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <RefreshCw size={14} />
            <span className="hidden sm:inline">Yeniden</span>
          </button>

          <button
            type="button"
            onClick={returnToMenu}
            title="Ana menüye dön"
            className="px-3 py-1.5 rounded-lg border border-[#253147] bg-[#161E2D] hover:bg-[#1E293D] text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Home size={14} />
            <span className="hidden sm:inline">Menü</span>
          </button>
        </div>
      </header>

      {/* Main Arena + Right Tactical Panel */}
      <div className="flex-1 flex flex-col lg:flex-row">
        <main className="relative flex-1 flex items-center justify-center bg-[#0E131B] py-2">
          {turnBanner && (
            <div
              key={turnBanner.text + turnCount}
              className="fixed top-16 left-1/2 z-40 pointer-events-none animate-banner-drop"
            >
              <div
                className={`px-5 py-2 rounded-lg border shadow-lg text-xs md:text-sm font-display font-bold tracking-widest whitespace-nowrap ${
                  turnBanner.side === Player.HUMAN
                    ? 'bg-[#121C30] border-blue-500/60 text-blue-100'
                    : 'bg-[#28131A] border-rose-500/60 text-rose-100'
                }`}
              >
                {turnBanner.text}
              </div>
            </div>
          )}

          <Board />
        </main>

        <TacticalSidebar />
      </div>

      <MatchEndModal />
    </div>
  );
}
