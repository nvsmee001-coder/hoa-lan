'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {parseEnv} = require('node:util');

const root = path.resolve(__dirname, '..');
function productionConfig({repo = root, home = os.homedir(), text} = {}) {
  if (typeof parseEnv !== 'function') throw new Error('Triển khai PM2 cần Node.js 22 trở lên.');
  const values = parseEnv(text === undefined ? fs.readFileSync(path.join(repo, '.env'), 'utf8') : text);
  for (const key of ['DB_PASSWORD', 'ADMIN_INITIAL_PASSWORD', 'LEGACY_DATA_DIR']) {
    if (!values[key] || values[key].startsWith('CHANGE_ME')) throw new Error(`Điền ${key} trong .env trước.`);
  }
  if (values.ADMIN_INITIAL_PASSWORD.length < 4 || values.ADMIN_INITIAL_PASSWORD.length > 200) {
    throw new Error('ADMIN_INITIAL_PASSWORD cần từ 4 đến 200 ký tự.');
  }
  for (const [key, expected] of [['INTERNAL_PORT', '3102'], ['SHOP_PORT', '3202'], ['DATABASE_PORT', '55436']]) {
    if (values[key] && values[key] !== expected) throw new Error(`${key} phải là ${expected} theo hạ tầng đã kiểm tra.`);
    values[key] = expected;
  }
  if (!path.isAbsolute(values.LEGACY_DATA_DIR) || path.resolve(values.LEGACY_DATA_DIR) === path.parse(repo).root) {
    throw new Error('LEGACY_DATA_DIR phải là đường dẫn tuyệt đối tới bộ JSON cũ.');
  }
  const url = new URL('postgresql://127.0.0.1:55436/hoa_lan_shop');
  url.username = 'hoa_lan_shop';
  url.password = encodeURIComponent(values.DB_PASSWORD);
  const common = {NODE_ENV: 'production', DATABASE_URL: url.href, ADMIN_INITIAL_PASSWORD: values.ADMIN_INITIAL_PASSWORD};
  const mediaLimit=Number(values.SHOP_MEDIA_LIMIT_MB||512);
  if(!Number.isSafeInteger(mediaLimit)||mediaLimit<1||mediaLimit>102400)throw new Error('SHOP_MEDIA_LIMIT_MB cần từ 1 đến 102400.');
  for(const key of ['CATALOG_MEDIA_LIMIT_MB','CUSTOMER_MEDIA_LIMIT_MB']){const value=Number(values[key]||256);if(!Number.isSafeInteger(value)||value<1||value>102400)throw new Error(key+' cần từ 1 đến 102400.');}
  const state = path.join(home, '.local/state/hoa-lan');
  const apps = [
    {name: 'hoa-lan-internal', cwd: repo, script: path.join(repo, 'server.js'),
      env: {...common, HOST: '127.0.0.1', PORT: '3102', DATA_DIR: values.LEGACY_DATA_DIR, SHOP_ORIGIN: 'https://dathoa.smee.vn'}},
    {name: 'hoa-lan-shop', cwd: path.join(repo, 'hoa-lan-shop'), script: path.join(repo, 'hoa-lan-shop/node_modules/next/dist/bin/next'),
      args: ['start', '--hostname', '127.0.0.1', '--port', '3202'], env: {...common,SHOP_MEDIA_DIR:path.join(home,'.local/share/hoa-lan-shop/media'),SHOP_MEDIA_LIMIT_MB:String(mediaLimit),CATALOG_MEDIA_LIMIT_MB:values.CATALOG_MEDIA_LIMIT_MB||'256',CUSTOMER_MEDIA_LIMIT_MB:values.CUSTOMER_MEDIA_LIMIT_MB||'256'}},
  ].map(app => ({...app, namespace: 'hoa-lan', exec_mode: 'fork', instances: 1, interpreter: process.execPath,
    watch: false, autorestart: true, min_uptime: '10s', max_restarts: 10, restart_delay: 3000,
    kill_timeout: 10000, merge_logs: true, time: true,
    out_file: path.join(state, `${app.name}.out.log`), error_file: path.join(state, `${app.name}.error.log`)}));
  return {root: repo, home, state, values, common, apps};
}

// A matching name alone is not permission to restart somebody else's process.
function inspectProcesses(processes, apps) {
  const own = [];
  for (const app of apps) {
    const matches = processes.filter(p => p.name === app.name);
    if (matches.length > 1) throw new Error(`Trùng nhiều tiến trình PM2 tên ${app.name}.`);
    for (const p of matches) {
      const e = p.pm2_env || {};
      if (e.namespace !== app.namespace || e.pm_cwd !== app.cwd || e.pm_exec_path !== app.script || e.exec_mode !== 'fork_mode') {
        throw new Error(`PM2 ${app.name} đang thuộc cấu hình khác. Chưa dừng tiến trình.`);
      }
      own.push(p);
    }
  }
  const others = processes.filter(p => !own.includes(p)).map(p => ({id: p.pm_id, name: p.name, pid: p.pid,
    namespace: p.pm2_env?.namespace, cwd: p.pm2_env?.pm_cwd, script: p.pm2_env?.pm_exec_path, status: p.pm2_env?.status}));
  return {own, others};
}

module.exports = {productionConfig, inspectProcesses};
