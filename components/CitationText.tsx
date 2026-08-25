"use client";

import React from "react";

interface CitationTextProps {
  text: string;
  onCitationClick?: (number: number) => void;
  className?: string;
}

export function CitationText({
  text,
  onCitationClick,
  className = "",
}: CitationTextProps) {
  if (!text) {
    return null;
  }

  const parts: React.ReactNode[] = [];
  const regex = /\[(\d+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const [fullMatch, numberStr] = match;
    const number = parseInt(numberStr, 10);
    const start = match.index;

    if (start > lastIndex) {
      parts.push(
        <span key={`text-${lastIndex}`}>
          {text.slice(lastIndex, start)}
        </span>
      );
    }

    parts.push(
      <button
        key={`cite-${number}-${start}`}
        type="button"
        onClick={() => onCitationClick?.(number)}
        className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-blue-100 px-1 text-[10px] font-bold text-blue-700 align-super hover:bg-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-300"
        aria-label={`Jump to source ${number}`}
        title={`Source ${number}`}
      >
        {number}
      </button>
    );

    lastIndex = start + fullMatch.length;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={`text-${lastIndex}`}>{text.slice(lastIndex)}</span>);
  }

  return <span className={className}>{parts}</span>;
}
