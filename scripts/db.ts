/**
 * PostgreSQL lokal untuk Stoqo (Smart Stock Management).
 *
 * Perintah:
 *   npm run db:start   -> inisialisasi (bila perlu), jalankan server, buat database
 *   npm run db:stop    -> hentikan server yang berjalan di latar belakang
 *   npm run db:status  -> cek apakah server dapat dihubungi
 *
 * Skrip ini memakai binary PostgreSQL 17 dari paket `embedded-postgres`, sehingga
 * proyek bisa dijalankan tanpa instalasi PostgreSQL/Docker terpisah.
 * Jika Anda sudah memiliki PostgreSQL, cukup set DATABASE_URL di .env lalu
 * jalankan `npm run db:push && npm run db:seed` tanpa menjalankan skrip ini.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import 'dotenv/config';

const ROOT = process.cwd();
const PORT = Number(process.env.PG_PORT ?? 5432);
const DATABASE = process.env.PG_DATABASE ?? 'supplylens';
const DATA_DIR = process.env.PG_DATA_DIR
  ? path.resolve(ROOT, process.env.PG_DATA_DIR)
  : path.join(ROOT, '.pgdata');
const PID_FILE = path.join(ROOT, '.pgdata.pid');
const LOG_FILE = path.join(ROOT, '.pgdata.log');

function isPortOpen(port: number, host = '127.0.0.1', timeout = 1000): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
    socket.connect(port, host);
  });
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function start() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const logStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'postgres',
    port: PORT,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: (message: string | Error) => logStream.write(`${message}\n`),
    onError: (message: unknown) => logStream.write(`[error] ${String(message)}\n`),
  });

  // Cek apakah cluster sudah pernah diinisialisasi.
  const alreadyInitialised = fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'));
  if (!alreadyInitialised) {
    console.log(`[db] Menginisialisasi cluster PostgreSQL di ${DATA_DIR} ...`);
    await pg.initialise();
  }

  // Cek apakah sudah ada PostgreSQL lain yang berjalan di port ini.
  if (await isPortOpen(PORT)) {
    console.log(`[db] Port ${PORT} sudah terbuka. Mencoba terhubung ke PostgreSQL yang ada ...`);
  } else {
    console.log(`[db] Menjalankan PostgreSQL di localhost:${PORT} ...`);
    await pg.start();
  }

  // Buat database bila belum ada.
  try {
    const client = pg.getPgClient();
    await client.connect();
    const check = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [DATABASE]);
    if (check.rowCount === 0) {
      console.log(`[db] Membuat database "${DATABASE}" ...`);
      await client.end();
      await pg.createDatabase(DATABASE);
    } else {
      await client.end();
    }
  } catch (error) {
    // Jika server eksternal yang berjalan, kita tidak bisa memakai createDatabase embedded.
    console.warn(
      `[db] Tidak dapat memverifikasi database secara otomatis (${(error as Error).message}). ` +
        `Pastikan database "${DATABASE}" tersedia.`
    );
  }

  fs.writeFileSync(PID_FILE, String(process.pid));
  console.log(`[db] Siap! DATABASE_URL=postgresql://postgres:postgres@localhost:${PORT}/${DATABASE}`);
  console.log('[db] Tekan Ctrl+C untuk menghentikan PostgreSQL.');

  const shutdown = async () => {
    console.log('\n[db] Menghentikan PostgreSQL ...');
    try {
      await pg.stop();
    } catch {
      // abaikan bila server dihentikan paksa
    }
    try {
      fs.rmSync(PID_FILE, { force: true });
    } catch {
      // noop
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Jaga proses tetap hidup selama PostgreSQL berjalan.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    await wait(60_000);
    if (!(await isPortOpen(PORT))) {
      console.error('[db] Koneksi ke PostgreSQL terputus.');
      process.exit(1);
    }
  }
}

async function stop() {
  if (!fs.existsSync(PID_FILE)) {
    console.log('[db] Tidak ada PID server yang tercatat. Server mungkin tidak berjalan.');
    return;
  }
  const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
  if (!pid) {
    console.log('[db] PID tidak valid.');
    return;
  }
  try {
    process.kill(pid, 'SIGTERM');
    await wait(1500);
  } catch {
    // proses mungkin sudah berhenti
  }
  // Hentikan juga proses postgres anak melalui pg_ctl bila tersedia.
  const pgCtl = path.join(
    ROOT,
    'node_modules',
    '@embedded-postgres',
    'windows-x64',
    'native',
    'bin',
    'pg_ctl.exe'
  );
  if (fs.existsSync(pgCtl)) {
    const child = spawn(pgCtl, ['stop', '-D', DATA_DIR, '-m', 'fast'], { stdio: 'ignore' });
    await new Promise<void>((resolve) => {
      child.on('exit', () => resolve());
      child.on('error', () => resolve());
    });
  }
  fs.rmSync(PID_FILE, { force: true });
  console.log('[db] Server dihentikan.');
}

async function status() {
  const open = await isPortOpen(PORT);
  console.log(open ? `[db] PostgreSQL berjalan di localhost:${PORT}.` : `[db] PostgreSQL tidak berjalan di localhost:${PORT}.`);
  process.exitCode = open ? 0 : 1;
}

const command = process.argv[2] ?? 'start';
if (command === 'start') {
  start().catch((error) => {
    console.error('[db] Gagal menjalankan PostgreSQL:', error);
    process.exit(1);
  });
} else if (command === 'stop') {
  stop();
} else if (command === 'status') {
  status();
} else {
  console.log('Gunakan: tsx scripts/db.ts [start|stop|status]');
}
