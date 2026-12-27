import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createMonitor, DEFAULT_THRESHOLD } from './monitor.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [capability = 'llm-completion', interval = '60000'] = process.argv.slice(2);
  const milliseconds = Number(interval);
  if (!Number.isSafeInteger(milliseconds) || milliseconds < 0 || milliseconds > 2_147_483_647) {
    throw new Error('Poll interval must be a nonnegative integer in milliseconds');
  }
  const poll = createMonitor({ capability, threshold: Number(process.env.HEADWIND_THRESHOLD ?? DEFAULT_THRESHOLD) });
  for (;;) {
    console.log(JSON.stringify(await poll()));
    if (!milliseconds) break;
    await delay(milliseconds);
  }
}
