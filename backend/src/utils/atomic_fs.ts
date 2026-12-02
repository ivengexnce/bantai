import fs from 'fs';
import path from 'path';

let writeSeq = 0;

/**
 * Atomically writes raw UTF-8 text using a temp file + rename with a Windows lock fallback.
 */
export function writeTextAtomic(filePath: string, content: string, mode = 0o600): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.tmp.${process.pid}.${++writeSeq}`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode });
  try {
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.writeFileSync(filePath, content, { encoding: 'utf8', mode });
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup failure on locked filesystems
    }
  }
}

/**
 * Atomically serializes JSON to disk.
 */
export function writeJsonAtomic(filePath: string, payload: unknown, pretty = true, mode = 0o600): void {
  const json = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
  writeTextAtomic(filePath, json, mode);
}
