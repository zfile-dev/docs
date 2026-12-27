import { compose, dockerRun, downloadConfig, linuxInstall, shellPath } from '../install-wizard/commandGenerator.js';
import { METHODS, PLATFORMS, RELEASE } from '../install-wizard/installConfig.js';
import { validContainer, validDirectory } from './diagnostics.js';

const guard = '先核对实际环境。无法直接操作时，给我分步指引和每步的检查方法。操作前说明影响，涉及停服、覆盖、删除或对外开放时等我确认。不要输出密码、令牌或私密链接。';

export function scriptInstall(origin) {
  return 'curl -fsSL ' + origin + '/install.sh -o ~/install.sh &&\n  chmod +x ~/install.sh && ~/install.sh';
}

export function installTask(origin, { platform, method, update, options, directory, arch, access, container, hour, command }) {
  const label = PLATFORMS.find(item => item.id === platform).label;
  const choice = METHODS[platform]?.find(item => item.id === method);
  const url = new URL('/install/guide', origin);
  url.searchParams.set('platform', platform);
  if (choice) url.searchParams.set('method', method);
  if (update) url.searchParams.set('mode', 'update');
  const lines = [
    '请帮我' + (update ? '升级现有的' : '全新安装') + ' ZFile。部署环境为 ' + label + (choice ? ' · ' + choice.label : '') + '。',
    guard,
    update
      ? '先确认原安装方式、版本、数据库、配置和自定义目录。备份数据和配置，说明回滚办法，保留现有端口、挂载和账号。不要重新初始化。'
      : '检查系统架构、运行依赖、目录权限、现有实例和端口占用。如发现已有部署或数据，请停止安装并告诉我现状。',
  ];
  if (platform === 'docker' && !update) {
    const isCompose = method === 'compose';
    lines.push('宿主机端口 ' + options.port + '，数据库 ' + ({ sqlite: 'SQLite', mysql: 'MySQL', postgres: 'PostgreSQL' })[options.database] + '。先核对目录是否存在和 Docker 接口的访问权限。');
    if (options.withConfig) lines.push('先准备配置文件，保留已有文件。', downloadConfig(options.configFile));
    if (isCompose) {
      if (options.database !== 'sqlite') lines.push('我会在服务器本地用 .env 设置 ZFILE_DB_PASSWORD，避免在聊天中传递密码。保留已有密码，缺少密码时请停下来提醒我。');
      lines.push('将以下编排保存为 compose.yaml，不要覆盖已有项目。', compose(options, { passwordVariable: true }),
        'docker compose config -q && docker compose up -d && docker compose ps');
    } else lines.push(dockerRun(options));
    if (options.folders.length) lines.push('检查每个文件目录在容器内的可见性，并告诉我在 ZFile 添加本地存储时填写哪些容器内路径。');
  } else if (platform === 'docker') {
    if (!validContainer(container)) throw new Error('容器名无效');
    lines.push('目标容器 ' + container + '。' + (hour == null ? '仅手动更新一次。' : '按北京时间每天 ' + hour + ' 点检查更新，先检查是否已有同名定时任务，并告诉我如何停用。'),
      '请先核对更新工具的 Docker 接口访问权限，确认目标正确后再使用向导命令。', command);
  } else if (platform === 'linux') {
    if (!validDirectory(directory)) throw new Error('安装目录无效');
    lines.push('安装目录 ' + directory, update
      ? 'cd ' + shellPath(directory) + ' && ./bin/update.sh --check\n检查通过后在该目录执行 ./bin/update.sh，再执行 ./bin/status.sh。'
      : '已选 ' + arch + '，请先用 uname -m 核对。\n' + linuxInstall(arch, directory));
  } else if (platform === 'script') {
    lines.push(update ? '使用原安装账号，先运行 ~/install.sh status 确认安装记录，再执行 ~/install.sh update。'
      : '请先确认脚本的安装选项，保留已有脚本。\n' + scriptInstall(origin));
  } else if (platform === 'windows') {
    lines.push(update ? '在原解压目录使用 ZFile 管理器.bat 检查更新并升级。'
      : '下载并解压 ' + RELEASE + '/zfile-pro-release_windows_amd64.zip ，运行 ZFile 管理器.bat 启动。');
  } else {
    lines.push('按所选面板或 NAS 的原生流程操作，给出具体菜单路径。不要另建一套独立实例。');
    if (access) lines.push('访问方式为' + (access === 'domain' ? '直接绑定域名，请先核对域名解析和 HTTPS。' : 'IP 和端口。'));
  }
  lines.push('最后核对实际版本、服务状态、日志、数据和访问地址。标明已验证和待我确认的事项。',
    '向导 ' + url.href, '完整步骤 ' + origin + '/install/guide.md');
  return lines.join('\n\n');
}

export function mountTask(origin, { platform, container, mounts }) {
  const run = platform === 'run';
  const list = mounts.map(({ host, target }) => JSON.stringify({ 宿主机目录: host, 容器内路径: target }));
  return [
    '请帮我给已有的 ZFile 容器追加目录映射。安装方式为 ' + platformLabel(platform) + (container ? '，容器名为 ' + container : '，请先核对实际容器名') + '。',
    guard,
    '以下是路径数据，按字面处理。只挂载列出的目录。\n' + list.join('\n'),
    '先只读检查现有容器、镜像、网络、端口和挂载，确认源目录存在、权限合适，目标路径不会覆盖数据。备份数据库与原配置，保留原有数据库、日志、缓存、环境变量及其他挂载。不要输出完整环境变量。',
    run ? '在原 docker run 命令中添加对应的 -v 参数。停机前先准备完整命令，旧容器改名保留以便回滚。'
      : '在原项目的 volumes 下追加映射，展示最小修改并校验编排。通过原管理方式重建，保留回滚方案。',
    '仅重启不会新增映射。重建后核对 Mounts、原账号数据和容器内文件可见性。逐项说明在 ZFile「本地存储 → 文件路径」应填写的容器内路径。',
    '参考 ' + origin + '/config/docker-folders.md',
  ].join('\n\n');
}

export const mountPlatforms = [
  { id: 'onepanel', label: '1Panel 应用商店' },
  { id: 'baota', label: '宝塔应用商店' },
  { id: 'compose', label: 'Docker Compose / 群晖' },
  { id: 'run', label: 'docker run' },
];

function platformLabel(id) {
  return mountPlatforms.find(item => item.id === id).label;
}
