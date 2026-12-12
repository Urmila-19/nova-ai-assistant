// ============================================================
//  Component : MarkdownRenderer.tsx
//  Author    : Sarvaiya Urmila B.
//  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
// ============================================================

import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Platform,
  Linking,
} from 'react-native';

export interface MarkdownRendererProps {
  content: string;
  isUser?: boolean;
  theme?: 'dark' | 'light';
  fontSize?: number;
}

// ─── TYPES ────────────────────────────────────────────────────────────────────
type BlockToken =
  | { type: 'heading'; level: number; text: string }
  | { type: 'code_block'; language: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'list'; items: { text: string; bullet: string }[]; ordered: boolean }
  | { type: 'blockquote'; text: string }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string }
  | { type: 'grammar_callout'; content: string; textBefore: string }
  | { type: 'tutor_callout'; content: string; textBefore: string };

interface InlineToken {
  type: 'text' | 'bold' | 'italic' | 'code' | 'link' | 'key_prefix';
  text: string;
  url?: string;
  keyCategory?: 'amber' | 'green' | 'blue' | 'indigo' | 'purple';
}

// ─── BLOCK PARSER ─────────────────────────────────────────────────────────────
const parseBlocks = (rawContent: string): BlockToken[] => {
  if (!rawContent) return [];

  // Check for custom XML callouts first
  if (rawContent.includes('<grammar_correction>')) {
    const match = rawContent.match(/<grammar_correction>([\s\S]*?)<\/grammar_correction>/i);
    const content = match ? match[1] : '';
    const textBefore = rawContent.replace(/<grammar_correction>[\s\S]*?<\/grammar_correction>/i, '').trim();
    return [{ type: 'grammar_callout', content, textBefore }];
  }

  if (rawContent.includes('<tutor_feedback>')) {
    const match = rawContent.match(/<tutor_feedback>([\s\S]*?)<\/tutor_feedback>/i);
    const content = match ? match[1] : '';
    const textBefore = rawContent.replace(/<tutor_feedback>[\s\S]*?<\/tutor_feedback>/i, '').trim();
    return [{ type: 'tutor_callout', content, textBefore }];
  }

  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const tokens: BlockToken[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip blank lines
    if (!trimmed) {
      i++;
      continue;
    }

    // 1. CODE BLOCK (```)
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++; // skip closing ```
      }
      tokens.push({
        type: 'code_block',
        language: language || 'code',
        code: codeLines.join('\n'),
      });
      continue;
    }

    // 2. HEADINGS (#, ##, ###, ####, #####, ######)
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      tokens.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 3. HORIZONTAL RULE (---, ***, ___)
    if (/^(---|[*]{3,}|_{3,})$/.test(trimmed)) {
      tokens.push({ type: 'hr' });
      i++;
      continue;
    }

    // 4. BLOCKQUOTE (>)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      tokens.push({
        type: 'blockquote',
        text: quoteLines.join('\n'),
      });
      continue;
    }

    // 5. TABLE (| col | col |)
    if (trimmed.includes('|') && (i + 1 < lines.length && lines[i + 1].includes('|'))) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const parseRow = (rowStr: string) =>
          rowStr
            .split('|')
            .map((c) => c.trim())
            .filter((c, idx, arr) => (idx === 0 || idx === arr.length - 1 ? c.length > 0 : true));

        const headers = parseRow(tableLines[0]);
        let startRowIdx = 1;
        // Check if second row is separator line like |---|---|
        if (tableLines[1].replace(/[\s|\-:]/g, '').length === 0) {
          startRowIdx = 2;
        }

        const rows: string[][] = [];
        for (let r = startRowIdx; r < tableLines.length; r++) {
          const rowCells = parseRow(tableLines[r]);
          if (rowCells.length > 0) {
            rows.push(rowCells);
          }
        }

        tokens.push({ type: 'table', headers, rows });
        continue;
      }
    }

    // 6. LISTS (- item, * item, 1. item)
    const listMatch = line.match(/^(\s*)([-*+•]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const listItems: { text: string; bullet: string }[] = [];
      const isOrdered = /^\d+\./.test(listMatch[2]);

      while (i < lines.length) {
        const currentLine = lines[i];
        const match = currentLine.match(/^(\s*)([-*+•]|\d+\.)\s+(.+)$/);
        if (match) {
          listItems.push({
            bullet: match[2],
            text: match[3].trim(),
          });
          i++;
        } else if (
          currentLine.trim() !== '' &&
          !currentLine.trim().startsWith('#') &&
          !currentLine.trim().startsWith('```') &&
          !currentLine.trim().startsWith('>') &&
          !currentLine.trim().includes('|')
        ) {
          // Continuation line of previous list item
          if (listItems.length > 0) {
            listItems[listItems.length - 1].text += ' ' + currentLine.trim();
          }
          i++;
        } else {
          break;
        }
      }

      tokens.push({
        type: 'list',
        items: listItems,
        ordered: isOrdered,
      });
      continue;
    }

    // 7. PARAGRAPH (normal text)
    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const currentLine = lines[i];
      const curTrimmed = currentLine.trim();

      if (!curTrimmed) break;
      if (curTrimmed.startsWith('```')) break;
      if (curTrimmed.startsWith('#')) break;
      if (curTrimmed.startsWith('>')) break;
      if (/^(---|[*]{3,}|_{3,})$/.test(curTrimmed)) break;
      if (curTrimmed.match(/^(\s*)([-*+•]|\d+\.)\s+/)) break;
      if (curTrimmed.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|')) break;

      paragraphLines.push(currentLine);
      i++;
    }

    if (paragraphLines.length > 0) {
      tokens.push({
        type: 'paragraph',
        text: paragraphLines.join('\n'),
      });
    }
  }

  return tokens;
};

// ─── INLINE PARSER & AUTO-KEYWORD HIGHLIGHTER ─────────────────────────────────
const KEYWORD_CATEGORIES: { [key: string]: 'amber' | 'green' | 'blue' | 'indigo' | 'purple' } = {
  // Amber / Gold (Notes, Warnings, Tips)
  NOTE: 'amber',
  NOTES: 'amber',
  IMPORTANT: 'amber',
  WARNING: 'amber',
  CAUTION: 'amber',
  NOTICE: 'amber',
  TIP: 'amber',
  TIPS: 'amber',
  ATTENTION: 'amber',

  // Green (Results, Output, Success, Positive)
  RESULT: 'green',
  RESULTS: 'green',
  OUTPUT: 'green',
  SUCCESS: 'green',
  SOLUTION: 'green',
  CORRECT: 'green',
  PROS: 'green',
  ANSWER: 'green',
  ACCURACY: 'green',

  // Blue / Sky (Steps, Phases, Examples)
  EXAMPLE: 'blue',
  EXAMPLES: 'blue',
  SYNTAX: 'blue',
  DEFINITION: 'blue',
  DEFINITIONS: 'blue',
  USAGE: 'blue',
  SUMMARY: 'blue',
  FEATURE: 'blue',
  FEATURES: 'blue',
  WORD: 'blue',

  // Indigo / Purple (General Key Headers)
  PHONETIC: 'indigo',
  SYNONYMS: 'indigo',
  RECOMMENDATION: 'indigo',
  GOAL: 'indigo',
  SPEED: 'indigo',
  MODEL: 'indigo',
  STATUS: 'indigo',
};

const parseInlineTokens = (text: string): InlineToken[] => {
  if (!text) return [];

  const tokens: InlineToken[] = [];
  let remaining = text;

  // Check for auto-keyword prefix at the start of sentence/phrase (e.g. "Note:", "Step 1:", "Speed:")
  const keyPrefixMatch = remaining.match(
    /^((?:Note|Notes|Important|Warning|Caution|Notice|Tip|Tips|Attention|Result|Results|Output|Success|Solution|Correct|Pros|Cons|Answer|Accuracy|Example|Examples|Syntax|Definition|Definitions|Usage|Summary|Feature|Features|Word|Phonetic|Synonyms|Recommendation|Goal|Speed|Model|Status|Step\s*\d+|Phase\s*\d+):)(\s+|$)/i
  );

  if (keyPrefixMatch) {
    const rawKey = keyPrefixMatch[1];
    const keyName = rawKey.replace(/:$/, '').replace(/[\s\d]+/g, '').toUpperCase();
    const category = KEYWORD_CATEGORIES[keyName] || 'indigo';

    tokens.push({
      type: 'key_prefix',
      text: rawKey,
      keyCategory: category,
    });
    remaining = remaining.slice(keyPrefixMatch[0].length);
  }

  // Iterative inline parser for Bold (**text** or __text__), Italic (*text* or _text_), Code (`code`), Link ([text](url))
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\([^)]+\)|\*[^*]+\*|_[^_]+_)/g;
  let match: RegExpExecArray | null;
  let lastIdx = 0;

  while ((match = regex.exec(remaining)) !== null) {
    const matchStart = match.index;
    if (matchStart > lastIdx) {
      tokens.push({
        type: 'text',
        text: remaining.slice(lastIdx, matchStart),
      });
    }

    const matchedStr = match[0];

    // 1. Inline Code (`code`)
    if (matchedStr.startsWith('`') && matchedStr.endsWith('`')) {
      tokens.push({
        type: 'code',
        text: matchedStr.slice(1, -1),
      });
    }
    // 2. Bold (**bold** or __bold__)
    else if (
      (matchedStr.startsWith('**') && matchedStr.endsWith('**')) ||
      (matchedStr.startsWith('__') && matchedStr.endsWith('__'))
    ) {
      const innerText = matchedStr.slice(2, -2);

      // Check if bold text is a key-value header like "**Speed**:" or "**Note**:"
      const isKeyHeader = /^[A-Za-z0-9\s_-]+:?$/.test(innerText);
      const cleanKey = innerText.replace(/:$/, '').trim().toUpperCase();
      const category = KEYWORD_CATEGORIES[cleanKey] || 'indigo';

      if (isKeyHeader) {
        tokens.push({
          type: 'key_prefix',
          text: innerText,
          keyCategory: category,
        });
      } else {
        tokens.push({
          type: 'bold',
          text: innerText,
        });
      }
    }
    // 3. Link ([text](url))
    else if (matchedStr.startsWith('[') && matchedStr.includes('](') && matchedStr.endsWith(')')) {
      const linkMatch = matchedStr.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        tokens.push({
          type: 'link',
          text: linkMatch[1],
          url: linkMatch[2],
        });
      } else {
        tokens.push({ type: 'text', text: matchedStr });
      }
    }
    // 4. Italic (*italic* or _italic_)
    else if (
      (matchedStr.startsWith('*') && matchedStr.endsWith('*')) ||
      (matchedStr.startsWith('_') && matchedStr.endsWith('_'))
    ) {
      tokens.push({
        type: 'italic',
        text: matchedStr.slice(1, -1),
      });
    } else {
      tokens.push({ type: 'text', text: matchedStr });
    }

    lastIdx = regex.lastIndex;
  }

  if (lastIdx < remaining.length) {
    tokens.push({
      type: 'text',
      text: remaining.slice(lastIdx),
    });
  }

  return tokens;
};

// ─── MAIN MARKDOWN RENDERER COMPONENT ─────────────────────────────────────────
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  isUser = false,
  theme = 'dark',
  fontSize = 15,
}) => {
  const isDark = theme === 'dark';
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);

  // ─── COLOR PALETTE ──────────────────────────────────────────────────────────
  const palette = {
    text: isUser
      ? '#ffffff'
      : isDark
      ? '#f3f4f6'
      : '#1f2937',
    mutedText: isUser
      ? '#e0e7ff'
      : isDark
      ? '#9ca3af'
      : '#6b7280',
    heading: isUser
      ? '#ffffff'
      : isDark
      ? '#818cf8'
      : '#4338ca',
    boldText: isUser
      ? '#ffffff'
      : isDark
      ? '#a5b4fc'
      : '#312e81',
    codeBg: isDark ? 'rgba(99, 102, 241, 0.18)' : 'rgba(99, 102, 241, 0.12)',
    codeText: isDark ? '#a5b4fc' : '#4338ca',
    codeBlockBg: '#0f172a',
    codeBlockText: '#f8fafc',
    tableBg: isDark ? 'rgba(15, 23, 42, 0.6)' : '#ffffff',
    tableHeaderBg: isDark ? 'rgba(99, 102, 241, 0.25)' : '#e0e7ff',
    tableBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : '#cbd5e1',
    tableAltRow: isDark ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
    quoteBg: isDark ? 'rgba(99, 102, 241, 0.12)' : '#f0f3ff',
    quoteBorder: '#6366f1',
    bulletColor: isDark ? '#818cf8' : '#4f46e5',
    link: isDark ? '#38bdf8' : '#0284c7',

    // Key Highlights Badges / Text Colors
    amber: { bg: isDark ? '#451a03' : '#fef3c7', text: isDark ? '#fbbf24' : '#d97706' },
    green: { bg: isDark ? '#064e3b' : '#dcfce7', text: isDark ? '#34d399' : '#16a34a' },
    blue: { bg: isDark ? '#0c4a6e' : '#e0f2fe', text: isDark ? '#38bdf8' : '#0284c7' },
    indigo: { bg: isDark ? '#1e1b4b' : '#e0e7ff', text: isDark ? '#a5b4fc' : '#4945ff' },
    purple: { bg: isDark ? '#3b0764' : '#f3e8ff', text: isDark ? '#c084fc' : '#9333ea' },
  };

  const handleCopyCode = (code: string, idx: number) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCodeIdx(idx);
      setTimeout(() => setCopiedCodeIdx(null), 2000);
    }
  };

  // ─── RENDER INLINE TOKENS ───────────────────────────────────────────────────
  const renderInline = (tokens: InlineToken[], baseKey: string) => {
    return tokens.map((token, idx) => {
      const key = `${baseKey}-${idx}`;

      switch (token.type) {
        case 'key_prefix': {
          const cat = token.keyCategory || 'indigo';
          const colors = palette[cat];
          return (
            <Text
              key={key}
              style={[
                styles.keyPrefixText,
                {
                  color: colors.text,
                  backgroundColor: colors.bg,
                },
              ]}
            >
              {token.text}
            </Text>
          );
        }

        case 'bold':
          return (
            <Text key={key} style={[styles.boldText, { color: palette.boldText }]}>
              {token.text}
            </Text>
          );

        case 'italic':
          return (
            <Text key={key} style={styles.italicText}>
              {token.text}
            </Text>
          );

        case 'code':
          return (
            <Text
              key={key}
              style={[
                styles.inlineCode,
                { backgroundColor: palette.codeBg, color: palette.codeText },
              ]}
            >
              {token.text}
            </Text>
          );

        case 'link':
          return (
            <Text
              key={key}
              style={[styles.linkText, { color: palette.link }]}
              onPress={() => token.url && Linking.openURL(token.url)}
            >
              {token.text}
            </Text>
          );

        case 'text':
        default:
          return token.text;
      }
    });
  };

  // ─── RENDER BLOCKS ──────────────────────────────────────────────────────────
  const blockTokens = parseBlocks(content);

  return (
    <View style={styles.container}>
      {blockTokens.map((block, bIdx) => {
        const blockKey = `block-${bIdx}`;

        switch (block.type) {
          // 1. HEADINGS (#, ##, ###)
          case 'heading': {
            const headingSize = block.level === 1 ? fontSize + 5 : block.level === 2 ? fontSize + 3 : fontSize + 1;
            const inlineTokens = parseInlineTokens(block.text);

            return (
              <View key={blockKey} style={styles.headingContainer}>
                <Text
                  style={[
                    styles.headingText,
                    {
                      fontSize: headingSize,
                      color: palette.heading,
                    },
                  ]}
                >
                  {renderInline(inlineTokens, `${blockKey}-h`)}
                </Text>
              </View>
            );
          }

          // 2. CODE BLOCK (```)
          case 'code_block': {
            return (
              <View key={blockKey} style={[styles.codeBlockCard, { backgroundColor: palette.codeBlockBg }]}>
                <View style={styles.codeBlockHeader}>
                  <Text style={styles.codeLanguageText}>
                    {block.language ? block.language.toUpperCase() : 'CODE'}
                  </Text>
                  <TouchableOpacity
                    style={styles.copyBtn}
                    onPress={() => handleCopyCode(block.code, bIdx)}
                  >
                    <Text style={styles.copyBtnText}>
                      {copiedCodeIdx === bIdx ? '✓ Copied' : '📋 Copy'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text style={[styles.codeBlockText, { color: palette.codeBlockText }]}>
                    {block.code}
                  </Text>
                </ScrollView>
              </View>
            );
          }

          // 3. TABLE (| col | col |)
          case 'table': {
            return (
              <ScrollView
                key={blockKey}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tableScrollView}
              >
                <View
                  style={[
                    styles.tableContainer,
                    {
                      backgroundColor: palette.tableBg,
                      borderColor: palette.tableBorder,
                    },
                  ]}
                >
                  {/* Table Header */}
                  {block.headers.length > 0 && (
                    <View style={[styles.tableRow, { backgroundColor: palette.tableHeaderBg }]}>
                      {block.headers.map((hText, hIdx) => (
                        <View
                          key={`th-${hIdx}`}
                          style={[
                            styles.tableCell,
                            { borderColor: palette.tableBorder },
                          ]}
                        >
                          <Text style={[styles.tableHeaderText, { color: palette.heading }]}>
                            {renderInline(parseInlineTokens(hText), `${blockKey}-th-${hIdx}`)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Table Body Rows */}
                  {block.rows.map((row, rIdx) => {
                    const isEven = rIdx % 2 === 1;
                    return (
                      <View
                        key={`tr-${rIdx}`}
                        style={[
                          styles.tableRow,
                          {
                            backgroundColor: isEven ? palette.tableAltRow : 'transparent',
                            borderTopWidth: 1,
                            borderColor: palette.tableBorder,
                          },
                        ]}
                      >
                        {row.map((cellText, cIdx) => (
                          <View
                            key={`td-${rIdx}-${cIdx}`}
                            style={[
                              styles.tableCell,
                              { borderColor: palette.tableBorder },
                            ]}
                          >
                            <Text style={[styles.bodyText, { color: palette.text, fontSize: fontSize - 1 }]}>
                              {renderInline(parseInlineTokens(cellText), `${blockKey}-td-${rIdx}-${cIdx}`)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            );
          }

          // 4. LISTS (Bullet & Numbered)
          case 'list': {
            return (
              <View key={blockKey} style={styles.listContainer}>
                {block.items.map((item, itemIdx) => {
                  const inlineTokens = parseInlineTokens(item.text);

                  return (
                    <View key={`item-${itemIdx}`} style={styles.listItemRow}>
                      <Text
                        style={[
                          styles.listBulletText,
                          { color: palette.bulletColor },
                        ]}
                      >
                        {block.ordered ? `${itemIdx + 1}.` : '•'}
                      </Text>
                      <Text style={[styles.bodyText, styles.listItemText, { color: palette.text, fontSize }]}>
                        {renderInline(inlineTokens, `${blockKey}-li-${itemIdx}`)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            );
          }

          // 5. BLOCKQUOTE (>)
          case 'blockquote': {
            const inlineTokens = parseInlineTokens(block.text);
            return (
              <View
                key={blockKey}
                style={[
                  styles.blockquoteCard,
                  {
                    backgroundColor: palette.quoteBg,
                    borderLeftColor: palette.quoteBorder,
                  },
                ]}
              >
                <Text style={[styles.bodyText, styles.blockquoteText, { color: palette.text, fontSize }]}>
                  {renderInline(inlineTokens, `${blockKey}-bq`)}
                </Text>
              </View>
            );
          }

          // 6. HORIZONTAL RULE (---)
          case 'hr': {
            return (
              <View
                key={blockKey}
                style={[styles.hrLine, { backgroundColor: palette.tableBorder }]}
              />
            );
          }

          // 7. XML CALLOUT: GRAMMAR CORRECTION
          case 'grammar_callout': {
            return (
              <View key={blockKey}>
                {block.textBefore ? (
                  <View style={styles.paragraphContainer}>
                    <Text style={[styles.bodyText, { color: palette.text, fontSize }]}>
                      {renderInline(parseInlineTokens(block.textBefore), `${blockKey}-gb`)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.calloutCardGrammar}>
                  <View style={styles.calloutHeader}>
                    <Text style={styles.calloutBadgeText}>🔍 GRAMMAR CORRECTION</Text>
                  </View>
                  <MarkdownRenderer
                    content={block.content.trim()}
                    isUser={false}
                    theme={theme}
                    fontSize={fontSize}
                  />
                </View>
              </View>
            );
          }

          // 8. XML CALLOUT: TUTOR FEEDBACK
          case 'tutor_callout': {
            return (
              <View key={blockKey}>
                {block.textBefore ? (
                  <View style={styles.paragraphContainer}>
                    <Text style={[styles.bodyText, { color: palette.text, fontSize }]}>
                      {renderInline(parseInlineTokens(block.textBefore), `${blockKey}-tb`)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.calloutCardTutor}>
                  <View style={styles.calloutHeader}>
                    <Text style={styles.calloutBadgeTutorText}>🎓 TUTOR LEARNING NOTES</Text>
                  </View>
                  <MarkdownRenderer
                    content={block.content.trim()}
                    isUser={false}
                    theme={theme}
                    fontSize={fontSize}
                  />
                </View>
              </View>
            );
          }

          // 9. PARAGRAPH (standard text)
          case 'paragraph':
          default: {
            const inlineTokens = parseInlineTokens(block.text);
            return (
              <View key={blockKey} style={styles.paragraphContainer}>
                <Text style={[styles.bodyText, { color: palette.text, fontSize }]}>
                  {renderInline(inlineTokens, `${blockKey}-p`)}
                </Text>
              </View>
            );
          }
        }
      })}
    </View>
  );
};

// ─── STYLES ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  paragraphContainer: {
    marginBottom: 6,
  },
  bodyText: {
    lineHeight: 22,
  },
  boldText: {
    fontWeight: '700',
  },
  italicText: {
    fontStyle: 'italic',
  },
  keyPrefixText: {
    fontWeight: '700',
    fontSize: 13,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    marginRight: 4,
  },
  inlineCode: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 13,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  linkText: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },

  // Headings
  headingContainer: {
    marginTop: 10,
    marginBottom: 6,
  },
  headingText: {
    fontWeight: '700',
    lineHeight: 26,
  },

  // Code Block
  codeBlockCard: {
    borderRadius: 8,
    marginVertical: 8,
    overflow: 'hidden',
  },
  codeBlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  codeLanguageText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  copyBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  copyBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
  },
  codeBlockText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 13,
    lineHeight: 19,
    padding: 12,
  },

  // Tables
  tableScrollView: {
    marginVertical: 8,
  },
  tableContainer: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
    minWidth: 260,
  },
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRightWidth: 1,
    justifyContent: 'center',
    minWidth: 90,
    maxWidth: 220,
  },
  tableHeaderText: {
    fontWeight: '700',
    fontSize: 13,
  },

  // Lists
  listContainer: {
    marginVertical: 4,
    paddingLeft: 2,
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 3,
  },
  listBulletText: {
    fontWeight: 'bold',
    fontSize: 14,
    marginRight: 8,
    minWidth: 16,
  },
  listItemText: {
    flex: 1,
  },

  // Blockquotes
  blockquoteCard: {
    borderLeftWidth: 4,
    paddingLeft: 12,
    paddingVertical: 6,
    marginVertical: 6,
    borderRadius: 4,
  },
  blockquoteText: {
    fontStyle: 'italic',
  },

  // Horizontal Rule
  hrLine: {
    height: 1,
    marginVertical: 10,
  },

  // Custom XML Callouts
  calloutCardGrammar: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#10b981',
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
  },
  calloutCardTutor: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#6366f1',
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
  },
  calloutHeader: {
    marginBottom: 6,
  },
  calloutBadgeText: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  calloutBadgeTutorText: {
    color: '#6366f1',
    fontWeight: 'bold',
    fontSize: 12,
    letterSpacing: 0.5,
  },
});

export default MarkdownRenderer;
