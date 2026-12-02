import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { config } from '../../config/env';

const execFileAsync = promisify(execFile);

export interface LocalVoiceDescriptor {
  voice_id: string;
  name: string;
  gender: 'male' | 'female';
  locale: string;
  accent: string;
  description: string;
  defaultRate: number;
  engine: 'local-os' | 'web-speech';
  available: boolean;
  osVoiceHints: string[];
}

interface InstalledOsVoice {
  name: string;
  culture: string;
  gender: string;
}

const BUILT_IN_LOCAL_VOICES: LocalVoiceDescriptor[] = [
  {
    voice_id: 'bantai-bhai',
    name: 'BANTAI Bhai (Mumbai Street)',
    gender: 'male',
    locale: 'en-IN',
    accent: 'Indian English',
    description: 'Grounded, street-smart companion voice powered locally on-device with zero API keys.',
    defaultRate: 1.0,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Ravi', 'Prabhat', 'Hemant', 'Mark', 'David', 'Daniel', 'en-IN', 'en-US']
  },
  {
    voice_id: 'bantai-chhotu',
    name: 'Chhotu Crisp (Fast Helper)',
    gender: 'male',
    locale: 'en-IN',
    accent: 'Indian English',
    description: 'Crisp, upbeat developer readback voice optimized for quick technical responses.',
    defaultRate: 1.12,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Ravi', 'David', 'Daniel', 'Alex', 'en-IN', 'en-GB']
  },
  {
    voice_id: 'bantai-hazel',
    name: 'Hazel Clear (Studio)',
    gender: 'female',
    locale: 'en-GB',
    accent: 'British English',
    description: 'Clear, balanced British narrator voice routed through local system synthesis.',
    defaultRate: 1.0,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Microsoft Hazel', 'Serena', 'Kate', 'en-GB']
  },
  {
    voice_id: 'bantai-zira',
    name: 'Zira Focus (Studio)',
    gender: 'female',
    locale: 'en-US',
    accent: 'American English',
    description: 'Clean, articulate narrator calibrated for long documentation and summaries.',
    defaultRate: 1.0,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Microsoft Zira', 'Samantha', 'Jenny', 'Aria', 'en-US']
  },
  {
    voice_id: 'bantai-kaveri',
    name: 'Kaveri Hinglish (Bilingual)',
    gender: 'female',
    locale: 'hi-IN',
    accent: 'Hindi / Hinglish',
    description: 'Warm bilingual Hindi & Indian-English female narrator profile.',
    defaultRate: 0.98,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Heera', 'Kalpana', 'Swara', 'Neerja', 'Hazel', 'Zira', 'hi-IN', 'en-IN']
  },
  {
    voice_id: 'bantai-aarav',
    name: 'Aarav Hinglish (Bilingual)',
    gender: 'male',
    locale: 'hi-IN',
    accent: 'Hindi / Hinglish',
    description: 'Composed bilingual Hindi & Indian-English male narrator profile.',
    defaultRate: 1.0,
    engine: 'local-os',
    available: true,
    osVoiceHints: ['Hemant', 'Madhur', 'Ravi', 'David', 'hi-IN', 'en-IN']
  }
];

// Static PowerShell scripts encoded as UTF-16LE Base64 so no user input ever enters script source.
const WIN32_LIST_VOICES_SCRIPT = [
  'Add-Type -AssemblyName System.Speech',
  '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
  '$voices = @($s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { @{ name = $_.VoiceInfo.Name; culture = $_.VoiceInfo.Culture.Name; gender = $_.VoiceInfo.Gender.ToString().ToLowerInvariant() } })',
  '$s.Dispose()',
  'if ($voices.Count -eq 0) { "[]" } else { $voices | ConvertTo-Json -Compress }'
].join('\n');

const WIN32_SYNTH_SCRIPT = [
  'Add-Type -AssemblyName System.Speech',
  '[Console]::InputEncoding = [System.Text.Encoding]::UTF8',
  '$text = [Console]::In.ReadToEnd()',
  'if ([string]::IsNullOrWhiteSpace($text)) { exit 2 }',
  '$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer',
  '$ms = New-Object System.IO.MemoryStream',
  'try {',
  '  $synth.SetOutputToWaveStream($ms)',
  '  $rateVal = 0',
  '  [void][int]::TryParse($env:BANTAI_TTS_RATE, [ref]$rateVal)',
  '  $synth.Rate = [Math]::Max(-10, [Math]::Min(10, $rateVal))',
  '  $selected = $false',
  '  $preferred = $env:BANTAI_TTS_VOICE',
  '  if (-not [string]::IsNullOrWhiteSpace($preferred)) {',
  '    try { $synth.SelectVoice($preferred); $selected = $true } catch {}',
  '  }',
  '  if (-not $selected) {',
  '    $genderHint = if ($env:BANTAI_TTS_GENDER -eq "female") { [System.Speech.Synthesis.VoiceGender]::Female } else { [System.Speech.Synthesis.VoiceGender]::Male }',
  '    try { $synth.SelectVoiceByHints($genderHint) } catch {}',
  '  }',
  '  $synth.Speak($text)',
  '  $bytes = $ms.ToArray()',
  '  [Console]::Out.Write([Convert]::ToBase64String($bytes))',
  '} finally {',
  '  $synth.Dispose()',
  '  $ms.Dispose()',
  '}'
].join('\n');

const WIN32_LIST_B64 = Buffer.from(WIN32_LIST_VOICES_SCRIPT, 'utf16le').toString('base64');
const WIN32_SYNTH_B64 = Buffer.from(WIN32_SYNTH_SCRIPT, 'utf16le').toString('base64');

function sanitizeSpeechText(text: string): string {
  // Strip unsafe ASCII control bytes while preserving newlines/tabs and Unicode Hinglish text
  return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

export class LocalVoiceService {
  private cachedOsVoices: InstalledOsVoice[] | null = null;
  private cacheTimestamp = 0;
  private cachedLinuxBin: string | null | undefined = undefined;
  private readonly cacheTtlMs = 60_000;

  private async detectLinuxBinary(): Promise<string | null> {
    if (this.cachedLinuxBin !== undefined) return this.cachedLinuxBin;
    for (const candidate of ['espeak-ng', 'espeak']) {
      try {
        await execFileAsync('which', [candidate], { timeout: 2000 });
        this.cachedLinuxBin = candidate;
        return candidate;
      } catch {
        // try next binary
      }
    }
    this.cachedLinuxBin = null;
    return null;
  }

  private async detectInstalledOsVoices(): Promise<InstalledOsVoice[]> {
    const now = Date.now();
    if (this.cachedOsVoices && now - this.cacheTimestamp < this.cacheTtlMs) {
      return this.cachedOsVoices;
    }

    if (config.localTtsEngine === 'browser') {
      this.cachedOsVoices = [];
      this.cacheTimestamp = now;
      return [];
    }

    try {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-EncodedCommand', WIN32_LIST_B64],
          { timeout: 6000, maxBuffer: 1024 * 1024 }
        );
        const trimmed = stdout.trim();
        if (trimmed) {
          const parsed = JSON.parse(trimmed);
          const list = Array.isArray(parsed) ? parsed : [parsed];
          this.cachedOsVoices = list
            .filter(v => v && typeof v.name === 'string')
            .map(v => ({
              name: String(v.name),
              culture: String(v.culture || 'en-US'),
              gender: v.gender === 'female' ? 'female' : 'male'
            }));
          this.cacheTimestamp = now;
          return this.cachedOsVoices;
        }
      } else if (process.platform === 'darwin') {
        const { stdout } = await execFileAsync('say', ['-v', '?'], { timeout: 4000 });
        const parsed: InstalledOsVoice[] = [];
        for (const line of stdout.split(/\r?\n/)) {
          const match = line.match(/^([^\s]+(?:\s+[^\s]+)*?)\s{2,}([a-zA-Z_-]+)\s+#/);
          if (match) {
            parsed.push({
              name: match[1].trim(),
              culture: match[2].replace('_', '-'),
              gender: /samantha|karen|serena|victoria|kate|moira|veena|lekha|tessa/i.test(match[1]) ? 'female' : 'male'
            });
          }
        }
        this.cachedOsVoices = parsed;
        this.cacheTimestamp = now;
        return parsed;
      }
    } catch {
      // Fallback gracefully to catalog metadata without failing /voices
    }

    this.cachedOsVoices = [];
    this.cacheTimestamp = now;
    return [];
  }

  private resolveMatchingOsVoiceName(
    hints: string[],
    gender: 'male' | 'female',
    installed: InstalledOsVoice[]
  ): string {
    if (installed.length === 0) return '';

    for (const hint of hints) {
      const h = hint.toLowerCase();
      const byName = installed.find(v => v.name.toLowerCase().includes(h));
      if (byName) return byName.name;
      const byCulture = installed.find(v => v.culture.toLowerCase().startsWith(h) && v.gender === gender);
      if (byCulture) return byCulture.name;
    }

    const byGender = installed.find(v => v.gender === gender);
    return byGender ? byGender.name : installed[0].name;
  }

  public getEngineLabel(): string {
    if (config.localTtsEngine === 'browser') return 'web-speech-neural';
    if (process.platform === 'win32') return 'windows-sapi5-local';
    if (process.platform === 'darwin') return 'macos-say-local';
    return 'linux-speech-local';
  }

  /**
   * Lists BANTAI's zero-API-key local voices combined with any discovered OS speech voices.
   */
  public async getVoices(): Promise<{
    voices: LocalVoiceDescriptor[];
    source: string;
    zeroKeyLocal: boolean;
    serverSynthesisAvailable: boolean;
    osVoices: InstalledOsVoice[];
  }> {
    const installed = await this.detectInstalledOsVoices();
    const serverSynthesisAvailable =
      config.localTtsEngine !== 'browser' &&
      (process.platform === 'win32' ||
        process.platform === 'darwin' ||
        Boolean(await this.detectLinuxBinary()));

    const osBackedExtras: LocalVoiceDescriptor[] = installed.map((v, idx) => ({
      voice_id: `os-${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || idx}`,
      name: v.name,
      gender: v.gender === 'female' ? 'female' : 'male',
      locale: v.culture,
      accent: v.culture,
      description: `Installed OS speech voice (${v.culture}) running completely offline.`,
      defaultRate: 1.0,
      engine: 'local-os',
      available: true,
      osVoiceHints: [v.name]
    }));

    return {
      voices: [...BUILT_IN_LOCAL_VOICES, ...osBackedExtras],
      source: this.getEngineLabel(),
      zeroKeyLocal: true,
      serverSynthesisAvailable,
      osVoices: installed
    };
  }

  /**
   * Synthesizes spoken audio (WAV) locally using OS speech synthesis with zero third-party keys.
   */
  public async synthesize(
    text: string,
    voiceId?: string,
    rateOverride?: number,
    genderOverride?: 'male' | 'female'
  ): Promise<{ audio: ArrayBuffer; contentType: string; voiceUsed: string; engine: string }> {
    const cleanText = sanitizeSpeechText(text);
    if (!cleanText) {
      throw new Error('Cannot synthesize empty speech text.');
    }

    if (config.localTtsEngine === 'browser') {
      throw new Error('Local server TTS is disabled (LOCAL_TTS_ENGINE=browser); use browser Web Speech.');
    }

    const catalog = await this.getVoices();
    const selectedProfile =
      (voiceId
        ? catalog.voices.find(v => v.voice_id === voiceId || v.name.toLowerCase() === voiceId.toLowerCase())
        : undefined) ||
      catalog.voices.find(v => genderOverride && v.gender === genderOverride) ||
      BUILT_IN_LOCAL_VOICES[0];

    const effectiveGender = genderOverride || selectedProfile.gender;
    const effectiveRate = Math.min(2.0, Math.max(0.5, rateOverride ?? selectedProfile.defaultRate ?? 1.0));
    const matchedOsVoice = this.resolveMatchingOsVoiceName(
      selectedProfile.osVoiceHints,
      effectiveGender,
      catalog.osVoices
    );

    if (process.platform === 'win32') {
      const sapiRate = Math.max(-10, Math.min(10, Math.round((effectiveRate - 1.0) * 6)));
      const buf = await new Promise<Buffer>((resolve, reject) => {
        const child = execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-EncodedCommand', WIN32_SYNTH_B64],
          {
            timeout: 20_000,
            maxBuffer: 25 * 1024 * 1024,
            env: {
              ...process.env,
              BANTAI_TTS_RATE: String(sapiRate),
              BANTAI_TTS_VOICE: matchedOsVoice,
              BANTAI_TTS_GENDER: effectiveGender
            }
          },
          (err, stdout, stderr) => {
            if (err) {
              return reject(new Error(`Windows speech synthesizer unavailable: ${stderr || err.message}`));
            }
            const wavBuf = Buffer.from(stdout.trim(), 'base64');
            if (wavBuf.length < 44) {
              return reject(new Error('Windows speech synthesizer returned empty audio stream.'));
            }
            resolve(wavBuf);
          }
        );
        child.stdin?.end(cleanText, 'utf8');
      });

      return {
        audio: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
        contentType: 'audio/wav',
        voiceUsed: matchedOsVoice || selectedProfile.name,
        engine: 'windows-sapi5-local'
      };
    }

    if (process.platform === 'darwin') {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bantai-tts-'));
      const outPath = path.join(tmpDir, 'speech.wav');
      try {
        const wpm = Math.round(180 * effectiveRate);
        const args = ['-r', String(wpm), '-o', outPath, '--data-format=LEI16@22050'];
        if (matchedOsVoice) args.push('-v', matchedOsVoice);
        args.push('-f', '-');

        await new Promise<void>((resolve, reject) => {
          const child = execFile('say', args, { timeout: 20_000 }, err => {
            if (err) return reject(err);
            resolve();
          });
          child.stdin?.end(cleanText, 'utf8');
        });

        const wavBuf = await fs.readFile(outPath);
        return {
          audio: wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength) as ArrayBuffer,
          contentType: 'audio/wav',
          voiceUsed: matchedOsVoice || selectedProfile.name,
          engine: 'macos-say-local'
        };
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    const linuxBin = await this.detectLinuxBinary();
    if (linuxBin) {
      const wpm = Math.max(90, Math.min(350, Math.round(175 * effectiveRate)));
      const variant = effectiveGender === 'female' ? 'en+f3' : 'en+m3';
      const wavBuf = await new Promise<Buffer>((resolve, reject) => {
        const child = execFile(
          linuxBin,
          ['-v', variant, '-s', String(wpm), '--stdout', '--stdin'],
          { encoding: 'buffer', timeout: 20_000, maxBuffer: 25 * 1024 * 1024 },
          (err, stdout) => {
            if (err) return reject(err);
            resolve(Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout));
          }
        );
        child.stdin?.end(cleanText, 'utf8');
      });

      return {
        audio: wavBuf.buffer.slice(wavBuf.byteOffset, wavBuf.byteOffset + wavBuf.byteLength) as ArrayBuffer,
        contentType: 'audio/wav',
        voiceUsed: `${linuxBin}:${variant}`,
        engine: linuxBin
      };
    }

    throw new Error('No local OS speech synthesizer found on host; switch to browser Web Speech Neural.');
  }
}

export const localVoiceService = new LocalVoiceService();
