import { pushStack, stackValues } from '../../util/stack';
import type { DocumentationProgress } from './progress';

export function finishSection(
  progress: DocumentationProgress,
  source: string,
): DocumentationProgress {
  const section = progress.section;

  if (!section) {
    return progress;
  }

  const range = { start: section.first.range.start, end: section.last.range.end };
  const raw = source.slice(range.start.offset, range.end.offset);

  const lines = Array.from(stackValues(section.text)).toReversed();
  const first = lines.findIndex((line) => line.trim() !== '');
  const last = lines.findLastIndex((line) => line.trim() !== '');
  const joined = first < 0 ? '' : lines.slice(first, last + 1).join('\n');
  const text = section.kind === 'example' ? joined : joined.trim();

  const base = { ...progress, section: null };

  switch (section.kind) {
    case 'reply':
      return {
        ...base,
        sections: { ...progress.sections, reply: { kind: 'docReply', range, raw, text } },
      };
    case 'returns':
      return {
        ...base,
        sections: { ...progress.sections, returns: { kind: 'docReturn', range, raw, text } },
      };
    case 'example':
      return {
        ...base,
        sections: {
          ...progress.sections,
          examples: pushStack({ kind: 'docExample', range, raw, text }, progress.sections.examples),
        },
      };
  }
}
