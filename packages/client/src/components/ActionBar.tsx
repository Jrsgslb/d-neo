// ---------------------------------------------------------------------------
// ActionBar: Play phase action buttons
// ---------------------------------------------------------------------------

import { useCallback, useMemo } from 'react';
import { useGameStore } from '../store/game-store';
import { identifyHand, canBeat, aiPlay } from '@ddz/shared';
import type { Card } from '@ddz/shared';

interface ActionBarProps {
  isMyTurn: boolean;
  isFreePlay: boolean;
  onPlay: (cardIds: number[]) => void;
  onPass: () => void;
}

export default function ActionBar({
  isMyTurn,
  isFreePlay,
  onPlay,
  onPass,
}: ActionBarProps) {
  const myCards = useGameStore((s) => s.myCards);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const lastPlay = useGameStore((s) => s.lastPlay);
  const setSelectedCardIds = useGameStore((s) => s.setSelectedCardIds);

  // Check if current selection is a valid play
  const isValidSelection = useMemo(() => {
    if (selectedCardIds.size === 0) return false;
    const selectedCards = myCards.filter((c) => selectedCardIds.has(c.id));
    const hand = identifyHand(selectedCards);
    if (!hand || hand.type === 'PASS') return false;

    if (isFreePlay) return true;
    if (!lastPlay) return true;
    return canBeat(hand, lastPlay);
  }, [selectedCardIds, myCards, lastPlay, isFreePlay]);

  // Hint: use AI to suggest a play
  const handleHint = useCallback(() => {
    const effectiveLastPlay = isFreePlay ? null : lastPlay;
    const suggested = aiPlay(myCards, effectiveLastPlay);
    if (suggested.length > 0) {
      setSelectedCardIds(new Set(suggested.map((c) => c.id)));
    }
  }, [myCards, lastPlay, isFreePlay, setSelectedCardIds]);

  const handlePlay = useCallback(() => {
    if (!isValidSelection) return;
    const ids = Array.from(selectedCardIds);
    onPlay(ids);
  }, [selectedCardIds, isValidSelection, onPlay]);

  if (!isMyTurn) {
    return null;
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--spacing-md)',
        padding: 'var(--spacing-sm) var(--spacing-lg)',
        backgroundColor: 'rgba(45, 32, 23, 0.85)',
        borderRadius: 'var(--radius-lg)',
        backdropFilter: 'blur(8px)',
      }}
    >
      {/* Pass button */}
      <button
        className="btn-blue"
        onClick={onPass}
        disabled={isFreePlay}
      >
        不出
      </button>

      {/* Hint button */}
      <button
        className="btn-secondary"
        onClick={handleHint}
      >
        提示
      </button>

      {/* Play button */}
      <button
        className="btn-gold"
        onClick={handlePlay}
        disabled={!isValidSelection}
        style={{
          minWidth: 80,
        }}
      >
        出牌
      </button>
    </div>
  );
}
