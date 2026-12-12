import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import { OrphanReport } from './orphans/orphanReport.mjs';

const DEFAULT_CONFIG = 'scripts/architecture/orphans.config.json';
const DEFAULT_EXCEPTIONS = 'scripts/architecture/orphanExceptions.json';
const VERDICT_TEXT = { none: 'nothing uses it', tests: 'only tests use it' };

function readArguments(argv) {
  const options = {
    root: process.cwd(),
    config: DEFAULT_CONFIG,
    exceptions: DEFAULT_EXCEPTIONS,
    shouldCheckMembers: true,
    isVerbose: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--root') options.root = path.resolve(argv[++index]);
    else if (argument === '--config') options.config = argv[++index];
    else if (argument === '--exceptions') options.exceptions = argv[++index];
    else if (argument === '--no-members') options.shouldCheckMembers = false;
    else if (argument === '--verbose') options.isVerbose = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

function readJson(root, file, fallback) {
  const absolute = path.resolve(root, file);
  return fs.existsSync(absolute) ? JSON.parse(fs.readFileSync(absolute, 'utf8')) : fallback;
}

function listTrackedFiles(root) {
  return execFileSync(
    'git',
    ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard'],
    { encoding: 'utf8' },
  )
    .split('\n')
    .filter((file) => file !== '' && fs.existsSync(path.join(root, file)));
}

const options = readArguments(process.argv.slice(2));
const report = new OrphanReport({
  root: options.root,
  files: listTrackedFiles(options.root),
  config: readJson(options.root, options.config, undefined),
  exceptions: readJson(options.root, options.exceptions, []),
});
const { findings, staleExceptions, unresolved } = report.run({
  shouldCheckMembers: options.shouldCheckMembers,
});

for (const finding of findings) {
  console.error(
    `Orphan check failed: ${finding.kind} ${finding.target} — ${VERDICT_TEXT[finding.verdict]}; remove it or move it to the code that uses it`,
  );
}
for (const exception of staleExceptions) {
  console.error(
    `Orphan check failed: exception ${exception.target} matches nothing any more; drop it from ${options.exceptions}`,
  );
}
if (options.isVerbose) {
  for (const line of unresolved) console.error(`Orphan check: unresolved import ${line}`);
}
if (findings.length > 0 || staleExceptions.length > 0) {
  process.exitCode = 1;
} else {
  console.log(
    `Orphan check passed: no unused or test-only files, names${options.shouldCheckMembers ? ' or class members' : ''}.`,
  );
}
