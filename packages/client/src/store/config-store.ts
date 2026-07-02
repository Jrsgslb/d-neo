import { create } from 'zustand';
import type { PublicGameConfig } from '@ddz/shared';
import { DEFAULT_GAME_CONFIG, PUBLIC_CONFIG_KEYS } from '@ddz/shared';

// 服务端不可达时的兜底值（与服务端默认一致）
function fallbackConfig(): PublicGameConfig {
  const pub = {} as Record<string, unknown>;
  for (const key of PUBLIC_CONFIG_KEYS) pub[key] = DEFAULT_GAME_CONFIG[key];
  return pub as unknown as PublicGameConfig;
}

interface ConfigStoreState {
  config: PublicGameConfig;
  loaded: boolean;
  fetchConfig: () => Promise<void>;
}

export const useConfigStore = create<ConfigStoreState>((set, get) => ({
  config: fallbackConfig(),
  loaded: false,

  fetchConfig: async () => {
    if (get().loaded) return;
    try {
      const res = await fetch('/api/config/public');
      if (!res.ok) return;
      const body = await res.json() as { success: boolean; data: PublicGameConfig };
      if (body.success) set({ config: body.data, loaded: true });
    } catch {
      // 网络失败保持兜底配置，下次进入页面可重试
    }
  },
}));
