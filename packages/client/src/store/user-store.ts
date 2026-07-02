import { create } from 'zustand';

export interface UserProfile {
  id: number;
  username: string;
  name: string;
  avatarUrl: string;
  trustLevel: number;
  isAdmin: boolean;
  gender: number;
  level: number;
  levelTitle: string;
  exp: number;
  nextLevelExp: number;
  coins: number;
  signStreak: number;
  lastSignDate: string | null;
  gamesPlayed: number;
  gamesWon: number;
}

interface UserStoreState {
  user: UserProfile | null;
  token: string | null;
  isLoggedIn: boolean;
  loading: boolean;

  setToken: (token: string) => void;
  setUser: (user: UserProfile) => void;
  logout: () => void;
  fetchMe: () => Promise<void>;
  signIn: () => Promise<{ coinsEarned: number; streak: number } | null>;
  updateProfile: (updates: { gender?: number; name?: string }) => Promise<void>;
}

const API_BASE = '/api';

function savedToken(): string | null {
  return localStorage.getItem('ddz-token');
}

export const useUserStore = create<UserStoreState>((set, get) => ({
  user: null,
  token: savedToken(),
  isLoggedIn: false,
  loading: false,

  setToken: (token) => {
    localStorage.setItem('ddz-token', token);
    set({ token });
  },

  setUser: (user) => set({ user, isLoggedIn: true }),

  logout: () => {
    localStorage.removeItem('ddz-token');
    set({ user: null, token: null, isLoggedIn: false });
  },

  fetchMe: async () => {
    const { token } = get();
    if (!token) return;
    set({ loading: true });
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem('ddz-token');
          set({ token: null, user: null, isLoggedIn: false, loading: false });
        }
        return;
      }
      const user = await res.json() as UserProfile;
      set({ user, isLoggedIn: true, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  signIn: async () => {
    const { token } = get();
    if (!token) return null;
    try {
      const res = await fetch(`${API_BASE}/sign`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = await res.json() as { coinsEarned: number; streak: number; profile: UserProfile };
      set({ user: data.profile });
      return { coinsEarned: data.coinsEarned, streak: data.streak };
    } catch {
      return null;
    }
  },

  updateProfile: async (updates) => {
    const { token } = get();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/auth/profile`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const user = await res.json() as UserProfile;
        set({ user });
      }
    } catch {}
  },
}));
