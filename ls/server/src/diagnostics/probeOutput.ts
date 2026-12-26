export type ProbeStream = 'stdout' | 'stderr';

/** 両方のストリームを上限に計上し、プロトコルを含む標準出力だけを保持する。 */
export function probeOutput(maxBytes: number) {
  const received: { bytes: number; readonly stdout: Buffer[] } = { bytes: 0, stdout: [] };

  function append(stream: ProbeStream, buffer: Buffer): boolean {
    received.bytes += buffer.length;

    if (received.bytes > maxBytes) {
      return false;
    }

    if (stream === 'stdout') {
      received.stdout.push(buffer);
    }

    return true;
  }

  function text(): string {
    return Buffer.concat(received.stdout).toString('utf8');
  }

  return { append, text };
}
