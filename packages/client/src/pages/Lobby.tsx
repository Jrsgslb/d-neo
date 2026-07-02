// ---------------------------------------------------------------------------
// Lobby: Game-style lobby with login, user info, and game entry
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getWebSocket } from '../lib/ws-client';
import type { ExtendedServerMessage, ServerRoomCreated } from '../lib/ws-client';
import { switchBGM } from '../lib/sound';
import { useRoomStore } from '../store/room-store';
import { useUserStore } from '../store/user-store';
import { useConfigStore } from '../store/config-store';
import CgVideo from '../components/CgVideo';

const DEFAULT_NICKNAMES = [
  '秦王嬴政', '蒙恬将军', '白起大人', '项羽霸王',
  '李斯丞相', '张良军师', '韩信大将', '范蠡先生',
];

function getRandomNickname(): string {
  return DEFAULT_NICKNAMES[Math.floor(Math.random() * DEFAULT_NICKNAMES.length)];
}

export default function Lobby() {
  const navigate = useNavigate();
  const setNickname = useRoomStore((s) => s.setNickname);
  const setRoomCode = useRoomStore((s) => s.setRoomCode);
  const setMyPlayerId = useRoomStore((s) => s.setMyPlayerId);

  const user = useUserStore((s) => s.user);
  const isLoggedIn = useUserStore((s) => s.isLoggedIn);
  const signIn = useUserStore((s) => s.signIn);
  const config = useConfigStore((s) => s.config);
  const fetchConfig = useConfigStore((s) => s.fetchConfig);

  const [nick, setNick] = useState(() => {
    const saved = localStorage.getItem('ddz-nickname');
    return saved || getRandomNickname();
  });
  const [joinCode, setJoinCode] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [signResult, setSignResult] = useState<{ coins: number; streak: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => { fetchConfig(); }, [fetchConfig]);

  // Sync nickname from user profile
  useEffect(() => {
    if (user) {
      const displayName = user.name || user.username;
      setNick(displayName);
      localStorage.setItem('ddz-nickname', displayName);
    }
  }, [user]);

  useEffect(() => {
    if (nick) localStorage.setItem('ddz-nickname', nick);
  }, [nick]);

  useEffect(() => { switchBGM('lobby'); }, []);

  const ensureConnected = useCallback((): Promise<void> => {
    const ws = getWebSocket();
    if (ws.isConnected) return Promise.resolve();
    return new Promise((resolve) => {
      ws.connect();
      const unsub = ws.onConnect(() => { unsub(); resolve(); });
      setTimeout(() => resolve(), 3000);
    });
  }, []);

  const waitForRoom = useCallback((action: 'create' | 'match') => {
    const ws = getWebSocket();
    const unsub = ws.onMessage((msg: ExtendedServerMessage) => {
      if (msg.type === 'room_created') {
        unsub();
        const roomMsg = msg as ServerRoomCreated;
        setNickname(nick.trim());
        setRoomCode(roomMsg.roomCode);
        if (ws.playerId) setMyPlayerId(ws.playerId);
        navigate(`/room/${roomMsg.roomCode}`);
      } else if (msg.type === 'error') {
        unsub();
        setErrorMsg(msg.message);
        setTimeout(() => setErrorMsg(null), 3000);
      }
    });
    ws.send({ type: action, nickname: nick.trim() });
  }, [nick, navigate, setNickname, setRoomCode, setMyPlayerId]);

  const handleMatch = useCallback(async () => {
    if (!nick.trim()) return;
    setIsConnecting(true);
    try { await ensureConnected(); waitForRoom('match'); }
    finally { setIsConnecting(false); }
  }, [nick, ensureConnected, waitForRoom]);

  const handleCreate = useCallback(async () => {
    if (!nick.trim()) return;
    setIsConnecting(true);
    try { await ensureConnected(); waitForRoom('create'); }
    finally { setIsConnecting(false); }
  }, [nick, ensureConnected, waitForRoom]);

  const handleJoin = useCallback(async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code || !nick.trim()) return;
    setIsConnecting(true);
    try {
      await ensureConnected();
      const ws = getWebSocket();
      setNickname(nick.trim());
      setRoomCode(code);
      if (ws.playerId) setMyPlayerId(ws.playerId);
      ws.send({ type: 'join', roomCode: code, nickname: nick.trim() });
      navigate(`/room/${code}`);
    } finally { setIsConnecting(false); }
  }, [joinCode, nick, ensureConnected, navigate, setNickname, setRoomCode, setMyPlayerId]);

  const handleSign = useCallback(async () => {
    const result = await signIn();
    if (result) {
      setSignResult({ coins: result.coinsEarned, streak: result.streak });
      setTimeout(() => setSignResult(null), 3000);
    }
  }, [signIn]);

  const handleLogin = useCallback(() => {
    window.location.href = '/api/auth/login';
  }, []);

  const todaySigned = user?.lastSignDate === new Date().toISOString().slice(0, 10);

  return (
    <div style={S.root}>
      {/* Animated CG background (falls back to static image) */}
      <CgVideo
        src="/assets-cg/lobby-bg.mp4"
        fallbackImage="/assets-ui/table-bg.png"
        loop
        muted
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      <div style={S.bgOverlay} />

      {/* Floating particles */}
      <div style={S.particles}>
        {[...Array(6)].map((_, i) => (
          <div key={i} style={{ ...S.particle, left: `${15 + i * 14}%`, animationDelay: `${i * 0.8}s` }} />
        ))}
      </div>

      <div style={S.content}>
        {/* Title */}
        <h1 style={S.title}>斗始皇</h1>
        <p style={S.subtitle}>三人斗地主 - Q版竞技</p>

        {/* User info area */}
        {isLoggedIn && user ? (
          <div style={S.userCard}>
            <img src={user.avatarUrl} alt={user.name} style={S.userAvatar} draggable={false} />
            <div style={S.userInfo}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text-light)' }}>
                  {user.name || user.username}
                </span>
                <span style={S.levelTag}>Lv.{user.level} {user.levelTitle}</span>
              </div>
              <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>
                <span>积分: {user.coins}</span>
                <span>连签: {user.signStreak}天</span>
              </div>
            </div>
            {user.isAdmin && (
              <button onClick={() => navigate('/admin')} style={S.profileBtn}>
                管理
              </button>
            )}
            <button
              onClick={() => navigate('/profile')}
              style={S.profileBtn}
            >
              资料
            </button>
          </div>
        ) : (
          <div style={S.characterWrap}>
            <img src="/assets-avatars/neo-avatar.png" alt="秦始皇" style={S.character} draggable={false} />
            <img src="/assets-avatars/bear-faction.png" alt="熊宝宝" style={S.characterBear} draggable={false} />
          </div>
        )}

        {/* Sign-in button (logged in only) */}
        {isLoggedIn && user && (
          <button
            className={todaySigned ? 'btn-outline' : 'btn-gold'}
            onClick={handleSign}
            disabled={todaySigned}
            style={{ width: '80%', padding: '10px 0', fontSize: 14 }}
          >
            {todaySigned ? '今日已签到' : '每日签到'}
          </button>
        )}

        {/* Sign result popup */}
        {signResult && (
          <div style={S.signPopup}>
            签到成功! +{signResult.coins} 积分 (连签 {signResult.streak} 天)
          </div>
        )}

        {/* Server error popup */}
        {errorMsg && (
          <div style={S.errorPopup}>{errorMsg}</div>
        )}

        {/* Nickname */}
        <div style={S.nickBadge}>
          <input
            type="text"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            placeholder="输入昵称"
            maxLength={12}
            style={S.nickInput}
          />
        </div>

        {/* Action buttons */}
        <div style={S.actions}>
          <button
            className="btn-primary"
            onClick={handleMatch}
            disabled={!nick.trim() || isConnecting || !config.publicMatching}
            style={S.btnMain}
          >
            {!config.publicMatching ? '匹配已关闭' : isConnecting ? '匹配中...' : '快速匹配'}
          </button>

          <div style={S.btnRow}>
            <button className="btn-gold" onClick={handleCreate} disabled={!nick.trim() || isConnecting} style={S.btnHalf}>
              创建房间
            </button>
            <button className="btn-blue" onClick={() => setShowJoin(!showJoin)} style={S.btnHalf}>
              加入房间
            </button>
          </div>

          {showJoin && (
            <div style={S.joinRow}>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="房间号"
                maxLength={6}
                style={S.joinInput}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                autoFocus
              />
              <button className="btn-secondary" onClick={handleJoin} disabled={!joinCode.trim() || !nick.trim()} style={{ padding: '10px 20px' }}>
                GO
              </button>
            </div>
          )}

          {config.leaderboardEnabled && (
            <button onClick={() => navigate('/leaderboard')} style={S.leaderboardLink}>
              🏆 排行榜
            </button>
          )}
        </div>

        {/* Login / guest toggle */}
        {!isLoggedIn && (
          <button onClick={handleLogin} style={S.loginBtn}>
            linux.do 登录
          </button>
        )}
      </div>

      <div style={S.version}>v0.2.0</div>

      <style>{`
        @keyframes float-up {
          0% { transform: translateY(0) scale(1); opacity: 0.6; }
          50% { opacity: 1; }
          100% { transform: translateY(-100vh) scale(0.3); opacity: 0; }
        }
        @keyframes gentle-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        @keyframes sign-pop {
          0% { transform: translateY(10px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  root: {
    width: '100vw', height: '100vh',
    position: 'relative', overflow: 'hidden',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  bg: {
    position: 'absolute', inset: 0,
    backgroundImage: 'url(/assets-ui/table-bg.png)',
    backgroundSize: 'cover', backgroundPosition: 'center',
  },
  bgOverlay: {
    position: 'absolute', inset: 0,
    background: 'radial-gradient(ellipse 80% 60% at 50% 45%, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.5) 100%)',
  },
  particles: {
    position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 1,
  },
  particle: {
    position: 'absolute', bottom: -20, width: 8, height: 8,
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(200,155,60,0.8), rgba(200,155,60,0))',
    animation: 'float-up 6s ease-in infinite',
  },
  content: {
    position: 'relative', zIndex: 2,
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    gap: 12, width: 380, maxWidth: '92vw',
  },
  title: {
    fontSize: 52, fontWeight: 900, color: '#FFD96B',
    textShadow: '0 2px 0 #C89B3C, 0 4px 0 #A07830, 0 6px 20px rgba(200,155,60,0.5)',
    letterSpacing: 12, margin: 0, lineHeight: 1.1,
  },
  subtitle: {
    fontSize: 14, color: 'rgba(255,255,255,0.7)', fontWeight: 600,
    letterSpacing: 3, margin: 0, marginTop: -2,
  },
  userCard: {
    display: 'flex', alignItems: 'center', gap: 12,
    width: '85%', padding: '10px 14px',
    background: 'rgba(0,0,0,0.45)', borderRadius: 'var(--radius-lg)',
    border: '1px solid rgba(200,155,60,0.25)', backdropFilter: 'blur(8px)',
  },
  userAvatar: {
    width: 44, height: 44, borderRadius: 'var(--radius-round)',
    border: '2px solid var(--color-gold)', objectFit: 'cover',
  },
  userInfo: {
    flex: 1, display: 'flex', flexDirection: 'column', gap: 2,
  },
  levelTag: {
    fontSize: 10, fontWeight: 700, padding: '1px 6px',
    background: 'rgba(200,155,60,0.2)', border: '1px solid rgba(200,155,60,0.3)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-gold)',
  },
  profileBtn: {
    padding: '5px 12px', fontSize: 12, fontWeight: 700,
    background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-text-light)',
    cursor: 'pointer',
  },
  characterWrap: {
    position: 'relative', width: 160, height: 100, marginTop: 4, marginBottom: 4,
  },
  character: {
    position: 'absolute', width: 90, height: 90, objectFit: 'contain',
    left: '50%', top: 0, marginLeft: -55,
    borderRadius: '50%', border: '3px solid rgba(200,155,60,0.6)',
    boxShadow: '0 4px 24px rgba(200,155,60,0.4)',
    animation: 'gentle-bob 3s ease-in-out infinite', zIndex: 2,
  },
  characterBear: {
    position: 'absolute', width: 60, height: 60, objectFit: 'contain',
    right: 0, bottom: 0,
    borderRadius: '50%', border: '2px solid rgba(46,107,90,0.6)',
    boxShadow: '0 4px 16px rgba(46,107,90,0.3)',
    animation: 'gentle-bob 3s ease-in-out infinite 1.5s', zIndex: 1,
  },
  signPopup: {
    padding: '8px 16px', fontSize: 13, fontWeight: 700,
    background: 'rgba(200,155,60,0.9)', color: 'var(--color-table-dark)',
    borderRadius: 'var(--radius-pill)',
    animation: 'sign-pop 0.3s ease-out',
  },
  errorPopup: {
    padding: '8px 16px', fontSize: 13, fontWeight: 700,
    background: 'rgba(180,60,50,0.92)', color: '#fff',
    borderRadius: 'var(--radius-pill)',
    animation: 'sign-pop 0.3s ease-out',
  },
  nickBadge: {
    background: 'rgba(0,0,0,0.45)', borderRadius: 999,
    padding: '4px 6px', backdropFilter: 'blur(8px)',
    border: '1.5px solid rgba(200,155,60,0.35)', width: '80%',
  },
  nickInput: {
    width: '100%', padding: '10px 18px', border: 'none',
    borderRadius: 999, fontSize: 16, fontWeight: 700,
    textAlign: 'center', backgroundColor: 'transparent',
    color: '#FFD96B', outline: 'none', letterSpacing: 2,
    fontFamily: 'var(--font-family)',
  },
  actions: {
    display: 'flex', flexDirection: 'column', gap: 10, width: '100%', marginTop: 4,
  },
  btnMain: { width: '100%', padding: '14px 24px', fontSize: 18, letterSpacing: 4 },
  btnRow: { display: 'flex', gap: 10 },
  btnHalf: { flex: 1, padding: '11px 16px', fontSize: 14 },
  joinRow: { display: 'flex', gap: 8, animation: 'fade-in 0.2s ease' },
  joinInput: {
    flex: 1, padding: '10px 16px',
    border: '2px solid rgba(200,155,60,0.4)', borderRadius: 999,
    fontSize: 18, fontWeight: 800, textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)', color: '#FFD96B',
    letterSpacing: 6, outline: 'none', fontFamily: 'monospace',
  },
  leaderboardLink: {
    alignSelf: 'center', padding: '7px 22px', fontSize: 13, fontWeight: 700,
    background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(200,155,60,0.35)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-gold)',
    cursor: 'pointer', letterSpacing: 2,
  },
  loginBtn: {
    padding: '10px 24px', fontSize: 14, fontWeight: 700,
    background: 'linear-gradient(180deg, #4A90D9 0%, #357ABD 100%)',
    color: '#fff', border: 'none', borderRadius: 'var(--radius-pill)',
    cursor: 'pointer', letterSpacing: 1,
    boxShadow: '0 3px 0 #2A5F8F, 0 5px 12px rgba(53,122,189,0.3)',
  },
  version: {
    position: 'absolute', bottom: 12, left: '50%',
    transform: 'translateX(-50%)', fontSize: 11,
    color: 'rgba(255,255,255,0.3)', zIndex: 2,
  },
};
