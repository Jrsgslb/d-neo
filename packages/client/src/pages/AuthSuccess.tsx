import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useUserStore } from '../store/user-store';

export default function AuthSuccess() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setToken = useUserStore((s) => s.setToken);
  const fetchMe = useUserStore((s) => s.fetchMe);

  useEffect(() => {
    const token = params.get('token');
    if (token) {
      setToken(token);
      fetchMe().then(() => navigate('/', { replace: true }));
    } else {
      navigate('/', { replace: true });
    }
  }, []);

  return (
    <div style={{
      width: '100vw', height: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--color-table-dark)', color: 'var(--color-gold)',
      fontSize: 18, fontWeight: 700,
    }}>
      登录中...
    </div>
  );
}
