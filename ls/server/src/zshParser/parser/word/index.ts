export { isAssignmentPrefix, readAssignmentSyntax } from './assignmentPrefix';
export { readWordNode } from './composite';
export { isParenthesizedWordStart, isProcessSubstitutionStart } from './composite/token';
export { createWordNode } from './single';
export { createWordNodeFromWordSlice } from './slice';
export { createVariableNameNode, isVariableName } from './variableName';
