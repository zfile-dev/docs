import { REGISTRIES, RELEASE } from './installConfig.js';

export const defaults = {
  port: '8080', registry: 'dockerhub', withConfig: false,
  ...pathsForRoot('/root/zfile-pro'),
  database: 'sqlite', folders: [],
};

export function pathsForRoot(root) {
  const base = String(root || '').replace(/\/+$/, '');
  return {
    rootDir: base,
    dbDir: base + '/db',
    logDir: base + '/logs',
    cacheDir: base + '/cache',
    uploadDir: base + '/tus',
    configFile: base + '/application.properties',
    mysqlDir: base + '/mysql',
  };
}

export function nextFolder(folders) {
  const used = new Set(folders.map(folder => folder.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  return { slot, source: '', target: '' };
}

export function mounts(options) {
  return [
    [options.dbDir, '/root/.zfile-v4/db'],
    [options.logDir, '/root/.zfile-v4/logs'],
    [options.cacheDir, '/root/.zfile-v4/cache'],
    [options.uploadDir, '/tmp/tus'],
    ...options.folders.map(({ source, target }) => [source, target ?? source]),
    ...(options.withConfig ? [[options.configFile, '/root/application.properties']] : []),
    ['/var/run/docker.sock', '/var/run/docker.sock:ro'],
  ];
}

export function validate(options, { passwordVariable = false } = {}) {
  if (!/^[1-9]\d{0,4}$/.test(options.port) || Number(options.port) > 65535) return '端口请填写 1 到 65535 之间的整数。';
  if (!REGISTRIES.some((r) => r.id === options.registry)) return '请选择镜像来源。';
  if (!Array.isArray(options.folders) || options.folders.some(f => !f || !Number.isSafeInteger(f.slot)
    || f.slot < 0 || typeof f.source !== 'string' || typeof (f.target ?? f.source) !== 'string')
    || new Set(options.folders.map(f => f.slot)).size !== options.folders.length) return '文件目录设置无效，请恢复默认设置。';
  const missing = options.folders.findIndex(f => !f.source.trim());
  if (missing !== -1) return '请填写第 ' + (missing + 1) + ' 行宿主机目录，或移除这一行。';
  const folderTargets = options.folders.map(f => f.target ?? f.source);
  if (folderTargets.some(target => !target.trim())) return '请填写每一行的 ZFile 容器内路径，或移除这一行。';
  const paths = mounts(options).map(([host]) => host);
  const targets = folderTargets;
  const database = options.mysql ? 'mysql' : (options.database || 'sqlite');
  if (database !== 'sqlite') paths.push(options.mysqlDir);
  const isValidPath = value => typeof value === 'string' && value.startsWith('/') && value === value.trim()
    && !/[:$\x00-\x1f]/.test(value) && !value.split('/').some((part) => ['.', '..'].includes(part));
  if (!isValidPath(options.rootDir) || paths.some(value => !isValidPath(value)) || targets.some(value => !isValidPath(value))) {
    return '请使用绝对路径，避免冒号、美元符号、换行和相对目录。';
  }
  const seen = [];
  for (const value of paths) {
    const path = value.replace(/\/+/g, '/').replace(/\/$/, '');
    if (!path || seen.some((prev) => prev === path || prev.startsWith(path + '/') || path.startsWith(prev + '/'))) {
      return '各目录应相互独立。请勿挂载根目录、重复目录或父子目录。';
    }
    seen.push(path);
  }
  const seenTargets = ['/root/.zfile-v4', '/tmp/tus', '/var/run/docker.sock', '/root/application.properties'];
  for (const value of targets) {
    const path = value.replace(/\/+/g, '/').replace(/\/$/, '');
    if (!path || seenTargets.some((prev) => prev === path || prev.startsWith(path + '/') || path.startsWith(prev + '/'))) {
      return 'ZFile 容器内路径不能与系统目录或其他映射路径重复、互相包含。';
    }
    seenTargets.push(path);
  }
  if (options.withConfig && options.configFile.endsWith('/')) return '配置文件路径应包含文件名。';
  if (database !== 'sqlite' && !passwordVariable && !/^[A-Za-z0-9_.!@+%-]{12,64}$/.test(options.password)) {
    return '数据库密码请用 12 至 64 位字母、数字或 _ . ! @ + % - 。';
  }
}

const shell = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
const yaml = (s) => "'" + s.replaceAll("'", "''") + "'";

function image(options, validation) {
  const error = validate(options, validation);
  if (error) throw new Error(error);
  return REGISTRIES.find((r) => r.id === options.registry).image;
}

export function dockerRun(options) {
  return [
    'docker run -d --name zfile-pro --restart unless-stopped',
    '-p ' + options.port + ':8080',
    ...mounts(options).map((mount) => '-v ' + shell(mount.join(':'))),
    image(options),
  ].join(' \\\n  ');
}

export function compose(options, { passwordVariable = false } = {}) {
  // AI 预览通过变量引用服务器本地的密码，两处连接配置必须一致。
  const password = passwordVariable ? '"${ZFILE_DB_PASSWORD:?请在本地设置 ZFILE_DB_PASSWORD}"' : yaml(options.password || '');
  const database = options.mysql ? 'mysql' : (options.database || 'sqlite');
  const externalDatabase = database === 'mysql' || database === 'postgres';
  const databaseService = database === 'postgres' ? 'postgres' : 'mysql';
  const databaseSettings = database === 'postgres' ? {
    driver: 'org.postgresql.Driver',
    url: 'jdbc:postgresql://postgres:5432/zfile',
    image: 'postgres:16',
    dataPath: '/var/lib/postgresql/data',
    database: 'zfile',
    user: 'zfile',
    healthcheck: 'pg_isready -U zfile -d zfile',
  } : {
    driver: 'com.mysql.cj.jdbc.Driver',
    url: 'jdbc:mysql://mysql:3306/zfile?characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true',
    image: 'mysql:8.4',
    dataPath: '/var/lib/mysql',
    database: 'zfile',
    user: 'zfile',
    healthcheck: 'mysqladmin ping -h 127.0.0.1',
  };
  const databaseBlock = externalDatabase ? `
    depends_on:
      ${databaseService}:
        condition: service_healthy
    environment:
      SPRING_DATASOURCE_DRIVER_CLASS_NAME: ${databaseSettings.driver}
      SPRING_DATASOURCE_URL: '${databaseSettings.url}'
      SPRING_DATASOURCE_USERNAME: ${databaseSettings.user}
      SPRING_DATASOURCE_PASSWORD: ${password}` : '';
  const service = externalDatabase ? `

  ${databaseService}:
    image: ${databaseSettings.image}
    container_name: zfile-${databaseService}
    restart: unless-stopped
    environment:
      ${database === 'postgres' ? `POSTGRES_DB: ${databaseSettings.database}
      POSTGRES_USER: ${databaseSettings.user}
      POSTGRES_PASSWORD: ${password}` : `MYSQL_DATABASE: ${databaseSettings.database}
      MYSQL_USER: ${databaseSettings.user}
      MYSQL_PASSWORD: ${password}
      MYSQL_RANDOM_ROOT_PASSWORD: 'yes'`}
      TZ: Asia/Shanghai
    volumes:
      - ${yaml(options.mysqlDir + ':' + databaseSettings.dataPath)}
    healthcheck:
      test: ["CMD-SHELL", "${databaseSettings.healthcheck}"]
      interval: 5s
      timeout: 5s
      retries: 30` : '';

  return `services:
  zfile:
    image: ${image(options, { passwordVariable })}
    container_name: zfile-pro
    restart: unless-stopped${databaseBlock}
    ports:
      - '${options.port}:8080'
    volumes:
${mounts(options).map((mount) => '      - ' + yaml(mount.join(':'))).join('\n')}${service}`;
}

export function downloadConfig(path) {
  return `config=${shell(path)}
mkdir -p "$(dirname "$config")" &&
if [ -e "$config" ]; then
  test -f "$config" || { echo "配置路径已存在但不是文件: $config" >&2; exit 1; }
  echo "配置文件已存在，保留原文件: $config"
else
  curl -fSL ${RELEASE}/application.properties -o "$config.tmp" &&
  mv "$config.tmp" "$config"
fi`;
}

export function shellPath(path) {
  if (path === '~/zfile-pro') return '"$HOME/zfile-pro"';
  if (path.startsWith('~/')) return '"$HOME"/' + shell(path.slice(2));
  return shell(path);
}

export function linuxInstall(arch, directory = '~/zfile-pro') {
  const file = 'zfile-pro-release_linux_' + (arch === 'arm64' ? 'arm' : 'amd64') + '.tar.gz';
  const installDir = shellPath(directory.trim());
  return `mkdir -p ${installDir} && cd ${installDir} &&
  curl -fL ${RELEASE}/${file} -o zfile.tar.gz &&
  tar -xzf zfile.tar.gz &&
  chmod +x bin/*.sh bin/zfile-manager &&
  ./bin/start.sh`;
}
