'use client';

import React from 'react';

function renderInlineFormatted(text: string): React.ReactNode[] {
  // Regex matches **bold**, `code`, or ₹currency amounts
  const tokenRegex = /(\*\*.*?\*\*|`.*?`|₹\s*[\d,]+(?:\.\d+)?)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // Check bold **...**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-bold text-[#222222]">
          {renderInlineFormatted(inner)}
        </strong>
      );
    }

    // Check inline code `...`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const inner = part.slice(1, -1);
      return (
        <code
          key={idx}
          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F2EEE8] text-[#805025] border border-[#E5DFD7]"
        >
          {inner}
        </code>
      );
    }

    // Check Currency ₹...
    if (/^₹\s*[\d,]+(?:\.\d+)?$/.test(part)) {
      return (
        <span
          key={idx}
          className="font-mono tabular-nums font-bold text-[#222222] tracking-tight"
        >
          {part}
        </span>
      );
    }

    // Replace any dangling accidental double asterisks if any
    const sanitized = part.replace(/\*\*/g, '');
    return <span key={idx}>{sanitized}</span>;
  });
}

interface NumberedStep {
  title: string;
  subItems: string[];
}

interface Block {
  type: 'heading' | 'paragraph' | 'bullet-list' | 'ordered-list';
  text?: string;
  bulletItems?: string[];
  orderedSteps?: NumberedStep[];
}

export const CopilotMessageRenderer: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;

  const rawLines = text.split('\n');
  const blocks: Block[] = [];

  let currentOrderedList: NumberedStep[] | null = null;
  let currentBulletList: string[] | null = null;

  const flushOrderedList = () => {
    if (currentOrderedList && currentOrderedList.length > 0) {
      blocks.push({ type: 'ordered-list', orderedSteps: currentOrderedList });
      currentOrderedList = null;
    }
  };

  const flushBulletList = () => {
    if (currentBulletList && currentBulletList.length > 0) {
      blocks.push({ type: 'bullet-list', bulletItems: currentBulletList });
      currentBulletList = null;
    }
  };

  const flushAllLists = () => {
    flushOrderedList();
    flushBulletList();
  };

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();

    // Empty line handling
    if (!trimmed) {
      // Lookahead: If an ordered list is open and subsequent non-empty line is numbered, bullet, or continuation, KEEP IT OPEN
      if (currentOrderedList) {
        let nextNonEmpty = '';
        for (let j = i + 1; j < rawLines.length; j++) {
          if (rawLines[j].trim()) {
            nextNonEmpty = rawLines[j].trim();
            break;
          }
        }
        const isNextNumbered = /^\d+[.)]\s+(.*)$/.test(nextNonEmpty);
        const isNextBullet = /^[-*•⁃‣◦▪▫–—]\s+(.*)$/.test(nextNonEmpty);
        if (isNextNumbered || isNextBullet) {
          continue; // keep currentOrderedList alive across blank lines
        }
      }

      // If in bullet list and next is bullet
      if (currentBulletList) {
        let nextNonEmpty = '';
        for (let j = i + 1; j < rawLines.length; j++) {
          if (rawLines[j].trim()) {
            nextNonEmpty = rawLines[j].trim();
            break;
          }
        }
        if (/^[-*•⁃‣◦▪▫–—]\s+(.*)$/.test(nextNonEmpty)) {
          continue;
        }
      }

      flushAllLists();
      continue;
    }

    // Markdown Heading (e.g. "### Title", "## Title", "# Title")
    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushAllLists();
      blocks.push({ type: 'heading', text: headingMatch[1] });
      continue;
    }

    // Numbered step: "1. ", "2. ", "1) ", "3. ", etc.
    const numberedMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (numberedMatch) {
      flushBulletList(); // close any previous standalone bullet list
      if (!currentOrderedList) {
        currentOrderedList = [];
      }
      currentOrderedList.push({
        title: numberedMatch[1],
        subItems: [],
      });
      continue;
    }

    // Bullet point: "- ", "* ", "• ", "⁃ ", "‣ ", etc.
    const bulletMatch = trimmed.match(/^[-*•⁃‣◦▪▫–—]\s+(.*)$/);
    if (bulletMatch) {
      // If currently inside an active ordered list, attach as subItem under current step!
      if (currentOrderedList && currentOrderedList.length > 0) {
        currentOrderedList[currentOrderedList.length - 1].subItems.push(bulletMatch[1]);
        continue;
      }

      // Standalone bullet list
      flushOrderedList();
      if (!currentBulletList) {
        currentBulletList = [];
      }
      currentBulletList.push(bulletMatch[1]);
      continue;
    }

    // Indented continuation line OR explanatory sentence under an active ordered step
    if (currentOrderedList && currentOrderedList.length > 0) {
      // If indented with 2+ spaces or tab, or if a short continuation sentence
      const isIndented = rawLine.startsWith('  ') || rawLine.startsWith('\t');
      // Lookahead: is there another numbered step coming up?
      let hasUpcomingNumberedStep = false;
      for (let j = i + 1; j < rawLines.length; j++) {
        if (/^\d+[.)]\s+(.*)$/.test(rawLines[j].trim())) {
          hasUpcomingNumberedStep = true;
          break;
        }
      }

      if (isIndented || hasUpcomingNumberedStep) {
        currentOrderedList[currentOrderedList.length - 1].subItems.push(trimmed);
        continue;
      }
    }

    // Standalone paragraph
    flushAllLists();
    blocks.push({ type: 'paragraph', text: trimmed });
  }

  flushAllLists();

  return (
    <div className="space-y-2 text-[#222222] font-sans">
      {blocks.map((block, idx) => {
        if (block.type === 'heading' && block.text) {
          return (
            <h4 key={`h-${idx}`} className="font-bold text-xs text-[#222222] pt-1 border-b border-[#E5DFD7] pb-1">
              {renderInlineFormatted(block.text)}
            </h4>
          );
        }

        if (block.type === 'ordered-list' && block.orderedSteps) {
          return (
            <ol
              key={`ol-${idx}`}
              className="list-decimal pl-5 space-y-2 my-1.5 text-xs text-[#222222]"
            >
              {block.orderedSteps.map((step, sIdx) => (
                <li
                  key={sIdx}
                  className="leading-relaxed pl-1 marker:font-bold marker:text-[#A66A35]"
                >
                  <div className="font-semibold text-[#222222]">
                    {renderInlineFormatted(step.title)}
                  </div>
                  {step.subItems.length > 0 && (
                    <ul className="my-1 space-y-1 pl-1">
                      {step.subItems.map((sub, subIdx) => (
                        <li
                          key={subIdx}
                          className="flex items-start gap-1.5 text-[11px] text-[#5C5852] leading-relaxed"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] shrink-0 mt-1.5" />
                          <div className="flex-1">{renderInlineFormatted(sub)}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'bullet-list' && block.bulletItems) {
          return (
            <ul key={`ul-${idx}`} className="my-1.5 space-y-1 pl-1 text-xs">
              {block.bulletItems.map((item, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2 leading-relaxed text-[#222222]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] shrink-0 mt-1.5" />
                  <div className="flex-1">{renderInlineFormatted(item)}</div>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'paragraph' && block.text) {
          return (
            <p key={`p-${idx}`} className="text-xs leading-relaxed my-1 text-[#222222]">
              {renderInlineFormatted(block.text)}
            </p>
          );
        }

        return null;
      })}
    </div>
  );
};
