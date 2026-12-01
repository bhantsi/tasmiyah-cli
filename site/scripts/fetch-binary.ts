// Download the latest released Linux binary into .bin/tasmiyah, verifying
// its published SHA-256. The demo always shows what `cargo install` /
// `brew install` would give a visitor today.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = 'bhantsi/tasmiyah-cli';
const ASSET = 'tasmiyah-x86_64-unknown-linux-musl.tar.gz';
const CHECKSUM = 'tasmiyah-x86_64-unknown-linux-musl.sha256';

const headers: Record<string, string> = { 'User-Agent': 'tasmiyah-site-build' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url: string, accept: string): Promise<Response> {
  const res = await fetch(url, { headers: { ...headers, Accept: accept } });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return res;
}

type Release = { tag_name: string; assets: { name: string; url: string }[] };
const release = (await (await get(`https://api.github.com/repos/${REPO}/releases/latest`, 'application/vnd.github+json')).json()) as Release;
const asset = (name: string) => {
  const a = release.assets.find((x) => x.name === name);
  if (!a) throw new Error(`release ${release.tag_name} has no ${name}`);
  return a.url;
};

const archive = Buffer.from(await (await get(asset(ASSET), 'application/octet-stream')).arrayBuffer());
const expected = (await (await get(asset(CHECKSUM), 'application/octet-stream')).text()).trim().split(/\s+/)[0];
const actual = createHash('sha256').update(archive).digest('hex');
if (actual !== expected) throw new Error(`${ASSET}: sha256 ${actual} ≠ published ${expected}`);

const work = mkdtempSync(join(tmpdir(), 'tasmiyah-fetch-'));
writeFileSync(join(work, ASSET), archive);
execFileSync('tar', ['-xzf', ASSET, 'tasmiyah'], { cwd: work });
const dest = resolve('.bin');
mkdirSync(dest, { recursive: true });
copyFileSync(join(work, 'tasmiyah'), join(dest, 'tasmiyah'));
chmodSync(join(dest, 'tasmiyah'), 0o755);
console.log(`${release.tag_name}: ${join(dest, 'tasmiyah')} (sha256 ok)`);
