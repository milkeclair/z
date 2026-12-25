import fs from 'node:fs';
import path from 'node:path';
import { createLspClient } from './client';

export function createObservedClient(root: string) {
  const filename = path.join(root, 'parsed.jsonl');
  const preload = path.join(root, 'observe.cjs');
  fs.writeFileSync(filename, '');
  fs.writeFileSync(
    preload,
    [
      "const fs = require('node:fs');",
      'const hydration = require(' +
        JSON.stringify(path.resolve(__dirname, '../../dist/zshHydrator/fileHydration.js')) +
        ');',
      'const original = hydration.createZshFileHydration;',
      'hydration.createZshFileHydration = input => {',
      '  const result = original(input);',
      '  fs.appendFileSync(' +
        JSON.stringify(filename) +
        ', JSON.stringify({ sourceFile: input.sourceFile, content: input.content }) + "\\n");',
      '  return result;',
      '};',
    ].join('\n'),
  );

  return {
    client: createLspClient({ rejectWatchRegistration: false, preload }),
    parsed: () => fs.readFileSync(filename, 'utf8').split('\n').filter(Boolean),
  };
}
