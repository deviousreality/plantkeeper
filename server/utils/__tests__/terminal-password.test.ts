// @vitest-environment node
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { readHiddenPassword } from '../terminal-password';

describe('hidden terminal password input', () => {
  it('accepts Unicode input without echoing it and restores terminal mode', async () => {
    const setRawMode = vi.fn();
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode });
    const output = Object.assign(new PassThrough(), { isTTY: true });
    let displayed = '';
    output.on('data', (chunk: Buffer) => {
      displayed += chunk.toString();
    });

    const password = readHiddenPassword('Password: ', input, output);
    input.write('sensitive 🌱 phrase\r');
    expect(await password).toBe('sensitive 🌱 phrase');
    expect(displayed).toBe('Password: \n');
    expect(setRawMode).toHaveBeenCalledWith(true);
    expect(setRawMode).toHaveBeenLastCalledWith(false);
  });

  it('refuses non-interactive input', async () => {
    await expect(readHiddenPassword('Password: ', new PassThrough(), new PassThrough())).rejects.toThrow(
      'interactive terminal'
    );
  });

  it('restores terminal mode when password input is cancelled', async () => {
    const setRawMode = vi.fn();
    const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode });
    const output = Object.assign(new PassThrough(), { isTTY: true });
    const password = readHiddenPassword('Password: ', input, output);
    input.write('\x03');
    await expect(password).rejects.toThrow('cancelled');
    expect(setRawMode).toHaveBeenLastCalledWith(false);
  });
});
