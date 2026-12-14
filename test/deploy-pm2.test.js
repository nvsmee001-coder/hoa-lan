'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {EventEmitter} = require('node:events');
const {createRequire} = require('node:module');
const {productionConfig, inspectProcesses} = require('../scripts/production-config');

// Exercise the installer with a simulated surveyed VPS. No system commands are run.
async function scenario(t, {collision = false, startupMissing = false, unitListError = false} = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hoa-lan-deploy-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  const data = path.join(folder, 'legacy');
  fs.mkdirSync(data); fs.mkdirSync(path.join(folder, '.pm2'));
  const text = `DB_PASSWORD=existing-db-password\nADMIN_INITIAL_PASSWORD=1111\nLEGACY_DATA_DIR="${data.replace(/\\/g, '/')}"\n`;
  fs.writeFileSync(path.join(folder, '.env'), text);
  fs.writeFileSync(path.join(folder, '.pm2/dump.pm2'), 'old-pm2-dump');
  fs.writeFileSync(path.join(data, 'catalog.json'), JSON.stringify(require('../catalog.seed.json')));
  fs.writeFileSync(path.join(data, 'quotes.json'), '[]');
  fs.writeFileSync(path.join(data, 'admin.json'), '{"salt":"original-salt","hash":"original-hash"}');
  const cfg = productionConfig({repo: folder, home: folder, text});
  const other = {name: 'noxh-backend', pm_id: 1, pid: 77, pm2_env: {namespace: 'default', pm_cwd: '/noxh', pm_exec_path: '/noxh/server.js', status: 'online'}};
  const processes = [other];
  if (collision) processes.push({name: 'hoa-lan-internal', pm_id: 2, pid: 88, pm2_env: {namespace: 'another-project'}});
  const commands = [];
  let oldInternal = true, oldShop = true, published = false, imported = false, saved = false;
  let startupCreated = !startupMissing;
  const container = service => ({Config: {Labels: {'com.docker.compose.project': 'hoa-lan-shop', 'com.docker.compose.service': service},
    Env: ['POSTGRES_DB=hoa_lan_shop', 'POSTGRES_USER=hoa_lan_shop', 'POSTGRES_PASSWORD=existing-db-password']},
    Mounts: [{Name: 'hoa-lan-shop_shop_pgdata', Destination: '/var/lib/postgresql/data'}],
    State: {Health: {Status: 'healthy'}}, NetworkSettings: {Ports: service === 'database'
      ? (published ? {'5432/tcp': [{HostIp: '127.0.0.1', HostPort: '55436'}]} : {})
      : {'3000/tcp': [{HostIp: '127.0.0.1', HostPort: '3202'}]}}});
  function exec(file, args, options) {
    const c = [file, ...args].join(' '); commands.push(c);
    if (file === 'systemctl') {
      if (args[0] === 'list-unit-files') {
        if (unitListError) throw Object.assign(new Error('do not print the complete command'), {status: 1, stderr: 'Failed to connect to bus: Permission denied existing-db-password 1111 postgresql://user:secret@host/db'});
        if (args[1] === 'pm2-admin1.service' && !startupCreated) throw Object.assign(new Error('Unit file pm2-admin1.service does not exist.'), {status: 1});
        return (startupCreated ? 'pm2-admin1.service enabled enabled\n' : '') + 'pm2-admin2.service enabled enabled\npm2-kiensmee.service enabled enabled';
      }
      if (c.includes('LoadState')) return 'loaded';
      if (c.includes('--property=User')) return args[1] === 'pm2-admin2.service' ? 'admin2' : args[1] === 'pm2-kiensmee.service' ? 'kiensmee' : 'admin1';
      if (c.includes('ExecStart')) return '/usr/bin/pm2 resurrect';
      if (c.includes('Environment')) return `PM2_HOME=${path.join(folder, '.pm2')}`;
    }
    if (file === 'sudo' && c.includes('pm2 startup')) startupCreated = true;
    if (c.includes('docker ps')) return 'hoa-lan-shop-database-1\nhoa-lan-shop-app-1\nforeign-database';
    if (c.includes('docker inspect')) return JSON.stringify([container(args.at(-1).includes('database') ? 'database' : 'app')]);
    if (c.includes('to_regclass')) return 't';
    if (c.includes("id='legacy-json-v1'")) return imported ? '1' : '0';
    if (c.includes('count(*) FROM orders')) return '0|0';
    if (c.includes('json_agg')) return JSON.stringify(require('../catalog.seed.json').products);
    if (file === 'ss') {
      const app = processes.find(p => p.name === (args.at(-1).endsWith('3102') ? 'hoa-lan-internal' : args.at(-1).endsWith('3202') ? 'hoa-lan-shop' : '') && p.pid > 0);
      if (app) return `LISTEN users:node,pid=${app.pid},`;
      return args.at(-1).endsWith('3102') && oldInternal ? 'LISTEN users:node,pid=99,'
        : args.at(-1).endsWith('3202') && oldShop ? 'LISTEN' : args.at(-1).endsWith('55436') && published ? 'LISTEN' : '';
    }
    if (file === 'bash' && !args.includes('--check')) oldInternal = false;
    if (c.includes('docker stop hoa-lan-shop-app-1')) oldShop = false;
    if (c.includes(' up -d --no-deps database')) published = true;
    if (args.includes('scripts/import-internal-data.js')) imported = true;
    if (file === '/usr/bin/pm2') {
      if (args[0] === 'jlist') return JSON.stringify(processes);
      if (args[0] === 'stop') {const p = processes.find(p => String(p.pm_id) === args[1]); p.pid = 0; p.pm2_env.status = 'stopped';}
      if (args[0] === 'startOrRestart') {
        const app = cfg.apps.find(a => a.name === args[args.indexOf('--only') + 1]);
        const prior = processes.find(p => p.name === app.name);
        if (prior) {prior.pid = prior.pm_id + 200; prior.pm2_env.status = 'online';}
        else processes.push({name: app.name, pm_id: processes.length + 3, pid: processes.length + 100,
            pm2_env: {namespace: app.namespace, pm_cwd: app.cwd, pm_exec_path: app.script, exec_mode: 'fork_mode', status: 'online'}});
      }
      if (args[0] === 'save') saved = true;
    }
    return options.stdio === 'inherit' ? null : '';
  }
  const filename = path.resolve(__dirname, '../scripts/deploy-pm2.js');
  const realRequire = createRequire(filename);
  const module = {exports: {}};
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {module, console: {log() {}}, URL, AbortSignal,
    process: {platform: 'linux', getuid: () => 1000, env: {}, execPath: process.execPath}, setTimeout,
    fetch: async url => ({ok: true, json: async () => ({products: [], recipes: [], shop: {}, sharedDatabase: url.includes('3102')})}),
    require: name => {
      if (name === './production-config') return {productionConfig: () => cfg, inspectProcesses};
      if (name === 'node:os') return {userInfo: () => ({username: 'admin1'})};
      if (name === 'node:fs') return {...fs, statSync: file => ({...fs.statSync(file), uid: 1000})};
      if (name === 'node:child_process') return {execFileSync: exec, spawn: (file, args, options) => {
        commands.push([file, ...args].join(' ')); fs.writeSync(options.stdio[1], Buffer.alloc(200, 42));
        const child = new EventEmitter(); child.stderr = {resume() {}};
        process.nextTick(() => child.emit('exit', 0)); return child;
      }};
      return realRequire(name);
    }}, {filename});
  return {run: () => module.exports.main(), commands, cfg, get saved() {return saved;}, folder};
}

test('PM2 transition backs up before stopping the old app, imports once, and targets only this project', async t => {
  const s = await scenario(t); await s.run();
  assert.ok(s.saved);
  const dump = s.commands.findIndex(c => c.includes('pg_dump'));
  const stop = s.commands.findIndex(c => c.includes('docker stop'));
  const importAt = s.commands.findIndex(c => c.includes('scripts/import-internal-data.js'));
  assert.ok(dump >= 0 && dump < stop && stop < importAt);
  assert.ok(s.commands.some(c => c.includes('pg_restore --list')));
  const pm = s.commands.filter(c => c.startsWith('/usr/bin/pm2'));
  assert.equal(pm.filter(c => c.includes('startOrRestart')).length, 2);
  assert.ok(pm.filter(c => c.includes('startOrRestart')).every(c => c.includes('--only hoa-lan-')));
  assert.ok(!s.commands.some(c => /restart all|delete all|docker.*down|foreign-database.*stop/.test(c)));
  assert.ok(!s.commands.some(c => c.includes('pm2 startup')), 'reuse existing startup, without recreating or restarting daemon');
  await s.run();
  assert.equal(s.commands.filter(c => c.includes('scripts/import-internal-data.js')).length, 1, 'later updates must not reimport source JSON');
  assert.equal(fs.readFileSync(path.join(s.folder, 'legacy/admin.json'), 'utf8'), '{"salt":"original-salt","hash":"original-hash"}');
  assert.equal(fs.readFileSync(path.join(s.folder, '.pm2/dump.pm2'), 'utf8'), 'old-pm2-dump');
});

test('An existing PM2 name belonging to another project aborts before dependency install, database recreate or stopping any app', async t => {
  const s = await scenario(t, {collision: true});
  await assert.rejects(s.run(), /cấu hình khác/);
  assert.ok(!s.saved);
  assert.ok(!s.commands.some(c => /npm|docker stop| up -d|pm2 stop|startOrRestart/.test(c)));
});

test('Updating preserves customer images and archives the media directory before stopping this project',async t=>{
 const s=await scenario(t),dir=s.cfg.apps.find(a=>a.name==='hoa-lan-shop').env.SHOP_MEDIA_DIR;
 fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'image-fixture'),'existing-customer-image');
 await s.run();const backup=s.commands.findIndex(c=>c.startsWith('tar ')&&c.includes('customer-media.tar.gz'));
 assert.ok(backup>=0);assert.ok(backup<s.commands.findIndex(c=>c.includes('docker stop')));
 assert.ok(s.commands[backup].includes(dir));assert.equal(fs.readFileSync(path.join(dir,'image-fixture'),'utf8'),'existing-customer-image');
});

test('VPS with only admin2/kiensmee startup units can create admin1 startup without querying a missing exact unit or modifying theirs', async t => {
  const s = await scenario(t, {startupMissing: true}); await s.run();
  assert.ok(s.saved);
  assert.ok(!s.commands.some(c => c.startsWith('systemctl list-unit-files pm2-admin1.service')));
  assert.equal(s.commands.filter(c => c.includes('pm2 startup')).length, 1);
  assert.ok(s.commands.find(c => c.includes('pm2 startup')).includes('-u admin1'));
  assert.ok(s.commands.some(c => c === 'sudo systemctl enable pm2-admin1.service'));
  assert.ok(!s.commands.some(c => /sudo systemctl.*pm2-(admin2|kiensmee)/.test(c)));
});

test('A real systemctl listing error stays fatal and reports useful stderr without credentials', async t => {
  const s = await scenario(t, {unitListError: true});
  await assert.rejects(s.run(), error => {
    assert.match(error.message, /systemctl list-unit-files pm2\*\.service/);
    assert.match(error.message, /Permission denied/);
    for (const secret of ['existing-db-password', '1111', 'user:secret']) assert.ok(!error.message.includes(secret));
    return true;
  });
  assert.ok(!s.commands.some(c => /npm|docker stop| up -d|pm2 stop|startOrRestart/.test(c)));
});

test('Owner-approved retention keeps two verified deployments, initial JSON and unknown folders',async t=>{
 const {finishBackup,pruneBackups}=require('../scripts/backup-retention'),root=fs.mkdtempSync(path.join(os.tmpdir(),'orchid-backup-policy-')),base=path.join(root,'hoa-lan-common');fs.mkdirSync(base);
 t.after(()=>{const checked=path.resolve(root);assert.equal(path.dirname(checked),path.resolve(os.tmpdir()));assert.ok(path.basename(checked).startsWith('orchid-backup-policy-'));fs.rmSync(checked,{recursive:true,force:true});});
 const dirs=[];for(let n=1;n<=5;n++){const dir=path.join(base,'2026-12-14T00-00-0'+n+'.000Z');fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'database.dump'),'backup');finishBackup(dir);dirs.push(dir);}
 fs.writeFileSync(path.join(dirs[0],'legacy-json.tar.gz'),'original');const unknown=path.join(base,'2026-12-13T00-00-00.000Z');fs.mkdirSync(unknown);fs.writeFileSync(path.join(unknown,'database.dump'),'unmarked');
 assert.equal(pruneBackups(base),2);assert.ok(fs.existsSync(dirs[0]));assert.ok(!fs.existsSync(dirs[1]));assert.ok(!fs.existsSync(dirs[2]));assert.ok(fs.existsSync(dirs[3]));assert.ok(fs.existsSync(dirs[4]));assert.ok(fs.existsSync(unknown));assert.throws(()=>pruneBackups(root));
});
