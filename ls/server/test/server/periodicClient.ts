import fs from 'node:fs';
import path from 'node:path';
import { createLspClient } from './client';

export function createPeriodicClient(root: string) {
  const filename = path.join(root, 'ticks.log');
  const preload = path.join(root, 'periodic-clock.cjs');
  fs.writeFileSync(filename, '');
  fs.writeFileSync(
    preload,
    [
      "const fs = require('node:fs');",
      'const original = global.setInterval;',
      'global.setInterval = (callback, delay, ...args) => {',
      '  if (delay !== 60000) return original(callback, delay, ...args);',
      '  return original(() => {',
      '    try { callback(...args); }',
      `    finally { fs.appendFileSync(${JSON.stringify(filename)}, "tick\\n"); }`,
      '  }, 100);',
      '};',
    ].join('\n'),
  );

  return {
    client: createLspClient({ rejectWatchRegistration: false, preload }),
    ticks: () => fs.readFileSync(filename, 'utf8').length,
  };
}
