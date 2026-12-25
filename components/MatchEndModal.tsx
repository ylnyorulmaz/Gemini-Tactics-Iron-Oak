import React from 'react';
import { Home, RefreshCw, Trophy } from 'lucide-react';
import { Player } from '../types';
import { DIFFICULTY_CONFIG } from '../constants';
import { useGameStore } from '../store/useGameStore';

export const MatchEndModal: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const summary = useGameStore((s) => s.lastMatchSummary);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const returnToMenu = useGameStore((s) => s.returnToMenu);

  if ((phase !== 'VICTORY' && phase !== 'DEFEAT') || !summary) return null;

  const isVictory = summary.winner === Player.HUMAN;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#121824] border border-[#2B374E] rounded-xl p-6 md:p-8 shadow-2xl space-y-6 animate-modal-in">
        <div className="text-center space-y-2">
          <div
            className={`w-12 h-12 mx-auto rounded-lg border flex items-center justify-center ${
              isVictory
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-400'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-400'
            }`}
          >
            <Trophy size={24} />
          </div>
          <h2 className="font-display text-3xl font-bold text-white">
            {isVictory ? 'Zafer' : 'Yenilgi'}
          </h2>
          <p className="text-sm text-slate-300">
            {isVictory
              ? 'Rakip ordu tamamen dağıtıldı ve savaş alanı kontrol altına alındı.'
              : 'Ordunun direnci kırıldı. Yeni bir stratejiyle tekrar dene.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#1F293B] text-center">
          <div>
            <p className="text-xs text-slate-400">Toplam Tur</p>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-0.5">
              {summary.turns}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Kalan Birlik</p>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-0.5">
              {summary.playerUnitsLeft} / 10
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Verilen Hasar</p>
            <p className="text-lg font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
              {summary.damageDealt}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Zorluk</p>
            <p className="text-lg font-semibold text-white mt-0.5">
              {DIFFICULTY_CONFIG[summary.difficulty].label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => startNewGame()}
            className="flex-1 py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <RefreshCw size={15} />
            <span>Tekrar Oyna</span>
          </button>
          <button
            type="button"
            onClick={returnToMenu}
            className="py-2.5 px-4 rounded-lg border border-[#2C3A52] bg-[#161F2E] hover:bg-[#1E2A3E] text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Home size={15} />
            <span>Menü</span>
          </button>
        </div>
      </div>
    </div>
  );
};
