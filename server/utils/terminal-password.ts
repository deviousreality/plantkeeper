import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import type { Readable } from 'node:stream';

type TerminalInput = Readable & { isTTY?: boolean; setRawMode?: (mode: boolean) => unknown };
type TerminalOutput = Writable & { isTTY?: boolean };

export async function readHiddenPassword(
  prompt: string,
  input: TerminalInput,
  output: TerminalOutput
): Promise<string> {
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Password input requires an interactive terminal');
  }
  const muted = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  // Node's Readable and readline stream types disagree with the project's TypeScript version.
  const reader = createInterface({ input: input as unknown as NodeJS.ReadableStream, output: muted, terminal: true });
  output.write(prompt);
  try {
    return await new Promise<string>((resolve, reject) => {
      reader.once('SIGINT', () => reject(new Error('Password input cancelled')));
      reader.once('close', () => reject(new Error('Password input closed')));
      reader.question('', resolve);
    });
  } finally {
    reader.close();
    output.write('\n');
  }
}
