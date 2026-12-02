'use client';

import React, { useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';

export const AUTO_CURSOR_MARK = '\uE000BT_AUTO_CURSOR\uE000';

/**
 * Safe CodeBlock without any raw HTML injection. Renders an inline cursor slot if the code block is actively streaming.
 */
function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const hasCursor = code.includes(AUTO_CURSOR_MARK);
  const cleanDisplayCode = hasCursor ? code.replace(AUTO_CURSOR_MARK, '') : code;
  const segments = hasCursor ? code.split(AUTO_CURSOR_MARK) : [code];

  const handleCopy = () => {
    navigator.clipboard.writeText(cleanDisplayCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 code-block-surface border border-[#f4f1ea]/10 rounded-xl overflow-hidden shadow-lg">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#13141f] border-b border-[#f4f1ea]/8 text-xs text-[#a3a8b8]">
        <div className="flex items-center gap-2 font-mono">
          <FileCode2 size={14} className="text-[#f0b232]" />
          <span className="uppercase text-[11px] tracking-wider">{language || 'code'}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#f4f1ea]/8 hover:bg-[#f4f1ea]/14 text-[#f4f1ea] transition-colors"
        >
          {copied ? <Check size={12} className="text-[#10b981]" /> : <Copy size={12} />}
          <span className="text-[11px]">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-4 text-[13px] leading-relaxed font-mono text-[#ebe7de] overflow-x-auto bg-[#08090f]">
        <code>
          {hasCursor ? (
            <>
              {segments[0]}
              <span id="stream-cursor-slot" className="inline-auto-slot" aria-hidden="true" />
              {segments.slice(1).join('')}
            </>
          ) : (
            code
          )}
        </code>
      </pre>
    </div>
  );
}

/**
 * Heals unclosed **bold**, *italic*, inline `backticks`, and open ``` code fences
 * while typing character-by-character so raw syntax markers never flicker next to the auto.
 */
export function healStreamingProseTail(rawText: string, includeCursorMark: boolean): string {
  const sanitized = rawText.replaceAll(AUTO_CURSOR_MARK, '');
  if (!includeCursorMark) return sanitized;

  const fenceMatches = sanitized.match(/```/g) || [];
  if (fenceMatches.length % 2 === 1) {
    // Active open code block: insert cursor right at end of current code text, then close fence
    return `${sanitized}${AUTO_CURSOR_MARK}\n\`\`\``;
  }

  const lines = sanitized.split('\n');
  const lastIdx = lines.length - 1;
  const lastLine = lines[lastIdx] ?? '';

  // Check inline code first
  const backtickCount = (lastLine.match(/`/g) || []).length;
  if (backtickCount % 2 === 1) {
    lines[lastIdx] = `${lastLine}${AUTO_CURSOR_MARK}\``;
    return lines.join('\n');
  }

  // Strip list bullet prefix cleanly before checking emphasis markers
  const bulletAdjusted = lastLine.replace(/^\s*[-*]\s+/, '');
  const boldMatches = bulletAdjusted.match(/\*\*/g) || [];
  if (boldMatches.length % 2 === 1) {
    lines[lastIdx] = `${lastLine}${AUTO_CURSOR_MARK}**`;
    return lines.join('\n');
  }

  const withoutBold = bulletAdjusted.replace(/\*\*/g, '');
  const singleStarCount = (withoutBold.match(/\*/g) || []).length;
  if (singleStarCount % 2 === 1) {
    lines[lastIdx] = `${lastLine}${AUTO_CURSOR_MARK}*`;
    return lines.join('\n');
  }

  lines[lastIdx] = `${lastLine}${AUTO_CURSOR_MARK}`;
  return lines.join('\n');
}

function renderWithCursorSlot(text: string): React.ReactNode {
  if (!text.includes(AUTO_CURSOR_MARK)) return text;
  const parts = text.split(AUTO_CURSOR_MARK);
  return parts.map((chunk, idx) => (
    <React.Fragment key={idx}>
      {chunk}
      {idx < parts.length - 1 && (
        <span id="stream-cursor-slot" className="inline-auto-slot" aria-hidden="true" />
      )}
    </React.Fragment>
  ));
}

function renderInlineFormatting(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`|\*[^*\n]+?\*)/g);
  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={index} className="font-bold text-[#f4f1ea]">
          {renderWithCursorSlot(token.slice(2, -2))}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={index}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#f4f1ea]/10 text-[#ffd166] font-mono text-[12px]"
        >
          {renderWithCursorSlot(token.slice(1, -1))}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={index} className="italic text-[#f4f1ea]/95">
          {renderWithCursorSlot(token.slice(1, -1))}
        </em>
      );
    }
    return <React.Fragment key={index}>{renderWithCursorSlot(token)}</React.Fragment>;
  });
}

export function FormattedContent({
  content,
  showCursorSlot = false
}: {
  content: string;
  showCursorSlot?: boolean;
}) {
  const prepared = healStreamingProseTail(content, showCursorSlot);
  const parts = prepared.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-1.5 break-words text-[15px] leading-[1.7] text-[#ebe7de]">
      {parts.map((part, i) => {
        if (!part) return null;
        if (part.startsWith('```') && part.endsWith('```')) {
          const lines = part.slice(3, -3).split('\n');
          const lang = lines[0]?.trim() || 'code';
          const code = lines.slice(1).join('\n');
          return <CodeBlock key={i} language={lang} code={code} />;
        }

        const blockLines = part.split('\n');
        return (
          <div key={i} className="space-y-1.5">
            {blockLines.map((line, lineIdx) => {
              if (!line.trim()) {
                return <div key={lineIdx} className="h-1.5" />;
              }

              // Stand-alone cursor mark at start of fresh empty line
              if (line.trim() === AUTO_CURSOR_MARK) {
                return (
                  <p key={lineIdx}>
                    <span id="stream-cursor-slot" className="inline-auto-slot" aria-hidden="true" />
                  </p>
                );
              }

              if (line.startsWith('### ')) {
                return (
                  <h4 key={lineIdx} className="text-base font-bold text-[#f4f1ea] mt-2">
                    {renderInlineFormatting(line.replace('### ', ''))}
                  </h4>
                );
              }
              if (line.startsWith('## ')) {
                return (
                  <h3 key={lineIdx} className="text-lg font-bold text-[#f4f1ea] mt-2.5">
                    {renderInlineFormatting(line.replace('## ', ''))}
                  </h3>
                );
              }

              if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
                return (
                  <div key={lineIdx} className="flex items-start gap-2.5 pl-2">
                    <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#f0b232] shrink-0" />
                    <span>{renderInlineFormatting(line.trim().slice(2))}</span>
                  </div>
                );
              }

              return <p key={lineIdx}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
