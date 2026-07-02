import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  target: 'node20',
  clean: true,
  sourcemap: true,
  // workspace 包是 TS 源码，必须打进产物；其余依赖保持 external
  noExternal: ['@ddz/shared'],
});
