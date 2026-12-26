import type { CommentNode } from '../zshParser/ast';
import type { ControlComment } from './directive';
import { hasHydration } from './metadata';

export function directivesOf(node: CommentNode): ControlComment['directives'] {
  return hasHydration(node, 'controlComment') ? node.hydration.directives : [];
}
