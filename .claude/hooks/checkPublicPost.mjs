#!/usr/bin/env node
// PreToolUse hook: refuses a `gh issue|pr|api|release|gist` or `git commit` Bash call whose text
// (or --body-file / -F file) carries a Notion id, a personal link, a local home path, a token
// or an e-mail address. Policy: .claude/rules/public-posts.md
import { readFileSync } from 'node:fs';

const ALLOWED_EMAILS = new Set(['maroomir@gmail.com', 'noreply@anthropic.com']);

const leakPatterns = [
  { label: 'Notion id (32 hex)', regex: /(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/i },
  {
    label: 'Notion id (UUID)',
    regex: /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  },
  { label: 'Notion link', regex: /notion\.(?:so|site|com)\/(?!<|\?{2,}|…|\.\.\.)[^\s'"`)]+/i },
  { label: 'personal Notion site', regex: /[a-z0-9-]+\.notion\.site/i },
  { label: 'local home path', regex: /(?:\/Users\/|\/home\/|C:\\Users\\)(?!<)[A-Za-z0-9._-]+/ },
  {
    label: 'token',
    regex: /\b(?:ntn_|secret_|sk-|ghp_|gho_|github_pat_|xox[bp]-)[A-Za-z0-9_-]{16,}/,
  },
];

const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// NOTE: git takes global options before the verb (`-C <dir>`, `-c <key>=<value>`, `--no-pager`).
const gitGlobalOptions = String.raw`(?:\s+-{1,2}[A-Za-z][\w-]*(?:=\S*)?(?:\s+(?:"[^"]*"|'[^']*'|[^-\s]\S*))?)*`;
const publishingCommandPattern = new RegExp(
  String.raw`\b(?:gh\s+(?:issue|pr)\s+(?:create|edit|comment|review|close|merge)\b|gh\s+(?:release|gist)\s+(?:create|edit)\b|gh\s+api\b|git${gitGlobalOptions}\s+(?<gitVerb>commit\b))`,
  'd',
);
const apiWritePattern =
  /(?:-X|--method)[\s=]+(?:POST|PATCH|PUT)\b|\s(?:-f|-F|--field|--raw-field)\s+(?!query=)/i;
// NOTE: scratchpad and temp paths carry a session UUID; they are never part of a post.
const tempPathPattern = /\/(?:private\/)?(?:tmp|var\/folders)\/\S*/g;
const bodyFileArgPattern = /(?:--body-file|--notes-file|-F|--file)(?:\s+|=)("[^"]+"|'[^']+'|\S+)/g;

function readStdin() {
  return readFileSync(0, 'utf8');
}

// NOTE: a commit is checked from its verb on; the global options before it (a `-C` path) are not posted.
function findPublishedPart(command) {
  const match = publishingCommandPattern.exec(command);
  if (!match) return undefined;
  const start = match.indices.groups.gitVerb?.[0] ?? match.index;
  return command.slice(start);
}

const heredocPattern = /^<<(-?)[ \t]*(['"]?)([A-Za-z_]\w*)\2/;

function skipHeredocBodies(command, from, heredocs) {
  let index = from;
  for (const { delimiter, stripsTabs } of heredocs) {
    for (;;) {
      if (index >= command.length) return undefined;
      const lineEnd = command.indexOf('\n', index);
      const end = lineEnd === -1 ? command.length : lineEnd;
      const line = command.slice(index, end);
      index = lineEnd === -1 ? command.length : lineEnd + 1;
      if ((stripsTabs ? line.replace(/^\t+/, '') : line) === delimiter) break;
    }
  }
  return index;
}

function separatorLengthAt(command, index) {
  if (command.startsWith('&&', index) || command.startsWith('||', index)) return 2;
  if (command[index] === ';' || command[index] === '\n') return 1;
  const isBackgroundAmpersand =
    command[index] === '&' && !/[<>]/.test(command[index - 1] ?? '') && command[index + 1] !== '>';
  return isBackgroundAmpersand ? 1 : 0;
}

// NOTE: splits a Bash line into the commands `&&`, `||`, `;`, `&` and line ends separate. Quotes,
// `$( )`, backticks, parentheses and here-document bodies are never split, and a pipeline stays one
// command. A line that does not close returns undefined, so the caller checks it to the end.
function splitShellCommands(command) {
  const commands = [];
  const stack = [];
  const heredocs = [];
  let start = 0;
  let index = 0;

  while (index < command.length) {
    const state = stack.at(-1);
    const char = command[index];

    if (state === 'single') {
      if (char === "'") stack.pop();
      index += 1;
      continue;
    }
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (state === 'double') {
      if (char === '"') stack.pop();
      else if (command.startsWith('$(', index)) {
        stack.push('paren');
        index += 2;
        continue;
      } else if (char === '`') stack.push('backtick');
      index += 1;
      continue;
    }

    const heredoc = command.startsWith('<<<', index) ? null : heredocPattern.exec(command.slice(index));
    if (heredoc) {
      heredocs.push({ delimiter: heredoc[3], stripsTabs: heredoc[1] === '-' });
      index += heredoc[0].length;
    } else if (char === "'") {
      stack.push('single');
      index += 1;
    } else if (char === '"') {
      stack.push('double');
      index += 1;
    } else if (command.startsWith('$(', index)) {
      stack.push('paren');
      index += 2;
    } else if (char === '(') {
      stack.push('paren');
      index += 1;
    } else if (char === ')' && state === 'paren') {
      stack.pop();
      index += 1;
    } else if (char === '`') {
      if (state === 'backtick') stack.pop();
      else stack.push('backtick');
      index += 1;
    } else if (char === '\n' && heredocs.length > 0) {
      const afterBodies = skipHeredocBodies(command, index + 1, heredocs.splice(0));
      if (afterBodies === undefined) return undefined;
      if (state === undefined) {
        commands.push(command.slice(start, afterBodies));
        start = afterBodies;
      }
      index = afterBodies;
    } else {
      const separatorLength = state === undefined ? separatorLengthAt(command, index) : 0;
      if (separatorLength > 0) {
        commands.push(command.slice(start, index));
        start = index + separatorLength;
      }
      index += Math.max(separatorLength, 1);
    }
  }

  if (stack.length > 0 || heredocs.length > 0) return undefined;
  commands.push(command.slice(start));
  return commands;
}

function findPublishedPartsIn(part) {
  const publishedParts = [];
  let rest = part;
  for (let publishedPart = findPublishedPart(rest); publishedPart !== undefined; ) {
    if (isPublishingPart(publishedPart)) publishedParts.push(publishedPart);
    rest = publishedPart.replace(/^\S+/, '');
    publishedPart = findPublishedPart(rest);
  }
  return publishedParts;
}

function findPublishedParts(command) {
  const commands = splitShellCommands(command) ?? [command];
  return commands.flatMap(findPublishedPartsIn);
}

function collectPublishedText(publishedPart) {
  const fileTexts = [];

  for (const match of publishedPart.matchAll(bodyFileArgPattern)) {
    const filePath = match[1].replace(/^['"]|['"]$/g, '');
    if (filePath === '-') continue;
    try {
      fileTexts.push(readFileSync(filePath, 'utf8'));
    } catch {
      // NOTE: `-F key=value` on `gh api` is a field, not a file; nothing to read.
    }
  }

  const commandText = publishedPart.replace(bodyFileArgPattern, '').replace(tempPathPattern, '');
  return [commandText, ...fileTexts].join('\n');
}

function findLeaks(text) {
  const leaks = leakPatterns.filter(({ regex }) => regex.test(text)).map(({ label }) => label);
  const foreignEmails = [...text.matchAll(emailPattern)].map(([email]) => email.toLowerCase());
  if (foreignEmails.some((email) => !ALLOWED_EMAILS.has(email))) leaks.push('e-mail address');
  return leaks;
}

const input = JSON.parse(readStdin());
const command = input.tool_input?.command ?? '';

function isPublishingPart(publishedPart) {
  if (!/^gh\s+api\b/.test(publishedPart)) return true;
  if (/^gh\s+api\s+graphql\b/.test(publishedPart)) return /\bmutation\b/.test(publishedPart);
  return apiWritePattern.test(publishedPart);
}

const publishedParts = findPublishedParts(command);
if (publishedParts.length > 0) {
  const leaks = [...new Set(publishedParts.flatMap((part) => findLeaks(collectPublishedText(part))))];
  if (leaks.length > 0) {
    process.stderr.write(
      `공개 글에 개인정보가 들어 있어 막았습니다: ${leaks.join(', ')}.\n` +
        `'<Notion 페이지 URL>', '<id>', '~/…' 같은 자리표시자로 가린 뒤 다시 올리세요 ` +
        `(.claude/rules/public-posts.md).\n`,
    );
    process.exit(2);
  }
}
