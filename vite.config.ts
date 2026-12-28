import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

/** The commit being built, shown on the About card so you can tell which version a phone is running. */
function commit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

/** Today's local date as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default defineConfig({
  define: {
    __BUILD__: JSON.stringify({ commit: commit(), date: today() }),
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
