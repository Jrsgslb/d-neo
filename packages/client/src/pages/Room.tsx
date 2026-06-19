// ---------------------------------------------------------------------------
// Room: Waiting room page
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getWebSocket } from '../lib/ws-client';
import type { ExtendedServerMessage } from '../lib/ws-client';
import { useRoomStore } from '../store/room-store';
import { useGameStore } from '../store/game-store';
import { GamePhase } from '@ddz/shared';
import type { GameState } from '@ddz/shared';

export default function Room() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();
  const roomStore = useRoomStore();
  const setGameState = useGameStore((s) => s.setGameState);

  const [isReady, setIsReady] = useState(false);
  const [copied, setCopied] = useState(false);

  // Connect and join room if needed
  useEffect(() => {
    if (!roomCode) return;

    const ws = getWebSocket();

    // If not connected, connect first then join
    if (!ws.isConnected) {
      ws.connect();
      const unsub = ws.onConnect(() => {
        unsub();
        const nickname = roomStore.nickname || localStorage.getItem('ddz-nickname') || '玩家';
        ws.send({ type: 'join', roomCode, nickname });
        roomStore.setRoomCode(roomCode);
        if (ws.playerId) roomStore.setMyPlayerId(ws.playerId);
      });
    } else if (roomStore.roomCode !== roomCode) {
      // Already connected but need to join this room
      const nickname = roomStore.nickname || localStorage.getItem('ddz-nickname') || '玩家';
      ws.send({ type: 'join', roomCode, nickname });
      roomStore.setRoomCode(roomCode);
      if (ws.playerId) roomStore.setMyPlayerId(ws.playerId);
    }
  }, [roomCode]);

  // Listen for game state updates
  useEffect(() => {
    const ws = getWebSocket();

    const unsub = ws.onMessage((msg: ExtendedServerMessage) => {
      if (msg.type === 'game_state') {
        const state = msg.state as GameState;

        // Update room store players
        const players = state.players.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          isAI: p.isAI,
          isReady: p.isReady,
        }));
        roomStore.setPlayers(players);

        // Determine my index
        const myId = ws.playerId;
        const myIndex = myId ? state.players.findIndex((p) => p.id === myId) : -1;

        // If game has started (BIDDING or PLAYING), navigate to game
        if (state.phase === GamePhase.BIDDING || state.phase === GamePhase.PLAYING) {
          setGameState(state, myIndex);
          navigate(`/game/${roomCode}`, { replace: true });
        }
      }

      if (msg.type === 'deal') {
        // Deal received means game is starting, navigate to game
        navigate(`/game/${roomCode}`, { replace: true });
      }
    });

    return unsub;
  }, [roomCode, navigate, roomStore, setGameState]);

  const handleReady = useCallback(() => {
    const ws = getWebSocket();
    ws.send({ type: 'ready' });
    setIsReady(true);
  }, []);

  const handleCopyLink = useCallback(() => {
    const link = `${window.location.origin}/join/${roomCode}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [roomCode]);

  const handleBackToLobby = useCallback(() => {
    navigate('/');
  }, [navigate]);

  // Build player slots (always show 3)
  const players = roomStore.players;
  const slots = Array(3).fill(null).map((_, i) => players[i] || null);

  return (
    <div style={containerStyle}>
      <div style={bgStyle} />

      <div style={contentStyle}>
        {/* Header */}
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: 'var(--color-text-dark)', margin: 0 }}>
            等待玩家
          </h2>
        </div>

        {/* Room code */}
        <div style={roomCodeContainerStyle}>
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
            房间号
          </span>
          <div style={roomCodeStyle}>
            {roomCode}
          </div>
          <button
            className="btn-outline"
            onClick={handleCopyLink}
            style={{ fontSize: 'var(--font-size-sm)', padding: '6px 16px' }}
          >
            {copied ? '已复制' : '复制邀请链接'}
          </button>
        </div>

        {/* Player slots */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
          {slots.map((player, index) => (
            <PlayerSlotRow
              key={index}
              player={player}
              index={index}
              isMe={player?.id === roomStore.myPlayerId}
            />
          ))}
        </div>

        {/* AI fill notice */}
        <div style={{ textAlign: 'center', color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-xs)' }}>
          空位将由 AI 补位
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center' }}>
          <button className="btn-outline" onClick={handleBackToLobby}>
            返回大厅
          </button>
          <button
            className="btn-gold"
            onClick={handleReady}
            disabled={isReady}
            style={{ minWidth: 120 }}
          >
            {isReady ? '已准备' : '准备'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Player slot row
// ---------------------------------------------------------------------------

function PlayerSlotRow({
  player,
  index,
  isMe,
}: {
  player: { id: string; nickname: string; isAI: boolean; isReady: boolean } | null;
  index: number;
  isMe: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--spacing-md)',
        padding: 'var(--spacing-md)',
        backgroundColor: isMe ? 'rgba(200, 155, 60, 0.1)' : 'rgba(0,0,0,0.04)',
        borderRadius: 'var(--radius-md)',
        border: isMe ? '1px solid var(--color-gold)' : '1px solid transparent',
      }}
    >
      {/* Seat number */}
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 'var(--radius-round)',
          backgroundColor: player ? 'var(--color-jade)' : 'var(--color-button-disabled)',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: 'var(--font-size-sm)',
          flexShrink: 0,
        }}
      >
        {index + 1}
      </div>

      {/* Name */}
      <div style={{ flex: 1 }}>
        {player ? (
          <span style={{ fontWeight: 600, color: 'var(--color-text-dark)' }}>
            {player.nickname}
            {isMe && <span style={{ color: 'var(--color-gold)', fontSize: 'var(--font-size-xs)', marginLeft: 6 }}>(你)</span>}
          </span>
        ) : (
          <span style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
            等待中...
          </span>
        )}
      </div>

      {/* Ready status */}
      {player && (
        <div
          style={{
            padding: '2px 10px',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--font-size-xs)',
            fontWeight: 700,
            backgroundColor: player.isReady ? 'var(--color-jade)' : 'var(--color-button-disabled)',
            color: 'white',
          }}
        >
          {player.isReady ? '已准备' : '未准备'}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const containerStyle: React.CSSProperties = {
  width: '100vw',
  height: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  position: 'relative',
  overflow: 'hidden',
};

const bgStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  backgroundImage: 'url(/assets-ui/table-bg.png)',
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  filter: 'blur(4px) brightness(0.4)',
};

const contentStyle: React.CSSProperties = {
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-lg)',
  padding: 'var(--spacing-2xl)',
  backgroundColor: 'var(--color-surface)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: '0 8px 40px rgba(0,0,0,0.3)',
  width: 400,
  maxHeight: '90vh',
};

const roomCodeContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 'var(--spacing-sm)',
  padding: 'var(--spacing-md)',
  backgroundColor: 'rgba(0,0,0,0.04)',
  borderRadius: 'var(--radius-lg)',
};

const roomCodeStyle: React.CSSProperties = {
  fontSize: 'var(--font-size-2xl)',
  fontWeight: 900,
  letterSpacing: 8,
  color: 'var(--color-primary-red)',
  fontFamily: 'monospace',
};
