// ---------------------------------------------------------------------------
// HandArea: Player's hand display with overlapping card fan + deal animation
// ---------------------------------------------------------------------------

import { useRef, useEffect, useState, useCallback } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Card as CardType } from '@ddz/shared';
import Card from './Card';
import { useGameStore } from '../store/game-store';

interface HandAreaProps {
  cards: CardType[];
}

export default function HandArea({ cards }: HandAreaProps) {
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const setSelectedCardIds = useGameStore((s) => s.setSelectedCardIds);

  // Drag-select ("连选"): hold and sweep across cards to select/deselect a
  // contiguous range. The selected run is [anchor, card-under-pointer], so
  // sweeping back shrinks it and re-excluded cards revert to their pre-drag state.
  const draggingRef = useRef(false);
  const dragSelectRef = useRef(false);                     // true=selecting, false=deselecting
  const anchorIndexRef = useRef(-1);                        // card index where the drag started
  const lastIndexRef = useRef(-1);                          // last range endpoint already applied
  const baseSelectionRef = useRef<Set<number>>(new Set());  // selection snapshot before the drag
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const dealtDoneRef = useRef(false);
  const [dealPhase, setDealPhase] = useState<'none' | 'dealing' | 'done'>('none');
  const [revealedCount, setRevealedCount] = useState(0);

  useEffect(() => {
    // Play the one-time deal-in animation when the hand first fills up.
    // Guard on COMPLETION (not start): React StrictMode double-invokes effects
    // in dev (setup -> cleanup -> setup). A "started" guard would let the cleanup
    // clear the reveal interval while blocking the second setup from re-arming it,
    // leaving every card stuck at opacity 0. Guarding on done lets setup #2 restart.
    if (cards.length < 17 || dealtDoneRef.current) return;

    setDealPhase('dealing');
    setRevealedCount(0);
    let count = 0;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      count++;
      setRevealedCount(count);
      if (count >= cards.length) {
        clearInterval(interval);
        dealtDoneRef.current = true;
        doneTimer = setTimeout(() => setDealPhase('done'), 200);
      }
    }, 50);
    return () => {
      clearInterval(interval);
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, [cards.length]);

  // Reset the deal flag when hand is cleared (new round)
  useEffect(() => {
    if (cards.length === 0) {
      dealtDoneRef.current = false;
      setDealPhase('none');
      setRevealedCount(0);
    }
  }, [cards.length]);

  // Fan layout
  const cardWidth = 76;
  const maxRowWidth = Math.min(window.innerWidth - 64, 1000);
  const step =
    cards.length > 1
      ? Math.max(28, Math.min(cardWidth * 0.7, (maxRowWidth - cardWidth) / (cards.length - 1)))
      : 0;
  const totalWidth = cardWidth + step * Math.max(0, cards.length - 1);

  const isDealing = dealPhase === 'dealing';

  // Apply the drag range [anchor, currentIndex] on top of the pre-drag snapshot:
  // cards inside the range take the sweep state, cards outside keep their
  // original state — so sweeping back deselects what was just selected.
  const applyRange = useCallback(
    (currentIndex: number) => {
      if (currentIndex === lastIndexRef.current) return;
      lastIndexRef.current = currentIndex;
      const anchor = anchorIndexRef.current;
      if (anchor < 0) return;
      const lo = Math.min(anchor, currentIndex);
      const hi = Math.max(anchor, currentIndex);
      const next = new Set(baseSelectionRef.current);
      const list = cardsRef.current;
      for (let k = lo; k <= hi; k++) {
        const id = list[k]?.id;
        if (id === undefined) continue;
        if (dragSelectRef.current) next.add(id);
        else next.delete(id);
      }
      setSelectedCardIds(next);
    },
    [setSelectedCardIds],
  );

  // Start a drag-select on pointer down. The anchor card's current state decides
  // whether this sweep selects or deselects; a plain click toggles one card.
  const handleCardPointerDown = (e: ReactPointerEvent, cardId: number) => {
    if (isDealing) return;
    e.preventDefault(); // avoid native text selection / image ghost-drag
    const anchor = cards.findIndex((c) => c.id === cardId);
    if (anchor < 0) return;
    draggingRef.current = true;
    dragSelectRef.current = !selectedCardIds.has(cardId);
    anchorIndexRef.current = anchor;
    baseSelectionRef.current = new Set(selectedCardIds);
    lastIndexRef.current = -1; // force the anchor card to apply
    applyRange(anchor);
  };

  // While dragging, hit-test the card under the pointer and extend the range to
  // it. elementFromPoint works for both mouse and touch (touch implicitly
  // captures to the start element, so per-card onPointerEnter would not fire).
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const cardEl = el?.closest('[data-card-id]');
      if (!cardEl) return;
      const id = Number(cardEl.getAttribute('data-card-id'));
      if (Number.isNaN(id)) return;
      const idx = cardsRef.current.findIndex((c) => c.id === id);
      if (idx >= 0) applyRange(idx);
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [applyRange]);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-end',
        width: '100%',
        padding: '0 16px',
        position: 'relative',
        zIndex: 'var(--z-cards)',
      }}
    >
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: totalWidth,
          height: 134,
        }}
      >
        {cards.map((card, index) => {
          const hidden = isDealing && index >= revealedCount;
          const justDealt = isDealing && index < revealedCount;
          return (
            <div
              key={card.id}
              data-card-id={card.id}
              className={justDealt ? 'card-deal-in' : ''}
              onPointerDown={(e) => handleCardPointerDown(e, card.id)}
              style={{
                position: 'absolute',
                left: index * step,
                bottom: 0,
                zIndex: index,
                transition: isDealing ? 'none' : 'left 150ms ease, transform 150ms ease',
                opacity: hidden ? 0 : 1,
                animationDelay: justDealt ? `${index * 30}ms` : undefined,
                cursor: isDealing ? 'default' : 'pointer',
                touchAction: 'none',
              }}
            >
              <Card
                card={card}
                selected={!isDealing && selectedCardIds.has(card.id)}
              />
            </div>
          );
        })}
      </div>
      <style>{`
        @keyframes deal-card-in {
          0% { transform: translateY(80px) scale(0.6); opacity: 0; }
          70% { transform: translateY(-4px) scale(1.02); opacity: 1; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        .card-deal-in { animation: deal-card-in 0.25s ease-out both; }
      `}</style>
    </div>
  );
}
