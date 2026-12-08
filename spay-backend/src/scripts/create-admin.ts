/**
 * Makes the CMS admin login: a strong password, its bcrypt hash, and a
 * suggested login email that cannot be guessed.
 *
 *   npm run create-admin                  generate a random strong password
 *   npm run create-admin -- 'MyOwnPass'   use your own (must be strong)
 *
 * Put the printed values in the backend's environment (Elastic Beanstalk →
 * Configuration → Environment properties): ADMIN_EMAIL and
 * ADMIN_PASSWORD_HASH. Keep the password in a password manager — it is shown
 * once and is not stored anywhere.
 */
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'node:crypto';

const MIN_LENGTH = 16;

/** Why a password is too weak, or null when it is fine. */
function weakness(pw: string): string | null {
  if (pw.length < MIN_LENGTH) return `at least ${MIN_LENGTH} characters`;
  if (!/[a-z]/.test(pw)) return 'a lower-case letter';
  if (!/[A-Z]/.test(pw)) return 'an upper-case letter';
  if (!/[0-9]/.test(pw)) return 'a digit';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'a symbol (e.g. ! @ # % -)';
  if (/(.)\1\1/.test(pw)) return 'no character three times in a row';
  if (/spay|admin|password|qwerty|1234/i.test(pw)) return 'no obvious words (spay, admin, password, qwerty, 1234)';
  return null;
}

/** 24 random characters from an unambiguous set, with every class present. */
function generatePassword(): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#%^*-_=+?';
  const all = lower + upper + digits + symbols;
  for (;;) {
    let pw = '';
    for (let i = 0; i < 24; i++) pw += all[randomInt(all.length)];
    if (!weakness(pw)) return pw;
  }
}

async function main() {
  const given = process.argv[2];
  if (given) {
    const why = weakness(given);
    if (why) {
      console.error(`\n  Password too weak: it needs ${why}.`);
      console.error('  Run `npm run create-admin` with no argument to get a strong random one.\n');
      process.exit(1);
    }
  }
  const password = given || generatePassword();
  const hash = await bcrypt.hash(password, 12);
  const email = `cms-${randomBytes(5).toString('hex')}@spay.finance`;

  console.log('\n  ── CMS admin login ─────────────────────────────────────────');
  if (!given) console.log(`  Password (save it now, it is not shown again):\n    ${password}\n`);
  console.log(`  Suggested login email (does not need a real inbox):\n    ${email}\n`);
  console.log('  Environment properties for the backend:');
  console.log(`    ADMIN_EMAIL=${email}`);
  console.log(`    ADMIN_PASSWORD_HASH=${hash}`);
  console.log('  ────────────────────────────────────────────────────────────\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
