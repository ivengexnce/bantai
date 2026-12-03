import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

// Resolve TypeScript compiler from workspace root node_modules without spawning per-block tsc processes
const tsPath = path.resolve(__dirname, '..', '..', 'node_modules', 'typescript');
const ts = require(tsPath);

const LANG_TO_KIND = {
  ts: ts.ScriptKind.TS,
  typescript: ts.ScriptKind.TS,
  tsx: ts.ScriptKind.TSX,
  js: ts.ScriptKind.JS,
  javascript: ts.ScriptKind.JS,
  jsx: ts.ScriptKind.JSX
};

function checkBlock(block) {
  const langKey = String(block.lang || '').toLowerCase();
  const scriptKind = LANG_TO_KIND[langKey] ?? ts.ScriptKind.TS;
  const filename = `snippet.${langKey || 'ts'}`;

  const sf = ts.createSourceFile(filename, String(block.code || ''), ts.ScriptTarget.Latest, true, scriptKind);
  const diags = Array.isArray(sf.parseDiagnostics) ? sf.parseDiagnostics : [];

  if (diags.length === 0) {
    return { id: block.id, ok: true, errors: [] };
  }

  const errors = diags.slice(0, 5).map(d => {
    const pos = typeof d.start === 'number' ? sf.getLineAndCharacterOfPosition(d.start) : { line: 0, character: 0 };
    const msg = ts.flattenDiagnosticMessageText(d.messageText, ' ');
    return `Line ${pos.line + 1}:${pos.character + 1}: ${msg}`;
  });
  return { id: block.id, ok: false, errors };
}

try {
  const raw = fs.readFileSync(0, 'utf8').trim();
  const blocks = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(blocks)) {
    throw new Error('Expected JSON array of code blocks on stdin.');
  }
  const results = blocks.map(checkBlock);
  process.stdout.write(JSON.stringify(results));
} catch (err) {
  process.stderr.write(String(err && err.stack ? err.stack : err));
  process.exit(1);
}
