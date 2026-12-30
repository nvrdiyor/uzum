import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const directory = '/opt/savdoiq-translate';
const python = directory + '/venv/bin/python';
const script = resolve('deploy/translate.py');

export function hasTranslator() {
  return process.env.NODE_ENV !== 'test' && existsSync(python) && existsSync(script)
    && existsSync(directory + '/model/model.bin') && existsSync(directory + '/model.en-uz.spm');
}

// Only generated prose goes to the local subprocess. Never pass session data or API environment variables.
export function translateUzbek(sentence: string, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(python, ['-I', '-B', script], {
      signal, cwd: directory, timeout: 12000, maxBuffer: 8192,
      env: { LANG: 'C.UTF-8', OMP_NUM_THREADS: '2', OPENBLAS_NUM_THREADS: '1' },
      ...(process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : {}),
    }, (error, out) => error ? reject(error) : resolve(out.trim()));
    child.stdin?.on('error', reject);
    child.stdin?.end(sentence);
  });
}
