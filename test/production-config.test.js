'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {productionConfig, inspectProcesses} = require('../scripts/production-config');
const repo = path.resolve('test-fixtures/deploy-repo');
const home = path.resolve('test-fixtures/admin1');
const data = path.join(home, '.local/share/hoa-lan');
const text = `DB_PASSWORD='a$# b:%40/@?'\nADMIN_INITIAL_PASSWORD=1111\nLEGACY_DATA_DIR="${data.replace(/\\/g, '/')}"\n`;
const config = () => productionConfig({repo, home, text});
const processFor = (app, id) => ({name: app.name, pm_id: id, pid: 100 + id,
  pm2_env: {namespace: app.namespace, pm_cwd: app.cwd, pm_exec_path: app.script, exec_mode: 'fork_mode', status: 'online'}});

test('Both production apps use exactly the same loopback PostgreSQL; internal app cannot fall back to JSON', () => {
  const {apps} = config();
  assert.deepEqual(apps.map(a => a.name), ['hoa-lan-internal', 'hoa-lan-shop']);
  assert.equal(apps[0].env.DATABASE_URL, apps[1].env.DATABASE_URL);
  const u = new URL(apps[0].env.DATABASE_URL);
  assert.equal(u.hostname, '127.0.0.1'); assert.equal(u.port, '55436'); assert.equal(u.pathname, '/hoa_lan_shop');
  assert.equal(decodeURIComponent(u.password), 'a$# b:%40/@?');
  assert.equal(apps[1].env.ADMIN_INITIAL_PASSWORD, '1111');
  assert.equal(apps[1].env.SHOP_MEDIA_DIR,path.join(home,'.local/share/hoa-lan-shop/media'));
  assert.ok(!apps[0].env.SHOP_MEDIA_DIR);
  assert.equal(apps[0].env.HOST, '127.0.0.1'); assert.equal(apps[0].env.PORT, '3102');
  assert.deepEqual(apps[1].args, ['start', '--hostname', '127.0.0.1', '--port', '3202']);
  assert.equal(apps[1].cwd, path.join(repo, 'hoa-lan-shop'));
  for (const app of apps) {
    assert.equal(app.namespace, 'hoa-lan'); assert.equal(app.instances, 1); assert.equal(app.exec_mode, 'fork');
    assert.equal(app.watch, false); assert.ok(app.error_file.startsWith(home));
  }
});

test('Rejects unchecked ports and missing configuration instead of choosing an occupied service or local database', () => {
  for (const entry of ['INTERNAL_PORT=3101', 'SHOP_PORT=3200', 'DATABASE_PORT=55434', 'DB_PASSWORD=CHANGE_ME', 'LEGACY_DATA_DIR=relative']) {
    assert.throws(() => productionConfig({repo, home, text: `${text}\n${entry}`}));
  }
  assert.throws(() => productionConfig({repo, home, text: ''}));
});

test('A name collision with another project is rejected even when its name matches', () => {
  const {apps} = config();
  for (const change of [{namespace: 'other'}, {pm_cwd: '/another-project'}, {pm_exec_path: '/other/server.js'}, {exec_mode: 'cluster_mode'}]) {
    const p = processFor(apps[0], 4); Object.assign(p.pm2_env, change);
    assert.throws(() => inspectProcesses([p], apps), /cấu hình khác/);
  }
  const p = processFor(apps[0], 4);
  assert.throws(() => inspectProcesses([p, {...p, pm_id: 5}], apps), /Trùng/);
});

test('Only the two intended PM2 apps are selected; other apps are unchanged and their environment is excluded', () => {
  const {apps} = config();
  const foreign = {name: 'noxh-backend', pm_id: 1, pid: 42, pm2_env: {namespace: 'default', pm_cwd: '/other', pm_exec_path: '/other/server.js', status: 'online', DB_PASSWORD: 'secret-do-not-log'}};
  const own = apps.map((a, i) => processFor(a, 4 + i));
  const input = [foreign, ...own], snapshot = JSON.stringify(input);
  const result = inspectProcesses(input, apps);
  assert.deepEqual(result.own.map(p => p.pm_id), [4, 5]);
  assert.equal(result.others[0].name, 'noxh-backend'); assert.equal(result.others[0].pid, 42);
  assert.ok(!JSON.stringify(result.others).includes('secret-do-not-log'));
  assert.equal(JSON.stringify(input), snapshot);
});
