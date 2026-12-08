// Build for Vercel: copy the static site to dist/ and write config.js from public env vars.
// Only the project URL and the publishable (anon) key are read. Secret and service role keys are never used.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';

const env = process.env;
const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '';
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';

if (key.startsWith('sb_secret_')) throw new Error('Refusing to ship a Supabase secret key to the browser. Use the publishable key.');
try {
  const role = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role;
  if (role && role !== 'anon') throw new Error(`Refusing to ship a Supabase key with role "${role}" to the browser. Use the anon key.`);
} catch (e) { if (/Refusing/.test(e.message)) throw e; }

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const f of ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'js', 'icons']) {
  if (existsSync(f)) cpSync(f, `dist/${f}`, { recursive: true });
}
writeFileSync('dist/config.js', `window.CC_CONFIG = ${JSON.stringify({ supabaseUrl: url, supabaseKey: key })};\n`);
console.log(url && key ? `Accounts on: ${new URL(url).host}` : 'Accounts off: no Supabase URL and publishable key in the environment.');
