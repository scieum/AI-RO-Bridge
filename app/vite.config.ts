import { realpathSync } from 'node:fs';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import type { UserConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  // node_modules가 다른 폴더를 가리키는 정션일 때도 개발 서버가 pdf.js worker 파일을 줄 수 있게(handoff '환경 주의').
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')] } },
  test: { environment: 'node' },
} as UserConfig);
