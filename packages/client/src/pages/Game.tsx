// ---------------------------------------------------------------------------
// Game: Main game page orchestrating all game sub-components
// ---------------------------------------------------------------------------

import { useEffect, useCallback, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { GamePhase, HandType } from '@ddz/shared';
import type { Card as CardType, GameState, EmoteType } from '@ddz/shared';
import { getWebSocket } from '../lib/ws-client';
import type { ExtendedServerMessage } from '../lib/ws-client';
import { useGameStore } from '../store/game-store';
import { useRoomStore } from '../store/room-store';
import { playCardSound, playPassSound, playBidSound, playEventSound, playAlertSound, playSfxOnly, playChatSound, playEmoteSound, preloadSounds, switchBGM } from '../lib/sound';
import * as cardRender from '../lib/card-render';
import Table from '../components/Table';
import PlayerSlot from '../components/PlayerSlot';
import HandArea from '../components/HandArea';
import BidPanel from '../components/BidPanel';
import ActionBar from '../components/ActionBar';
import PlayedCards from '../components/PlayedCards';
import Timer from '../components/Timer';
import ResultScreen from '../components/ResultScreen';
import VFX from '../components/VFX';
import TrustMode from '../components/TrustMode';
import EmotePanel from '../components/EmotePanel';
import EmoteAnimation from '../components/EmoteAnimation';
import ChatBubble from '../components/ChatBubble';
import PhaseBanner from '../components/PhaseBanner';
import type { ChatMessage } from '../components/ChatBubble';

export default function Game() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();
  const ws = getWebSocket();

  // Game store
  const phase = useGameStore((s) => s.phase);
  const players = useGameStore((s) => s.players);
  const myPlayerIndex = useGameStore((s) => s.myPlayerIndex);
  const currentTurn = useGameStore((s) => s.currentTurn);
  const lastPlay = useGameStore((s) => s.lastPlay);
  const lastPlayPlayerIndex = useGameStore((s) => s.lastPlayPlayerIndex);
  const landlordIndex = useGameStore((s) => s.landlordIndex);
  const landlordCards = useGameStore((s) => s.landlordCards);
  const bids = useGameStore((s) => s.bids);
  const myCards = useGameStore((s) => s.myCards);
  const turnTimer = useGameStore((s) => s.turnTimer);
  const multiplier = useGameStore((s) => s.multiplier);
  const gameOverInfo = useGameStore((s) => s.gameOverInfo);
  const lastPlayRecords = useGameStore((s) => s.lastPlayRecords);
  const vfxEffects = useGameStore((s) => s.vfxEffects);
  const emoteAnimations = useGameStore((s) => s.emoteAnimations);

  const setGameState = useGameStore((s) => s.setGameState);
  const setMyCards = useGameStore((s) => s.setMyCards);
  const setTimer = useGameStore((s) => s.setTimer);
  const setCurrentTurn = useGameStore((s) => s.setCurrentTurn);
  const setPhase = useGameStore((s) => s.setPhase);
  const recordBid = useGameStore((s) => s.recordBid);
  const recordPlay = useGameStore((s) => s.recordPlay);
  const recordPass = useGameStore((s) => s.recordPass);
  const setLandlordCards = useGameStore((s) => s.setLandlordCards);
  const setGameOver = useGameStore((s) => s.setGameOver);
  const addVFX = useGameStore((s) => s.addVFX);
  const clearSelection = useGameStore((s) => s.clearSelection);
  const addEmote = useGameStore((s) => s.addEmote);
  const reset = useGameStore((s) => s.reset);

  // Room store
  const myPlayerId = useRoomStore((s) => s.myPlayerId);

  // Timer ref for countdown
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastTurnRef = useRef(-1);

  // Chat messages
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatIdRef = useRef(0);

  // Phase banner
  const [phaseBanner, setPhaseBanner] = useState<{ text: string; key: number } | null>(null);
  const bannerKeyRef = useRef(0);

  // Determine if my player is in trust mode
  const myPlayer = myPlayerIndex >= 0 && players[myPlayerIndex] ? players[myPlayerIndex] : null;
  const isMyTrust = myPlayer?.isTrust ?? false;

  // Connect + preload sounds
  useEffect(() => {
    preloadSounds();
    if (!ws.isConnected) {
      ws.connect();
    }
  }, []);

  // Listen for server messages
  useEffect(() => {
    const unsub = ws.onMessage((msg: ExtendedServerMessage) => {
      switch (msg.type) {
        case 'game_state': {
          const state = msg.state as GameState;
          if (state.phase === GamePhase.BIDDING) {
            switchBGM('bidding');
            setPhaseBanner({ text: '问鼎天下', key: ++bannerKeyRef.current });
          } else if (state.phase === GamePhase.PLAYING) {
            switchBGM('playing');
          }
          const myIdx = ws.playerId
            ? state.players.findIndex((p) => p.id === ws.playerId)
            : -1;
          setGameState(state, myIdx);
          break;
        }

        case 'deal': {
          const cards = msg.cards as CardType[];
          setMyCards(cards);
          playSfxOnly('card-deal');
          break;
        }

        case 'turn_start': {
          const timeout = msg.timeout as number;
          const turnChanged = msg.playerIndex !== lastTurnRef.current;
          lastTurnRef.current = msg.playerIndex;
          setCurrentTurn(msg.playerIndex);
          setTimer(timeout);

          if (turnChanged) {
            if (timerRef.current) clearInterval(timerRef.current);
            let remaining = timeout;
            timerRef.current = setInterval(() => {
              remaining -= 1;
              if (remaining <= 0) {
                if (timerRef.current) clearInterval(timerRef.current);
                remaining = 0;
              }
              setTimer(remaining);
              // Tick sound for last 5 seconds when it's my turn
              if (remaining > 0 && remaining <= 5 && msg.playerIndex === myPlayerIndex) {
                playSfxOnly('tick-clock', 0.4);
              }
            }, 1000);

            if (msg.playerIndex === myPlayerIndex) {
              playSfxOnly('turn-bell');
            }
          }
          break;
        }

        case 'bid_result': {
          recordBid(msg.playerIndex, msg.value, msg.landlordIndex);
          playBidSound(msg.value, msg.playerIndex === myPlayerIndex, false);
          break;
        }

        case 'landlord_cards': {
          setLandlordCards(msg.cards as CardType[], msg.landlordIndex);
          setPhase(GamePhase.PLAYING);
          switchBGM('playing');
          setPhaseBanner({ text: '大战开始', key: ++bannerKeyRef.current });
          break;
        }

        case 'play_result': {
          const playedCards = msg.cards as CardType[];
          recordPlay(msg.playerIndex, playedCards, msg.handType, msg.remainingCount);

          const isHumanPlay = msg.playerIndex === myPlayerIndex;
          const isLandlordPlay = msg.playerIndex === landlordIndex;
          const leadRank = playedCards[0]?.rank ?? '3';
          playCardSound(msg.handType, leadRank, isHumanPlay, isLandlordPlay);

          if (msg.handType === HandType.BOMB) {
            addVFX('bomb');
          } else if (msg.handType === HandType.KING_BOMB) {
            addVFX('kingBomb');
          }

          // Alert when any player has 1-2 cards remaining
          if (msg.remainingCount === 1 || msg.remainingCount === 2) {
            setTimeout(() => {
              playAlertSound(msg.remainingCount as 1 | 2, isLandlordPlay);
            }, 600);
          }
          break;
        }

        case 'pass_result': {
          recordPass(msg.playerIndex);
          playPassSound(msg.playerIndex === myPlayerIndex, msg.playerIndex === landlordIndex);
          break;
        }

        case 'game_over': {
          switchBGM('none');
          if (timerRef.current) clearInterval(timerRef.current);
          const info = {
            winnerIndex: msg.winnerIndex,
            isLandlordWin: msg.isLandlordWin,
            isSpring: msg.isSpring,
            multiplier: msg.multiplier,
          };
          setGameOver(info);

          if (msg.isSpring) {
            addVFX('spring');
            playEventSound('spring', myPlayerIndex === landlordIndex);
          }

          // Determine if I won
          const iWon = msg.isLandlordWin
            ? myPlayerIndex === landlordIndex
            : myPlayerIndex !== landlordIndex;
          const isLandlordMe = myPlayerIndex === landlordIndex;
          setTimeout(() => {
            playEventSound(iWon ? 'win' : 'lose', isLandlordMe);
          }, msg.isSpring ? 800 : 200);
          break;
        }

        case 'error': {
          break;
        }

        case 'emote': {
          const fromOff = ((msg as { fromPlayerIndex: number }).fromPlayerIndex - myPlayerIndex + 3) % 3;
          const targetOff = ((msg as { targetPlayerIndex: number }).targetPlayerIndex - myPlayerIndex + 3) % 3;
          addEmote({
            emoteType: (msg as { emoteType: 'egg' | 'water' | 'tomato' | 'flower' | 'slap' }).emoteType,
            fromOffset: fromOff,
            targetOffset: targetOff,
          });
          playEmoteSound((msg as { emoteType: string }).emoteType);
          break;
        }

        case 'chat': {
          const chatId = ++chatIdRef.current;
          const chatMsg: ChatMessage = {
            id: chatId,
            playerIndex: msg.playerIndex,
            message: msg.message,
          };
          setChatMessages((prev) => [...prev.slice(-4), chatMsg]);
          playChatSound(msg.message);
          setTimeout(() => {
            setChatMessages((prev) => prev.filter((m) => m.id !== chatId));
          }, 4000);
          break;
        }
      }
    });

    return () => {
      unsub();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [myPlayerIndex, landlordIndex]);

  // Action handlers
  const handleBid = useCallback((value: number) => {
    ws.send({ type: 'bid', value });
  }, []);

  const handlePlay = useCallback((cardIds: number[]) => {
    ws.send({ type: 'play', cardIds });
  }, []);

  const handlePass = useCallback(() => {
    ws.send({ type: 'pass' });
  }, []);

  const handleDisableTrust = useCallback(() => {
    ws.send({ type: 'trust', enabled: false });
  }, []);

  const handleChat = useCallback((message: string) => {
    ws.send({ type: 'chat', message });
  }, []);

  const handleEmote = useCallback((emoteType: EmoteType, targetPlayerIndex: number) => {
    ws.send({ type: 'emote', emoteType, targetPlayerIndex });
  }, []);

  const handlePlayAgain = useCallback(() => {
    reset();
    ws.send({ type: 'ready' });
  }, [reset]);

  const handleReturnLobby = useCallback(() => {
    reset();
    navigate('/');
  }, [reset, navigate]);

  const handleChangeTable = useCallback(() => {
    reset();
    const nickname = localStorage.getItem('ddz-nickname') || '玩家';
    const unsub = ws.onMessage((msg) => {
      if (msg.type === 'room_created') {
        unsub();
        navigate(`/room/${(msg as { roomCode: string }).roomCode}`);
      }
    });
    ws.send({ type: 'match', nickname });
  }, [reset, navigate]);

  // Compute player positions relative to me:
  // Bottom = me, Left = next, Right = next+1
  const getRelativePlayer = (offset: number) => {
    if (myPlayerIndex < 0 || players.length < 3) return null;
    const idx = (myPlayerIndex + offset) % 3;
    return { player: players[idx], index: idx };
  };

  const leftInfo = getRelativePlayer(1);
  const rightInfo = getRelativePlayer(2);

  // Determine if it's a free play (no lastPlay, or lastPlay was mine)
  const isFreePlay = lastPlay === null || lastPlayPlayerIndex === myPlayerIndex;
  const isMyTurn = currentTurn === myPlayerIndex;

  // Current max bid for bid panel
  const currentMaxBid = bids.reduce((max, b) => Math.max(max, b.value), 0);

  // Build top area based on phase
  let topArea = null;
  if (phase === GamePhase.BIDDING) {
    topArea = (
      <BidPanel
        isMyTurn={isMyTurn}
        currentMaxBid={currentMaxBid}
        timer={turnTimer}
        onBid={handleBid}
      />
    );
  } else if (phase === GamePhase.PLAYING) {
    topArea = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* Multiplier badge */}
        <div
          style={{
            padding: '2px 12px',
            backgroundColor: 'rgba(200, 155, 60, 0.2)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-gold)',
            color: 'var(--color-gold)',
            fontSize: 'var(--font-size-sm)',
            fontWeight: 700,
          }}
        >
          倍数 x{multiplier}
        </div>

        {/* Timer for current turn */}
        {isMyTurn && <Timer seconds={turnTimer} />}
      </div>
    );
  }

  // Bottom area: hand + action bar
  const bottomArea = (
    <>
      {phase === GamePhase.PLAYING && (
        <ActionBar
          isMyTurn={isMyTurn && !isMyTrust}
          isFreePlay={isFreePlay}
          onPlay={handlePlay}
          onPass={handlePass}
        />
      )}
      <HandArea cards={myCards} />
    </>
  );

  // Overlay: result screen
  let overlay = null;
  if (gameOverInfo) {
    overlay = (
      <ResultScreen
        info={gameOverInfo}
        players={players}
        landlordIndex={landlordIndex}
        onPlayAgain={handlePlayAgain}
        onReturnLobby={handleReturnLobby}
        onChangeTable={handleChangeTable}
      />
    );
  }

  return (
    <>
      <Table
        topArea={topArea}
        bottomArea={bottomArea}
        leftPlayer={
          leftInfo && (
            <PlayerSlot
              player={leftInfo.player}
              isLandlord={leftInfo.index === landlordIndex}
              isCurrentTurn={currentTurn === leftInfo.index}
              isTrust={leftInfo.player.isTrust}
              cardCount={leftInfo.player.cards.length > 0 ? leftInfo.player.cards.length : countPlayerCards(leftInfo.index, players)}
              position="left"
            />
          )
        }
        rightPlayer={
          rightInfo && (
            <PlayerSlot
              player={rightInfo.player}
              isLandlord={rightInfo.index === landlordIndex}
              isCurrentTurn={currentTurn === rightInfo.index}
              isTrust={rightInfo.player.isTrust}
              cardCount={rightInfo.player.cards.length > 0 ? rightInfo.player.cards.length : countPlayerCards(rightInfo.index, players)}
              position="right"
            />
          )
        }
        bottomPlayer={
          myPlayer && (
            <PlayerSlot
              player={myPlayer}
              isLandlord={myPlayerIndex === landlordIndex}
              isCurrentTurn={isMyTurn}
              isTrust={isMyTrust}
              cardCount={myCards.length}
              position="bottom"
            />
          )
        }
        overlay={overlay}
      />

      {/* Played cards — shown in front of each player, not stacked in center */}
      {phase === GamePhase.PLAYING && (
        <PlayedCards records={lastPlayRecords} myPlayerIndex={myPlayerIndex} />
      )}

      {/* VFX effects */}
      <VFX effects={vfxEffects} />

      {/* Trust mode indicator */}
      {isMyTrust && <TrustMode onDisable={handleDisableTrust} />}

      {/* Landlord cards display (shown briefly when landlord is determined) */}
      {landlordCards.length > 0 && phase === GamePhase.PLAYING && (
        <LandlordCardsDisplay cards={landlordCards} />
      )}

      {/* Phase transition banner */}
      {phaseBanner && <PhaseBanner key={phaseBanner.key} text={phaseBanner.text} />}

      {/* Emote animations */}
      <EmoteAnimation animations={emoteAnimations} />

      {/* Quick chat + emotes panel */}
      {phase && phase !== GamePhase.SETTLED && (
        <EmotePanel
          onSendChat={handleChat}
          onSendEmote={handleEmote}
          opponents={[leftInfo, rightInfo]
            .filter((info): info is NonNullable<typeof leftInfo> => !!info)
            .map((info) => ({ index: info.index, nickname: info.player.nickname }))}
        />
      )}
      <ChatBubble messages={chatMessages} myPlayerIndex={myPlayerIndex} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Helper components
// ---------------------------------------------------------------------------

function LandlordCardsDisplay({ cards }: { cards: CardType[] }) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 8,
        right: 16,
        display: 'flex',
        gap: 2,
        padding: '4px 8px',
        backgroundColor: 'rgba(0,0,0,0.4)',
        borderRadius: 'var(--radius-sm)',
        zIndex: 'var(--z-ui)',
      }}
    >
      <span style={{ fontSize: 10, color: 'var(--color-gold)', fontWeight: 700, marginRight: 4, alignSelf: 'center' }}>
        底牌
      </span>
      {cards.map((card) => (
        <LandlordCardItem key={card.id} card={card} />
      ))}
    </div>
  );
}

function LandlordCardItem({ card }: { card: CardType }) {
  const color = cardRender.getCardColor(card);
  const isJ = cardRender.isJoker(card);
  const display = isJ
    ? (card.rank === 'Red' ? '大王' : '小王')
    : `${cardRender.getSuitSymbol(card.suit)}${cardRender.getRankDisplay(card.rank)}`;
  return (
    <span style={{ fontSize: 12, fontWeight: 700, color, padding: '0 2px' }}>
      {display}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * For opponents, server hides their cards (empty array).
 * We estimate card count from the initial deal (17) minus plays tracked locally.
 * This is a fallback when card count is 0 (hidden).
 */
function countPlayerCards(playerIndex: number, players: GameState['players']): number {
  const player = players[playerIndex];
  if (!player) return 0;
  // If server provides actual count, use it; otherwise estimate
  return player.cards.length || 17; // Default to 17 as initial hand size
}
