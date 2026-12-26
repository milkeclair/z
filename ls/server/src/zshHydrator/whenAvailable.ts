function unavailableFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR')
  );
}

/** 消失・種類の変化だけを対象外とする。解析処理はこの境界へ含めない。 */
export function whenAvailable<Result>(read: () => Result): Result | null {
  try {
    return read();
  } catch (error) {
    if (unavailableFile(error)) {
      return null;
    }

    throw error;
  }
}
