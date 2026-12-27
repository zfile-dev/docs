import React from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import { RELEASE } from '../install-wizard/installConfig';

const property = 'spring.servlet.multipart.max-file-size';
const variable = 'SPRING_SERVLET_MULTIPART_MAXFILESIZE';
const envFlag = `-e ${variable}=20MB`;
const composeEditors = {
  onepanel: '在「应用商店 → 已安装」找到 ZFile，点击「参数 → 编辑」，展开「高级设置」，勾选「编辑 compose 文件」。',
  baota: '打开「Docker → 容器编排」，选中 ZFile 项目，编辑右侧的配置文件。',
  synology: '进入 Container Manager 的「项目」，打开 ZFile，编辑项目的 YAML 配置。',
  script: '打开上面的 docker-compose.yml。',
  docker: '打开原项目的 Compose 文件。',
};
const panelApply = {
  onepanel: '点击「确认」，按提示重建应用，等待状态变为「已启动」。',
  baota: '保存并确认重启编排。若未自动重建，手动点击「重建」。',
  synology: '保存后停止原项目，再用修改后的配置重新构建项目。',
};

function CheckContainer({ target }) {
  return <>
    <h3 id="inspect-container" className="rp-toc-include">先找到正在使用的容器</h3>
    <p>在服务器终端列出容器。找到 ZFile 所在行，记下容器名和端口。下面用 <code>zfile-pro</code> 举例，名称不同时请替换后续命令中的容器名。</p>
    <CodeBlockRuntime lang="bash" code={'docker ps -a --format "table {{.Names}}\\t{{.Image}}\\t{{.Ports}}"'} />
    <p>查看已有挂载。每行左侧是宿主机路径，右侧是容器内路径。</p>
    <CodeBlockRuntime lang="bash" code={`docker inspect -f '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}' zfile-pro`} />
    <p>再查看并记下当前的重启策略，以便重建或恢复时沿用。</p>
    <CodeBlockRuntime lang="bash" code="docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' zfile-pro" />
    <p><strong>已挂载配置文件？</strong> 如果清单右侧有 <code>{target}</code>，先备份左侧的文件，再编辑原文件并保存。只改文件内容时，执行下面的命令重启即可，无需重建。</p>
    <CodeBlockRuntime lang="bash" code="docker restart zfile-pro" />
  </>;
}

function ConfigOptions({ run, mountFlag, file, target }) {
  return <>
    <h3 id="config-file" className="rp-toc-include">方式一　挂载配置文件</h3>
    <ol>
      <li><a href={RELEASE + '/application.properties'}>下载 application.properties 模板</a>，上传到宿主机，保存为 <code>{file}</code>。如果该文件已存在，请先备份，再编辑原文件。</li>
      <li>用文本编辑器修改需要的配置并保存。下面仅借一项带点号和连字符的 Spring 属性演示写法，请按实际需求替换（修改上传分片大小请前往后台「上传设置」）：
        <CodeBlockRuntime lang="properties" code={property + '=20MB'} />
      </li>
      <li>{run
        ? <>准备好原来的 <code>docker run</code> 命令，在镜像名前加上这一段。先不要执行。</>
        : <>在 ZFile 服务的 <code>volumes</code> 下追加一行，与其他挂载对齐。保留原有端口、数据库和文件目录。</>}
        <CodeBlockRuntime lang={run ? 'bash' : 'yaml'} code={mountFlag} />
        <p>冒号左侧改成宿主机上实际的文件路径，右侧固定为 <code>{target}</code>。确认文件存在后，跳过方式二，直接{import.meta.env.SSG_MD ? '应用修改并验证' : <a href="#recreate">应用修改并验证</a>}。</p>
      </li>
    </ol>
    <h3 id="config-env" className="rp-toc-include">方式二　使用环境变量</h3>
    <p>容器启动时，ZFile 可以直接读取 Docker 传入的配置。选这种方式可跳过方式一，无需准备 <code>application.properties</code>。</p>
    <p>只转换等号左侧的名称，右侧的值保持不变。把点号 <code>.</code> 换成下划线 <code>_</code>，去掉连字符 <code>-</code>，再把字母转成大写。例如 <code>server.port=8080</code> 对应 <code>SERVER_PORT=8080</code>。</p>
    <p>同样以 <code>{property}=20MB</code> 为例，{run
      ? <>在原 <code>docker run</code> 命令的镜像名前加入下面的参数，先不要执行。</>
      : <>在 ZFile 服务下添加 <code>environment</code>，和 <code>volumes</code> 同级。如果已有这个字段，只补充或修改变量，保留其他设置。</>}</p>
    <CodeBlockRuntime lang={run ? 'bash' : 'yaml'} code={run ? envFlag : `environment:
  ${variable}: "20MB"`} />
    {!run && <p>如果原来的 <code>environment</code> 各行都以短横线开头，就沿用列表写法，追加 <code>{'- ' + variable + '=20MB'}</code>。</p>}
  </>;
}

const backup = `docker stop zfile-pro &&
  backup=$(mktemp -d "$HOME/zfile-db.XXXXXX") &&
  docker cp zfile-pro:/root/.zfile-v4/db/. "$backup/" &&
  echo "数据库备份目录：$backup" &&
  ls -la "$backup"`;

function RunSteps({ mountFlag, script }) {
  const example = flag => [
    'image=$(docker inspect -f \'{{.Image}}\' zfile-pro-old) &&',
    'docker run -d --name zfile-pro --restart ' + (script ? 'always' : 'unless-stopped') + ' \\',
    '  -p 8080:8080 \\',
    '  --volumes-from zfile-pro-old \\',
    '  ' + flag + ' \\',
    '  "$image"',
  ].join('\n');
  return <>
    <h3 id="recreate" className="rp-toc-include">重新创建容器并验证</h3>
    <p>新增文件挂载或修改环境变量时，<code>docker restart</code> 只会沿用旧参数。下面以 Linux 上默认的 SQLite 安装为例。重建期间服务会暂停。</p>
    <ol className="zf-rebuild">
      <li><strong>核对原配置并准备新命令</strong>
        <p>尚未核对容器名、端口和挂载时，先{import.meta.env.SSG_MD ? '查看当前容器' : <a href="#inspect-container">查看当前容器</a>}。确认 <code>/root/.zfile-v4/db</code> 已映射到宿主机（否则先看<a href="/question/backup#sqlite">备份说明</a>），且没有同名 <code>zfile-pro-old</code> 容器。</p>
        <p>优先在原启动命令上追加参数。第 4 步示例默认端口为 <code>8080:8080</code> 且使用默认网络；若改过端口、网络或环境变量请保留原参数。</p>
      </li>
      <li><strong>停止容器并备份数据库</strong>
        <CodeBlockRuntime lang="bash" code={backup} />
        <p>确认备份目录非空后再继续；若失败，执行 <code>docker start zfile-pro</code> 恢复原服务。</p>
      </li>
      <li><strong>重命名旧容器留作回滚</strong>
        <CodeBlockRuntime lang="bash" code={'docker rename zfile-pro zfile-pro-old &&\ndocker update --restart=no zfile-pro-old'} />
        <p>腾出原容器名并禁用旧容器自启，防止双写同一份数据库。</p>
      </li>
      <li><strong>创建新容器</strong>
        <p>按所选方式<strong>二选一执行</strong>。示例通过 <code>--volumes-from</code> 继承原挂载（不继承端口和环境变量）：</p>
        <p><strong>方式一 · 挂载配置文件</strong>（确认文件已放在宿主机对应路径）</p>
        <CodeBlockRuntime lang="bash" code={example(mountFlag)} />
        <p><strong>方式二 · 使用环境变量</strong>（将 <code>-e</code> 换成实际配置）</p>
        <CodeBlockRuntime lang="bash" code={example(envFlag)} />
      </li>
      <li><strong>验证服务与数据</strong>
        <CodeBlockRuntime lang="bash" code={'docker ps -a --filter name=zfile-pro\ndocker logs --tail 50 zfile-pro'} />
        <p>确认容器状态为 <code>Up</code>、日志无报错，用原账号登录核对数据。若弹出初始化页面，请勿初始化，检查数据库挂载。</p>
      </li>
    </ol>
    <h3 id="rollback" className="rp-toc-include">重建失败时恢复旧容器</h3>
    <p>如果已经创建了新容器，先停止并改名保留。若新容器根本没有创建成功，跳过这条命令。</p>
    <CodeBlockRuntime lang="bash" code={'docker stop zfile-pro &&\ndocker update --restart=no zfile-pro &&\ndocker rename zfile-pro zfile-pro-failed'} />
    <p>确认旧容器名为 <code>zfile-pro-old</code> 且新容器已停止，再恢复原名、原重启策略并启动。下面使用默认重启策略，改过的请换成原值。恢复旧容器不会自动恢复共享目录里的文件，若改过原文件，请先还原备份。</p>
    <CodeBlockRuntime lang="bash" code={`docker rename zfile-pro-old zfile-pro &&
docker update --restart=${script ? 'always' : 'unless-stopped'} zfile-pro &&
docker start zfile-pro`} />
  </>;
}

export default function DockerConfigSteps({ platform, method, paths, target }) {
  const run = method.id === 'run';
  const file = paths.project ? './application.properties' : paths.config;
  const mount = file + ':' + target;
  const mountFlag = run ? '-v ' + (file.startsWith('~/') ? '"' + mount.replace('~', '$HOME') + '"' : mount) : '- ' + mount;
  return <>
    {run ? <CheckContainer target={target} /> : <>
      <h3 id="inspect-container" className="rp-toc-include">打开原编排配置</h3>
      <p>{composeEditors[platform]}先备份原编排文件，确认数据库和文件目录的挂载位置。以下改动只针对 ZFile 服务。</p>
      <p>如果已经挂载 <code>{target}</code>，只改文件内容时，备份并编辑它对应的宿主机文件，然后重启 ZFile 容器即可。</p>
    </>}
    <ConfigOptions run={run} mountFlag={mountFlag} file={paths.config} target={target} />
    {run ? <RunSteps mountFlag={mountFlag} script={platform === 'script'} /> : <>
      <h3 id="recreate" className="rp-toc-include">应用修改并验证</h3>
      {panelApply[platform] ? <p>{panelApply[platform]}</p> : <>
        <p>保存编排文件，在原项目目录执行以下命令。配置检查通过后，Compose 会应用变更。</p>
        <CodeBlockRuntime lang="bash" code="docker compose config -q &amp;&amp; docker compose up -d" />
        <CodeBlockRuntime lang="bash" code="docker compose ps" />
      </>}
      <p>确认 ZFile 正在运行，打开原访问地址，用原账号登录并检查存储源。若启动失败，恢复备份的编排文件并重新构建。</p>
      {method.id === 'store' && <p>商店模板默认未挂载缓存和上传临时目录。需要保留时，可把宿主机上的 <code>{paths.cache}</code> 和 <code>{paths.tus}</code> 分别挂载到 <code>/root/.zfile-v4/cache</code> 和 <code>/tmp/tus</code>。</p>}
    </>}
  </>;
}
