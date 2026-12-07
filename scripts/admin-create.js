/**
 * npm run admin:create → create an admin account on the database in DATABASE_URL.
 *
 * The way to make the first admin in production (SECURITY_AUDIT S1): the seed refuses
 * production. Asks for the details on the terminal, so the password never appears in
 * shell history, process lists or .env. Piped input works too (one value per line).
 */
import { createInterface } from 'node:readline/promises';

import { mapDbError } from '../apps/server/src/db/errors.js';
import { closePool } from '../apps/server/src/db/pool.js';
import { createAdminAccount } from '../apps/server/src/modules/users/index.js';
import { runScript, say } from './lib/cli.js';

const ENTER = new Set(['\r', '\n']);
const BACKSPACE = new Set(['\b', '\x7f']);
const CTRL_C = '\x03';
const LINE_BREAK = /\r?\n/;

/**
 * Reads a line from a terminal without echoing it.
 * @param {string} prompt
 * @returns {Promise<string>}
 */
function askHidden(prompt) {
  const { stdin, stdout } = process;
  stdout.write(prompt);
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (ENTER.has(char)) return finish();
        if (char === CTRL_C) return finish(new Error('Cancelled.'));
        if (BACKSPACE.has(char)) value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

/**
 * Piped input: name, email and password, one per line. Read whole, because readline
 * drops lines that arrive before each question is asked.
 */
async function readPipedDetails() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  const [fullName = '', email = '', password = ''] = text.split(LINE_BREAK);
  return { fullName, email, password, confirm: password };
}

/** Terminal: visible prompts for name and email, hidden ones for the password. */
async function askDetails() {
  if (!process.stdin.isTTY) return readPipedDetails();
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  let fullName;
  let email;
  try {
    fullName = await lines.question('Full name: ');
    email = await lines.question('Email: ');
  } finally {
    lines.close();
  }
  const password = await askHidden('Password (12+ characters, a letter and a number): ');
  const confirm = await askHidden('Repeat password: ');
  return { fullName, email, password, confirm };
}

await runScript(async () => {
  try {
    const { confirm, ...details } = await askDetails();
    if (details.password !== confirm) throw new Error('The passwords do not match.');
    const admin = await createAdminAccount(details);
    say(`Created admin ${admin.email}. Sign in at /login.`);
  } catch (error) {
    // Validation errors carry one line per field; show them all.
    if (Array.isArray(error.details)) {
      throw new Error(error.details.map((d) => `${d.path}: ${d.message}`).join('\n'), {
        cause: error,
      });
    }
    // A taken email arrives as a PostgreSQL unique violation; show the API's message for it.
    throw mapDbError(error) ?? error;
  } finally {
    await closePool();
  }
});
