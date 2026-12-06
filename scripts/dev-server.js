/**
 * Runs the API for development and restarts it when server or shared source changes.
 * Replaces `node --watch-path`, which on Windows also restarted on changes anywhere
 * in the repo (uploads/, node_modules/), killing uploads mid-request (bug B9).
 */
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import path from 'node:path';

import { say } from './lib/cli.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const WATCHED = ['apps/server/src', 'packages/shared/src'];
const SOURCE_FILE = /\.(js|json|sql)$/;
const DEBOUNCE_MS = 150;
const ENTRY = ['--env-file-if-exists=.env', 'apps/server/src/index.js'];

/** @type {import('node:child_process').ChildProcess | null} */
let child = null;
let timer = null;

function start() {
  child = spawn(process.execPath, ENTRY, { cwd: ROOT, stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    if (signal === null && code !== 0) say(`API exited with code ${code}; waiting for changes.`);
  });
}

function restart(file) {
  say(`Change in ${file}; restarting the API.`);
  if (!child || child.exitCode !== null || child.signalCode !== null) return start();
  child.once('exit', start);
  child.kill();
}

for (const dir of WATCHED) {
  watch(path.join(ROOT, dir), { recursive: true }, (_event, file) => {
    if (!file || !SOURCE_FILE.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => restart(path.join(dir, file)), DEBOUNCE_MS);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child?.kill();
    process.exit(0);
  });
}

start();
