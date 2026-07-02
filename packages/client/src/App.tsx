import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Lobby from './pages/Lobby';
import Room from './pages/Room';
import Game from './pages/Game';
import Admin from './pages/Admin';
import Profile from './pages/Profile';
import Leaderboard from './pages/Leaderboard';
import AuthSuccess from './pages/AuthSuccess';
import IntroOverlay from './components/IntroOverlay';
import { useUserStore } from './store/user-store';

export default function App() {
  const token = useUserStore((s) => s.token);
  const fetchMe = useUserStore((s) => s.fetchMe);
  const location = useLocation();

  useEffect(() => {
    if (token) fetchMe();
  }, [token]);

  // Intro only on the lobby route
  const showIntro = location.pathname === '/';

  return (
    <>
      {showIntro && <IntroOverlay />}
      <Routes>
        <Route path="/" element={<Lobby />} />
        <Route path="/room/:roomCode" element={<Room />} />
        <Route path="/game/:roomCode" element={<Game />} />
        <Route path="/join/:roomCode" element={<JoinRedirect />} />
        <Route path="/admin" element={<AdminGuard><Admin /></AdminGuard>} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/auth/success" element={<AuthSuccess />} />
      </Routes>
    </>
  );
}

// 管理员路由守卫：未登录直接回大厅；已登录但资料未加载完先等待，非管理员回大厅
function AdminGuard({ children }: { children: React.ReactNode }) {
  const token = useUserStore((s) => s.token);
  const user = useUserStore((s) => s.user);

  if (!token) return <Navigate to="/" replace />;
  if (!user) return null;
  if (!user.isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function JoinRedirect() {
  const roomCode = window.location.pathname.split('/join/')[1] || '';
  return <Navigate to={`/room/${roomCode}`} replace />;
}
