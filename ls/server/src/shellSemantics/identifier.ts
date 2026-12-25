export function identifier(name: string): boolean {
  return (
    name.length > 0 &&
    [...name].every(
      (char, index) =>
        char === '_' ||
        (char >= 'a' && char <= 'z') ||
        (char >= 'A' && char <= 'Z') ||
        (index > 0 && char >= '0' && char <= '9'),
    )
  );
}
