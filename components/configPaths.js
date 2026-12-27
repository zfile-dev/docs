// 配置教程与备份、排障页面共用宿主机路径。容器的配置文件路径是首次挂载时的建议位置。
import { defaults, pathsForRoot } from './install-wizard/commandGenerator.js';

function container(root) {
  const { configFile, dbDir, logDir, cacheDir, uploadDir } = pathsForRoot(root);
  return { config: configFile, db: dbDir + '/', logs: logDir + '/', cache: cacheDir + '/', tus: uploadDir + '/' };
}

const linuxData = { db: '~/.zfile-v4/db/', logs: '~/.zfile-v4/logs/' };
const scriptProject = '~/docker/zfile-pro';

export const locations = {
  script: { config: '~/zfile-pro/application.properties', ...linuxData },
  scriptRun: container('~/.zfile-v4'),
  scriptCompose: { ...container(scriptProject), project: scriptProject + '/docker-compose.yml' },
  docker: container(defaults.rootDir),
  linux: { config: '<安装目录>/application.properties', ...linuxData },
  windows: {
    config: '<解压目录>\\application.properties',
    db: '%USERPROFILE%\\.zfile-v4\\db\\',
    logs: '%USERPROFILE%\\.zfile-v4\\logs\\',
  },
  synology: {
    config: '/var/packages/ZFilePro/etc/application.properties',
    db: '/var/packages/ZFilePro/var/db/',
    logs: '/var/packages/ZFilePro/var/logs/',
  },
  synologyDocker: container('/volume1/docker/zfile'),
  fnos: {
    config: '/vol<编号>/@appconf/im.zhaojun.zfilepro/application.properties',
    db: '/vol<编号>/@appdata/im.zhaojun.zfilepro/db/',
    logs: '/vol<编号>/@appdata/im.zhaojun.zfilepro/logs/',
  },
  onepanel: container('/opt/1panel/apps/zfile/zfile/data'),
  baota: container('/www/dk_project/dk_app/zfile/zfile'),
};

export const LIST_ZFILE_CONTAINERS = `{
  printf "%-24s %-60s %s\\n" "容器名" "镜像" "状态"
  docker ps -a --format '{{.Names}}\\t{{.Image}}\\t{{.Status}}' |
    grep -i zfile |
    awk -F '\\t' '{printf "%-24s %-60s %s\\n", $1, $2, $3}'
}`;

export const pathMethods = {
  script: [
    { id: 'direct', label: '直接安装', location: 'script' },
    { id: 'run', label: 'Docker', location: 'scriptRun' },
    { id: 'compose', label: 'Docker Compose', location: 'scriptCompose' },
  ],
  docker: [
    { id: 'run', label: 'docker run', location: 'docker' },
    { id: 'compose', label: 'Docker Compose', location: 'docker' },
  ],
  linux: [{ id: 'package', label: '安装包', location: 'linux' }],
  windows: [{ id: 'package', label: '安装包', location: 'windows' }],
  synology: [
    { id: 'package', label: 'DSM 套件', location: 'synology' },
    { id: 'docker', label: 'Container Manager', location: 'synologyDocker' },
  ],
  fnos: [{ id: 'package', label: 'fnOS 应用', location: 'fnos' }],
  onepanel: [{ id: 'store', label: '应用商店', location: 'onepanel' }],
  baota: [{ id: 'store', label: '应用商店', location: 'baota' }],
};
