export function diagnosticPosition({
  code,
  range,
}: {
  readonly code?: string;
  readonly range: { readonly start: { readonly line: number } };
}) {
  return { code, line: range.start.line };
}
