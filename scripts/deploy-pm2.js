'use strict';
// Run only from deploy/start-pm2.sh on the surveyed Linux VPS as admin1.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {execFileSync, spawn} = require('node:child_process');
const {productionConfig, inspectProcesses} = require('./production-config');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let appsMayBeStopped = false;
async function main() {
  appsMayBeStopped = false;
  if (process.platform !== 'linux' || os.userInfo().username !== 'admin1' || process.getuid() === 0) {
    throw new Error('Chạy deploy/start-pm2.sh bằng admin1 trên VPS Linux, không dùng sudo pm2.');
  }
  const cfg = productionConfig();
  const pmHome = path.join(cfg.home, '.pm2');
  if (process.env.PM2_HOME && path.resolve(process.env.PM2_HOME) !== pmHome) throw new Error('PM2_HOME khác daemon admin1 đã khảo sát.');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = path.join(cfg.home, 'backups/hoa-lan-common', timestamp);
  fs.mkdirSync(backup, {recursive: true, mode: 0o700});
  fs.mkdirSync(cfg.state, {recursive: true, mode: 0o700});
  const envFile = path.join(cfg.root, '.env');
  if (fs.statSync(envFile).uid !== process.getuid()) throw new Error('.env không thuộc admin1. Chưa thay đổi dịch vụ.');
  fs.chmodSync(envFile, 0o600);
  const env = {...process.env, PM2_HOME: pmHome};
  const composeKeys = ['DB_PASSWORD', 'ADMIN_INITIAL_PASSWORD', 'LEGACY_DATA_DIR', 'APP_UID', 'APP_GID', 'INTERNAL_PORT', 'SHOP_PORT', 'DATABASE_PORT'];
  const dockerEnv = {...env, ...Object.fromEntries(composeKeys.filter(k => cfg.values[k] !== undefined).map(k => [k, cfg.values[k]]))};
  function run(file, args, options = {}) {
    try {return (execFileSync(file, args, {cwd: cfg.root, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'], ...options}) || '').trim();}
    catch (error) {
      // stderr is useful for infrastructure failures; never print execFile's message
      // (it includes the complete command), connection strings or passwords.
      let detail = String(error.stderr || '').trim().replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, '[DATABASE_URL]');
      for (const secret of [cfg.values.DB_PASSWORD, cfg.values.ADMIN_INITIAL_PASSWORD]) {
        if (secret) detail = detail.split(secret).join('[đã ẩn]');
      }
      const command = path.basename(file) === 'systemctl' ? `systemctl ${args.join(' ')}` : `${path.basename(file)} ${args[0] || ''}`;
      throw new Error(`Lệnh ${command} thất bại (mã ${error.status ?? error.code ?? error.signal ?? 'không rõ'}).${detail ? '\n' + detail.slice(0, 1200) : ''}`);
    }
  }
  // sudo normally clears these variables. Preserve this explicit list, never the whole environment.
  const composeArgs = [`--preserve-env=${composeKeys.join(',')}`, 'docker', 'compose', '--project-name', 'hoa-lan-shop', '--file', path.join(cfg.root, 'compose.yaml')];
  const compose = (...args) => run('sudo', [...composeArgs, ...args], {env: dockerEnv});
  const docker = (...args) => run('sudo', ['docker', ...args], {env: dockerEnv});
  const pm = (...args) => run('/usr/bin/pm2', args);
  const pmList = () => JSON.parse(pm('jlist'));
  const inspect = name => JSON.parse(docker('inspect', name))[0];
  const sql = query => compose('exec', '-T', 'database', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'hoa_lan_shop', '-d', 'hoa_lan_shop', '-Atqc', query);
  const listening = port => Boolean(run('ss', ['-H', '-ltn', `sport = :${port}`]));
  const binding = (container, port, internal) => (container.NetworkSettings?.Ports?.[`${internal}/tcp`] || [])
    .some(p => p.HostIp === '127.0.0.1' && p.HostPort === String(port));
  const ownedContainer = (container, service) => container.Config?.Labels?.['com.docker.compose.project'] === 'hoa-lan-shop'
    && container.Config?.Labels?.['com.docker.compose.service'] === service;
  // Query a pattern and check names locally. Querying a missing exact unit may
  // exit nonzero even though listing the pattern succeeds on this VPS.
  const listStartupUnits = () => run('systemctl', ['list-unit-files', 'pm2*.service', '--no-legend', '--no-pager'])
    .split('\n').filter(Boolean).map(line => line.trim().split(/\s+/)[0]);
  const startupUnits = listStartupUnits();
  const userUnits = startupUnits.filter(unit => run('systemctl', ['show', unit, '--property=User', '--value']) === 'admin1');
  if (userUnits.length > 1) throw new Error('Có nhiều startup unit PM2 cho admin1. Chưa thay đổi dịch vụ; cần đối chiếu.');
  const startup = userUnits[0] || 'pm2-admin1.service';
  function inspectStartup() {
    if (!listStartupUnits().includes(startup)) return false;
    if (run('systemctl', ['show', startup, '--property=LoadState', '--value']) === 'not-found') return false;
    const user = run('systemctl', ['show', startup, '--property=User', '--value']);
    const command = run('systemctl', ['show', startup, '--property=ExecStart', '--value']);
    const variables = run('systemctl', ['show', startup, '--property=Environment', '--value']);
    const explicitHome = variables.match(/\bPM2_HOME=([^\s"]+)/)?.[1];
    if (user !== 'admin1' || !/pm2[^;]*resurrect/.test(command) || (explicitHome && explicitHome !== pmHome)) {
      throw new Error('Startup pm2-admin1 không khớp user/daemon đã khảo sát. Chưa sửa hoặc enable unit này.');
    }
    return true;
  }
  const hasStartup = inspectStartup();
  const names = docker('ps', '-a', '--format', '{{.Names}}').split('\n');
  const dbName = 'hoa-lan-shop-database-1';
  if (!names.includes(dbName)) throw new Error('Không thấy database hoa-lan đã khảo sát. Chưa tự tạo database thay thế.');
  const db = inspect(dbName);
  if (!ownedContainer(db, 'database') || !db.Mounts.some(m => m.Name === 'hoa-lan-shop_shop_pgdata' && m.Destination === '/var/lib/postgresql/data')) {
    throw new Error('Tên project/volume PostgreSQL không khớp. Chưa thay đổi container.');
  }
  const dbEnv = Object.fromEntries(db.Config.Env.map(v => {const i = v.indexOf('='); return [v.slice(0, i), v.slice(i + 1)];}));
  if (dbEnv.POSTGRES_DB !== 'hoa_lan_shop' || dbEnv.POSTGRES_USER !== 'hoa_lan_shop' || dbEnv.POSTGRES_PASSWORD !== cfg.values.DB_PASSWORD) {
    throw new Error('.env khác thông tin database đang tồn tại. Giữ nguyên mật khẩu cũ, không khởi tạo lại volume.');
  }
  // Test the real password over TCP before stopping apps; an ALTER ROLE may differ from Config.Env.
  compose('exec', '-T', 'database', 'sh', '-c', 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U hoa_lan_shop -d hoa_lan_shop -v ON_ERROR_STOP=1 -Atqc "SELECT 1"');
  if (listening(55436) && !binding(db, 55436, 5432)) throw new Error('55436 đang do dịch vụ khác giữ. Không dừng dịch vụ đó.');
  compose('config', '--quiet');
  const before = inspectProcesses(pmList(), cfg.apps);
  fs.writeFileSync(path.join(backup, 'other-pm2-processes.json'), JSON.stringify(before.others, null, 2), {mode: 0o600});
  for (const file of ['dump.pm2', 'dump.pm2.bak']) {
    if (fs.existsSync(path.join(pmHome, file))) fs.copyFileSync(path.join(pmHome, file), path.join(backup, file));
  }
  fs.copyFileSync(envFile, path.join(backup, 'environment.env'));
  fs.chmodSync(path.join(backup, 'environment.env'), 0o600);
  const legacyContainers = [];
  for (const [service, port] of [['app', 3202], ['internal', 3102]]) {
    const name = `hoa-lan-shop-${service}-1`;
    if (names.includes(name)) {
      const container = inspect(name);
      if (!ownedContainer(container, service)) throw new Error(`Container ${name} thuộc project khác.`);
      legacyContainers.push({name, service, port, container});
    }
  }
  // Resolve every occupied app port before stopping anything.
  for (const [name, port] of [['hoa-lan-internal', 3102], ['hoa-lan-shop', 3202]]) {
    if (!listening(port)) continue;
    const managed = before.own.find(p => p.name === name && p.pid > 0);
    if (managed) {
      if (!run('ss', ['-H', '-ltnp', `sport = :${port}`]).includes(`pid=${managed.pid},`)) throw new Error(`${port} không thuộc PID PM2 của hoa-lan.`);
      continue;
    }
    if (legacyContainers.some(c => c.port === port && binding(c.container, port, 3000))) continue;
    if (port === 3102) run('bash', ['deploy/stop-legacy-internal.sh', '--check']);
    else throw new Error('3202 đang thuộc ứng dụng khác. Chưa dừng hoặc thay đổi dịch vụ.');
  }
  const importedBefore = sql("SELECT to_regclass('public.internal_imports') IS NOT NULL") === 't'
    && sql("SELECT count(*) FROM internal_imports WHERE id='legacy-json-v1'") === '1';
  if (!importedBefore) {
    for (const file of ['catalog.json', 'admin.json', 'quotes.json']) JSON.parse(fs.readFileSync(path.join(cfg.values.LEGACY_DATA_DIR, file), 'utf8'));
    if (sql('SELECT (SELECT count(*) FROM orders),(SELECT count(*) FROM admin_audit)') !== '0|0') {
      throw new Error('Database chưa nhập JSON nhưng đã có đơn/chỉnh sửa. Chưa dừng bản cũ; cần đối chiếu dữ liệu.');
    }
    const products = JSON.parse(sql('SELECT json_agg(data ORDER BY id) FROM products'));
    const seed = require('../catalog.seed.json').products;
    if (!Array.isArray(products) || products.length !== seed.length || products.some(p => !seed.some(s => s.id === p.id && s.name === p.name && s.price === p.price))) {
      throw new Error('Danh mục đích đã khác seed. Chưa dừng bản cũ; không tự ghi đè.');
    }
    const legacy = JSON.parse(fs.readFileSync(path.join(cfg.values.LEGACY_DATA_DIR, 'catalog.json'), 'utf8'));
    require('../pricing').validateCatalog(legacy);
    const quotes = JSON.parse(fs.readFileSync(path.join(cfg.values.LEGACY_DATA_DIR, 'quotes.json'), 'utf8'));
    const admin = JSON.parse(fs.readFileSync(path.join(cfg.values.LEGACY_DATA_DIR, 'admin.json'), 'utf8'));
    if (!Array.isArray(quotes) || quotes.some(q => typeof q.id !== 'string' || !Number.isFinite(q.ts)) || !admin.salt || !admin.hash) {
      throw new Error('Báo giá/mật khẩu JSON nguồn không hợp lệ. Chưa dừng bản cũ.');
    }
  }
  console.log('Đã đối chiếu PM2, cổng, database và volume. Sao lưu PostgreSQL trước khi chuyển.');
  const dump = path.join(backup, 'database.dump');
  await new Promise((resolve, reject) => {
    const out = fs.openSync(dump, 'wx', 0o600);
    const child = spawn('sudo', [...composeArgs, 'exec', '-T', 'database', 'pg_dump', '-U', 'hoa_lan_shop', '-d', 'hoa_lan_shop', '-Fc'],
      {cwd: cfg.root, env: dockerEnv, stdio: ['ignore', out, 'pipe']});
    fs.closeSync(out);
    child.stderr.resume();
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('pg_dump thất bại. Chưa chuyển ứng dụng.')));
  });
  if (fs.statSync(dump).size < 100) throw new Error('Bản dump rỗng. Chưa chuyển ứng dụng.');
  const dumpFd = fs.openSync(dump, 'r');
  try {run('sudo', [...composeArgs, 'exec', '-T', 'database', 'pg_restore', '--list'], {env: dockerEnv, stdio: [dumpFd, 'pipe', 'pipe']});}
  finally {fs.closeSync(dumpFd);}
  const mediaDir=cfg.apps.find(app=>app.name==='hoa-lan-shop').env.SHOP_MEDIA_DIR;
  if(mediaDir&&fs.existsSync(mediaDir))run('tar',['-czf',path.join(backup,'customer-media.tar.gz'),'-C',mediaDir,'.']);
  // Updating a running Next server while npm ci/build replaces its files is unsafe.
  // First deployment keeps the Docker app and old nohup app alive during the build.
  for (const p of before.own) {appsMayBeStopped = true; pm('stop', String(p.pm_id));}
  console.log('Cài dependency và build shop. Các ứng dụng PM2 khác vẫn giữ nguyên.');
  run('npm', ['ci', '--no-audit', '--no-fund'], {stdio: 'inherit'});
  run('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], {cwd: cfg.apps[1].cwd, stdio: 'inherit'});
  // Build must not migrate or seed the live database.
  const buildEnv = {...env, NODE_ENV: 'production'};
  delete buildEnv.DATABASE_URL;
  delete buildEnv.ALLOW_LOCAL_DB;
  run('npm', ['run', 'build'], {cwd: cfg.apps[1].cwd, env: buildEnv, stdio: 'inherit'});
  console.log('Build xong. Chuyển riêng hai ứng dụng hoa-lan sang PM2.');
  appsMayBeStopped = true;
  for (const c of legacyContainers) docker('stop', c.name);
  if (!before.own.some(p => p.name === 'hoa-lan-internal')) run('bash', ['deploy/stop-legacy-internal.sh']);
  if (listening(3102) || listening(3202)) throw new Error('Cổng app chưa trống sau khi dừng đúng tiến trình. Không kill thêm tiến trình.');
  compose('up', '-d', '--no-deps', 'database');
  for (let i = 0; i < 40; i++) {
    if (inspect(dbName).State.Health?.Status === 'healthy') break;
    if (i === 39) throw new Error('PostgreSQL chưa healthy. Giữ nguyên volume và backup.');
    await wait(1000);
  }
  if (!binding(inspect(dbName), 55436, 5432)) throw new Error('PostgreSQL chưa bind 127.0.0.1:55436.');
  const appEnv = {...env, ...cfg.common, DATA_DIR: cfg.values.LEGACY_DATA_DIR};
  run(process.execPath, ['--import', 'tsx', 'scripts/migrate.ts'], {cwd: cfg.apps[1].cwd, env: appEnv, stdio: 'inherit'});
  const imported = sql("SELECT count(*) FROM internal_imports WHERE id='legacy-json-v1'") === '1';
  if (!imported) {
    // Importer additionally checks destination products/orders/audit and runs atomically.
    for (const file of ['catalog.json', 'admin.json', 'quotes.json']) {
      JSON.parse(fs.readFileSync(path.join(cfg.values.LEGACY_DATA_DIR, file), 'utf8'));
    }
    run('tar', ['-czf', path.join(backup, 'legacy-json.tar.gz'), '-C', cfg.values.LEGACY_DATA_DIR, '.']);
    run(process.execPath, ['scripts/import-internal-data.js'], {env: appEnv, stdio: 'inherit'});
  }
  // Recheck names immediately before PM2 start/restart; never operate on a namespace/all.
  inspectProcesses(pmList(), cfg.apps);
  for (const app of cfg.apps) pm('startOrRestart', path.join(cfg.root, 'ecosystem.config.js'), '--only', app.name, '--update-env');
  for (const [port, internal] of [[3102, true], [3202, false]]) {
    let ready = false;
    for (let i = 0; i < 45; i++) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/catalog`, {signal: AbortSignal.timeout(5000)});
        const catalog = await response.json();
        if (response.ok && Array.isArray(catalog.products) && (internal ? catalog.sharedDatabase === true : catalog.shop && Array.isArray(catalog.recipes))) {ready = true; break;}
      } catch {}
      await wait(1000);
    }
    if (!ready) throw new Error(`API ${port} chưa sẵn sàng. Xem pm2 logs đúng tên hoa-lan; chưa đổi Nginx.`);
  }
  const after = inspectProcesses(pmList(), cfg.apps);
  try {assert.deepEqual(after.others, before.others);} catch {
    throw new Error('Một tiến trình PM2 khác đã thay đổi trong lúc triển khai. Chưa pm2 save; đối chiếu backup metadata.');
  }
  pm('save');
  // Reuse this user's existing startup unit; do not restart the PM2 daemon.
  if (!hasStartup) {
    run('sudo', ['env', `PATH=${process.env.PATH}`, `PM2_HOME=${pmHome}`, '/usr/bin/pm2', 'startup', 'systemd', '-u', 'admin1', '--hp', cfg.home]);
  }
  if (!inspectStartup()) throw new Error('PM2 chưa tạo được startup unit. Hai app vẫn chạy; giữ dữ liệu và kiểm tra pm2-admin1.');
  run('sudo', ['systemctl', 'enable', startup]);
  const {finishBackup,pruneBackups}=require('./backup-retention');finishBackup(backup);pruneBackups(path.dirname(backup),2);
  console.log(`Xong: hai API thật đã sẵn sàng, PM2 đã lưu; startup ${startup}; các tiến trình khác giữ nguyên. Backup: ${backup}`);
  console.log('Tiếp theo: bash deploy/configure-dathoa-http.sh');
}
module.exports = {main};
if (require.main === module) main().catch(error => {
  // Do not print execFile errors, command environments or database URLs.
  console.error(`Triển khai dừng: ${error.message}`);
  console.error(appsMayBeStopped
    ? 'Giữ volume, DB_PASSWORD và backup. Hai app có thể đang tạm dừng; sửa lỗi rồi chạy lại bộ cài.'
    : 'Dừng ở bước kiểm tra/cài dependency: chưa dừng app hoặc sửa database/Nginx. Sửa lỗi rồi chạy lại bộ cài.');
  process.exitCode = 1;
});
