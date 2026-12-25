export type { AssignmentSyntax } from './assignmentPrefix';
export { isAssignmentPrefix, readAssignmentSyntax } from './assignmentPrefix';
export { createWordNodeFromWordSlice } from './slice';
export { createVariableNameNode, isVariableName } from './variableName';

export { readWordNode } from './composite';
export { isParenthesizedWordStart, isProcessSubstitutionStart } from './composite/token';
export { createWordNode } from './single';
