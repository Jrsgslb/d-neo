import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserStore } from '../store/user-store';
import type { CSSProperties } from 'react';

const GENDER_OPTIONS = [
  { value: 0, label: '未设置' },
  { value: 1, label: '男' },
  { value: 2, label: '女' },
];

export default function Profile() {
  const navigate = useNavigate();
  const user = useUserStore((s) => s.user);
  const token = useUserStore((s) => s.token);
  const logout = useUserStore((s) => s.logout);
  const updateProfile = useUserStore((s) => s.updateProfile);
  const setUser = useUserStore((s) => s.setUser);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [inviteInput, setInviteInput] = useState('');
  const [inviteMsg, setInviteMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [redeeming, setRedeeming] = useState(false);

  const handleRedeem = useCallback(async () => {
    const code = inviteInput.trim().toUpperCase();
    if (!code || !token || redeeming) return;
    setRedeeming(true);
    setInviteMsg(null);
    try {
      const res = await fetch('/api/invite/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code }),
      });
      const body = await res.json() as {
        success: boolean;
        error?: string;
        data?: { coinsEarned: number; expEarned: number; profile: Parameters<typeof setUser>[0] };
      };
      if (body.success && body.data) {
        setUser(body.data.profile);
        const parts: string[] = [];
        if (body.data.coinsEarned > 0) parts.push(`+${body.data.coinsEarned} 积分`);
        if (body.data.expEarned > 0) parts.push(`+${body.data.expEarned} 经验`);
        setInviteMsg({ ok: true, text: `兑换成功 ${parts.join(' ')}`.trim() });
        setInviteInput('');
      } else {
        setInviteMsg({ ok: false, text: body.error || '兑换失败' });
      }
    } catch {
      setInviteMsg({ ok: false, text: '网络错误，请稍后再试' });
    } finally {
      setRedeeming(false);
    }
  }, [inviteInput, token, redeeming, setUser]);

  const handleSaveName = useCallback(async () => {
    if (nameInput.trim()) {
      await updateProfile({ name: nameInput.trim() });
    }
    setEditingName(false);
  }, [nameInput, updateProfile]);

  const handleGender = useCallback(async (g: number) => {
    await updateProfile({ gender: g });
  }, [updateProfile]);

  const handleLogout = useCallback(() => {
    logout();
    navigate('/');
  }, [logout, navigate]);

  if (!user) {
    navigate('/');
    return null;
  }

  const winRate = user.gamesPlayed > 0 ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : 0;
  const expProgress = user.nextLevelExp > 0 ? Math.min(1, user.exp / user.nextLevelExp) : 0;

  return (
    <div style={S.root}>
      <div style={S.bg} />
      <div style={S.bgOverlay} />

      <div style={S.content}>
        <button onClick={() => navigate('/')} style={S.backBtn}>返回</button>

        {/* Avatar + basic info */}
        <div style={S.avatarSection}>
          <img src={user.avatarUrl} alt={user.name} style={S.avatar} draggable={false} />
          <div style={S.levelBadge}>Lv.{user.level}</div>
        </div>

        <h2 style={S.title}>{user.levelTitle}</h2>

        {/* Name */}
        <div style={S.field}>
          <span style={S.fieldLabel}>昵称</span>
          {editingName ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={12}
                style={S.input}
                autoFocus
              />
              <button className="btn-gold" style={{ padding: '6px 14px', fontSize: 13 }} onClick={handleSaveName}>保存</button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={S.fieldValue}>{user.name || user.username}</span>
              <button style={S.editBtn} onClick={() => { setNameInput(user.name || user.username); setEditingName(true); }}>编辑</button>
            </div>
          )}
        </div>

        {/* Gender */}
        <div style={S.field}>
          <span style={S.fieldLabel}>性别</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {GENDER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleGender(opt.value)}
                style={{
                  padding: '5px 14px',
                  borderRadius: 'var(--radius-pill)',
                  border: user.gender === opt.value ? '2px solid var(--color-gold)' : '1.5px solid rgba(255,255,255,0.15)',
                  background: user.gender === opt.value ? 'rgba(200,155,60,0.2)' : 'rgba(255,255,255,0.05)',
                  color: user.gender === opt.value ? 'var(--color-gold)' : 'var(--color-text-light)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Level progress */}
        <div style={S.field}>
          <span style={S.fieldLabel}>经验 {user.exp} / {user.nextLevelExp}</span>
          <div style={S.progressBar}>
            <div style={{ ...S.progressFill, width: `${expProgress * 100}%` }} />
          </div>
        </div>

        {/* Stats grid */}
        <div style={S.statsGrid}>
          <StatBox label="积分" value={user.coins.toString()} color="var(--color-gold)" />
          <StatBox label="总局数" value={user.gamesPlayed.toString()} color="var(--color-text-light)" />
          <StatBox label="胜率" value={`${winRate}%`} color="var(--color-jade)" />
          <StatBox label="连签" value={`${user.signStreak}天`} color="var(--color-gold)" />
        </div>

        {/* Invite code */}
        <div style={S.field}>
          <span style={S.fieldLabel}>邀请码兑换</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              placeholder="输入邀请码"
              maxLength={16}
              style={S.input}
              onKeyDown={(e) => e.key === 'Enter' && handleRedeem()}
            />
            <button
              className="btn-gold"
              style={{ padding: '6px 14px', fontSize: 13 }}
              onClick={handleRedeem}
              disabled={!inviteInput.trim() || redeeming}
            >
              {redeeming ? '兑换中' : '兑换'}
            </button>
          </div>
          {inviteMsg && (
            <span style={{ fontSize: 12, fontWeight: 600, color: inviteMsg.ok ? 'var(--color-jade)' : '#E06A5A' }}>
              {inviteMsg.text}
            </span>
          )}
        </div>

        {/* Logout */}
        <button className="btn-primary" onClick={handleLogout} style={{ marginTop: 16, width: '100%', padding: '12px 0' }}>
          退出登录
        </button>
      </div>
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      flex: 1,
      padding: '12px 8px',
      background: 'rgba(0,0,0,0.3)',
      borderRadius: 'var(--radius-md)',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 20, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>{label}</div>
    </div>
  );
}

const S: Record<string, CSSProperties> = {
  root: {
    width: '100vw', height: '100vh',
    position: 'relative', overflow: 'auto',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
    paddingTop: 40, paddingBottom: 40,
  },
  bg: {
    position: 'fixed', inset: 0,
    backgroundImage: 'url(/assets-ui/table-bg.png)',
    backgroundSize: 'cover', backgroundPosition: 'center',
  },
  bgOverlay: {
    position: 'fixed', inset: 0,
    background: 'radial-gradient(ellipse 80% 60% at 50% 45%, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.6) 100%)',
  },
  content: {
    position: 'relative', zIndex: 2,
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    gap: 16, width: 380, maxWidth: '92vw',
    padding: 24,
    background: 'rgba(30,22,16,0.85)',
    borderRadius: 'var(--radius-xl)',
    backdropFilter: 'blur(12px)',
    border: '1px solid rgba(200,155,60,0.2)',
  },
  backBtn: {
    alignSelf: 'flex-start',
    padding: '4px 12px', fontSize: 13, fontWeight: 600,
    background: 'rgba(255,255,255,0.08)', border: 'none',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-text-light)',
    cursor: 'pointer',
  },
  avatarSection: { position: 'relative', marginTop: 8 },
  avatar: {
    width: 80, height: 80, borderRadius: 'var(--radius-round)',
    border: '3px solid var(--color-gold)',
    boxShadow: '0 4px 20px rgba(200,155,60,0.3)',
    objectFit: 'cover',
  },
  levelBadge: {
    position: 'absolute', bottom: -4, right: -4,
    padding: '2px 8px', fontSize: 11, fontWeight: 800,
    background: 'var(--color-gold)', color: 'var(--color-table-dark)',
    borderRadius: 'var(--radius-pill)',
  },
  title: {
    fontSize: 20, fontWeight: 800, color: 'var(--color-gold)',
    margin: 0, letterSpacing: 3,
  },
  field: {
    width: '100%', display: 'flex', flexDirection: 'column', gap: 6,
  },
  fieldLabel: {
    fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.5)',
  },
  fieldValue: {
    fontSize: 15, fontWeight: 700, color: 'var(--color-text-light)',
  },
  editBtn: {
    padding: '2px 10px', fontSize: 11, fontWeight: 600,
    background: 'rgba(200,155,60,0.15)', border: '1px solid rgba(200,155,60,0.3)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-gold)',
    cursor: 'pointer',
  },
  input: {
    flex: 1, padding: '6px 12px', fontSize: 14, fontWeight: 600,
    background: 'rgba(0,0,0,0.3)', border: '1.5px solid rgba(200,155,60,0.3)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-gold)',
    outline: 'none', fontFamily: 'var(--font-family)',
  },
  progressBar: {
    width: '100%', height: 8,
    background: 'rgba(255,255,255,0.1)',
    borderRadius: 4, overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, var(--color-gold), #FFD96B)',
    borderRadius: 4,
    transition: 'width 300ms ease',
  },
  statsGrid: {
    display: 'flex', gap: 8, width: '100%',
  },
};
