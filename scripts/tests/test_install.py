import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import os
import pty
import signal
import select
import shutil
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import threading
import unittest

SCRIPT = Path(os.environ.get("ZFILE_INSTALL_SCRIPT", Path(__file__).resolve().parents[2] / "static/install.sh"))


class InstallTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(self.stop_children)
        self.root = Path(self.tmp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.env = dict(os.environ, HOME=str(self.root), PATH=f"{self.bin}:{os.environ['PATH']}")
        self.command("docker", '[ "$1" = -v ] && { echo "Docker test"; exit 0; }; exit 1')
        self.command("ps", "exit 0")
        self.command("systemctl", 'echo "$*" >> "$HOME/systemctl.calls"; if [ "$1" = status ]; then echo inactive; exit 3; fi')
        self.command("wget", '''[ "$1" != --spider ] || { echo 'HTTP/1.1 200 OK'; exit 0; }
echo "$*" >> "$HOME/download.calls"; cp "$TEST_ARCHIVE" "$2"''')
        self.command("curl", '''
case "$*" in
    */latest-release.properties*)
        echo "$*" >> "$HOME/program-check.calls"
        [ "${FAIL_RELEASE:-0}" = 0 ] || { echo 'release server unavailable' >&2; exit 22; }
        while [ $# -gt 0 ]; do
            if [ "$1" = -o ]; then
                printf 'releaseChannel=stable\\nlatestVersion=%s\\n' "${TEST_RELEASE_VERSION:-5.1.1}" > "$2"
                exit
            fi
            shift
        done ;;
esac
exit 22''')
        self.command("timeout", '''if [ "$3" = --version ]; then
    echo "$2" >> "$HOME/version-query.calls"
    case "$2" in
        /proc/*/exe) echo "${TEST_RUNNING_VERSION:-5.0.0}" ;;
        *) echo "${TEST_DISK_VERSION:-5.0.0}" ;;
    esac
else exec /usr/bin/timeout "$@"; fi''')
        self.info = self.root / ".zfile-script/.zfile-install-info.ini"
        self.path = self.root / "program"

    def command(self, name, body):
        path = self.bin / name
        path.write_text("#!/bin/bash\n" + body + "\n")
        path.chmod(0o755)

    def run_script(self, *args, stdin=""):
        return subprocess.run(["bash", str(SCRIPT), *args], input=stdin, text=True,
                              capture_output=True, env=self.env, timeout=15)

    def stop_children(self):
        pids_file = self.root / "test-pids"
        if pids_file.exists():
            for pid in pids_file.read_text().splitlines():
                try:
                    target = os.readlink(f"/proc/{pid}/exe")
                    if target.removesuffix(" (deleted)") in (str(self.path / "zfile/zfile-pro"), str(self.path / "zfile/zfile")):
                        os.kill(int(pid), signal.SIGTERM)
                except (FileNotFoundError, ProcessLookupError):
                    pass

    def archive(self, start=None, payload="new package"):
        path = self.root / "release.tar.gz"
        if start is None:
            start = '\n'.join([
                'root=$(cd "$(dirname "$0")/.." && pwd)',
                '\"$root/zfile/zfile-pro\" 300 </dev/null >/dev/null 2>&1 &',
                'echo $! >> "$HOME/test-pids"',
            ])
        with tarfile.open(path, "w:gz") as tar:
            tar.add(shutil.which("sleep"), arcname="zfile/zfile-pro")
            for name, content in {"application.properties.example": "server.port=8080\nzfile.log.path=${user.home}/.zfile-v4/logs\n",
                                  "bin/start.sh": "#!/bin/bash\n" + start + "\n",
                                  "bin/version.sh": '#!/bin/bash\nexec "$(dirname "$0")/../zfile/zfile-pro" --version\n',
                                  "payload.txt": payload}.items():
                data = content.encode()
                entry = tarfile.TarInfo(name)
                entry.size = len(data)
                entry.mode = 0o755
                tar.addfile(entry, io.BytesIO(data))
        self.env.update(ZFILE_NON_INTERACTIVE="1", ZFILE_INSTALL_TYPE="1", ZFILE_PORT="18989",
                        ZFILE_INSTALL_PATH=str(self.path), ZFILE_INSTALL_ARCHIVE=str(path), TEST_ARCHIVE=str(path))
        return path

    def installed(self):
        self.path.mkdir()
        self.info.parent.mkdir()
        self.info.write_text(f"install_version=2\ninstall_type=1\ninstall_path={self.path}\ninstall_port=18989\n")

    def test_main_menu_shows_one_option_per_line(self):
        result = self.run_script(stdin="0\n")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        menu = result.stdout.split(">>> 操作菜单\n", 1)[1].split("请输入一个选项或命令", 1)[0]
        self.assertEqual([
            "1. 安装 install",
            "2. 启动 start",
            "3. 停止 stop",
            "4. 重启 restart",
            "5. 更新 update",
            "6. 卸载 uninstall",
            "7. 日志 logs",
            "8. 更新脚本 self_update",
            "r. 重置管理员 reset-admin",
            "s. 服务 service",
            "h. 帮助 help",
            "0. 退出 exit",
        ], [line.strip().split("（", 1)[0] for line in menu.splitlines() if line.strip()])

    def test_service_menu_dispatch_and_return_after_inactive_status(self):
        self.installed()
        self.command("systemctl", '''echo "$*" >> "$HOME/systemctl.calls"
case "$1" in
    list-unit-files) echo 'zfile-pro.service enabled' ;;
    show) printf 'Id=zfile-pro.service\\nType=forking\\nWorkingDirectory=%s/program\\n' "$HOME" ;;
    is-active) echo "$TEST_ACTIVE"; [ "$TEST_ACTIVE" = active ] || exit 3 ;;
    is-enabled) echo enabled ;;
    status) echo "$TEST_ACTIVE"; [ "$TEST_ACTIVE" = active ] || exit 3 ;;
esac''')
        for number, action, state in [(3, "status", "inactive"), (4, "start", "inactive"),
                                      (5, "stop", "active"), (6, "restart", "active")]:
            with self.subTest(action=action):
                self.env["TEST_ACTIVE"] = state
                result = self.run_script(stdin=f"s\n{number}\n\n0\n")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertIn(f"{action} zfile-pro", (self.root / "systemctl.calls").read_text())
                self.assertEqual(2, result.stdout.count(">>> 操作菜单"))

    def test_service_menu_install_can_be_cancelled(self):
        self.installed()
        result = self.run_script(stdin="s\n1\nn\n\n0\n")
        self.assertIn("是否确认创建", result.stdout)
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)

    def test_unavailable_main_actions_explain_reason_without_executing(self):
        for choice in ("2", "3", "4", "5", "6", "7", "r", "s"):
            with self.subTest(choice=choice):
                result = self.run_script(stdin=f"{choice}\n\n0\n")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                selection = result.stdout.split("请输入一个选项或命令", 1)[1].split("按回车回到脚本首页", 1)[0]
                self.assertIn("需先安装", selection)
                self.assertEqual(2, result.stdout.count(">>> 操作菜单"))
                self.assertFalse((self.root / "download.calls").exists())
                self.assertFalse((self.root / "systemctl.calls").exists())

    def test_menu_conditions_follow_installation_and_running_state(self):
        self.prepare_update()
        running = self.run_script(stdin="1\n\n0\n")
        self.assertIn("1. 安装 install（已安装）", running.stdout)
        self.assertIn("2. 启动 start（已启动）", running.stdout)
        self.assertNotIn("3. 停止 stop（", running.stdout)
        self.assertNotIn("r. 重置管理员 reset-admin（", running.stdout)
        stopped = self.run_script("stop")
        self.assertEqual(0, stopped.returncode, stopped.stdout + stopped.stderr)
        self.env["TEST_ROOT"] = str(self.root / "no-service")
        menu = self.run_script(stdin="0\n")
        self.assertNotIn("2. 启动 start（", menu.stdout)
        self.assertIn("3. 停止 stop（未启动）", menu.stdout)
        self.assertIn("r. 重置管理员 reset-admin（需先启动）", menu.stdout)
        self.info.write_text("install_version=2\ninstall_type=2\n")
        docker = self.run_script(stdin="s\n\n0\n")
        self.assertIn("s. 服务 service（仅直接安装可用）", docker.stdout)
        self.assertNotIn("请选择 service 操作", docker.stdout)

    def test_missing_system_service_options_are_disabled(self):
        self.installed()
        for option in (2, 3, 4, 5, 6):
            result = self.run_script(stdin=f"s\n{option}\n\n0\n")
            self.assertEqual(0, result.returncode, result.stdout + result.stderr)
            self.assertIn("需先创建服务", result.stdout)
        calls = (self.root / "systemctl.calls").read_text()
        self.assertFalse(any(line.startswith(("start ", "stop ", "restart ", "status ")) for line in calls.splitlines()))

    def test_terminal_menu_dims_unavailable_options(self):
        master, slave = pty.openpty()
        process = subprocess.Popen(["bash", str(SCRIPT)], stdin=subprocess.PIPE, stdout=slave, stderr=slave, env=self.env)
        os.close(slave)
        process.stdin.write(b"0\n")
        process.stdin.close()
        chunks = []
        try:
            while select.select([master], [], [], 5)[0]:
                try:
                    chunk = os.read(master, 65536)
                except OSError:
                    break
                if not chunk: break
                chunks.append(chunk)
        finally:
            os.close(master)
            if process.poll() is None: process.terminate()
            process.wait(timeout=5)
        output = b"".join(chunks).decode()
        self.assertIn("\x1b[2m\x1b[37m2. 启动 start（需先安装）\x1b[0m", output)
        self.assertIn("\x1b[1m\x1b[32m1.\x1b[0m 安装 install", output)
        self.assertIn("Github", output)

    def test_self_update_menu_pauses_after_older_equal_and_failed_check(self):
        for content, message in (('#!/bin/bash\nVERSION="1.1.0"\n', "高于已发布版本"),
                                 (SCRIPT.read_text(), "当前已是最新版本"),
                                 ("<html>unavailable</html>", "不是有效的安装脚本")):
            with self.subTest(message=message):
                self.script_response(content)
                result = self.run_script(stdin="8\n\n0\n")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertEqual(2, result.stdout.count(">>> 操作菜单"))
                after = result.stdout.split(message, 1)[1]
                self.assertLess(after.index("按回车回到脚本首页"), after.index(">>> 操作菜单"))

    def test_self_update_menu_reloads_after_confirmation(self):
        candidate = self.root / "install.sh"
        shutil.copy(SCRIPT, candidate)
        self.script_response('#!/bin/bash\nVERSION="9.0.0"\necho reloaded-script\n')
        result = subprocess.run(["bash", str(candidate)], input="8\n\n", text=True,
                                capture_output=True, env=self.env, timeout=15)
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("脚本已更新至 v9.0.0", result.stdout)
        self.assertIn("reloaded-script", result.stdout)
        self.assertLess(result.stdout.index("按回车回到脚本首页"), result.stdout.index("reloaded-script"))
        self.assertNotIn("操作结束，退出码", result.stdout)
        self.assertEqual(1, result.stdout.count(">>> 操作菜单"))

    def test_log_menu_number_routes_to_logs(self):
        self.installed()
        log = self.path / "zfile.log"
        log.write_text("application log message\n")
        (self.path / "application.properties").write_text(f"zfile.log.path={self.path}\n")
        result = self.run_script(stdin="7\n\n0\n")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("application log message", result.stdout)
        self.assertIn(f"日志文件: {log}", result.stdout)

    def test_service_cannot_adopt_running_independent_process_from_menu(self):
        self.prepare_update()
        for option in (4, 6):
            result = self.run_script(stdin=f"s\n{option}\n\n0\n")
            self.assertEqual(0, result.returncode, result.stdout + result.stderr)
            self.assertIn("需先停止独立进程", result.stdout)
            self.assertFalse((self.root / "actions").exists())

    def test_stopping_independent_process_with_registered_service(self):
        self.prepare_update()
        command = self.bin / "systemctl"
        command.write_text(command.read_text().replace('kill -TERM "$(tail -1 "$HOME/test-pids")"', ':'))
        status = self.run_script("status")
        self.assertIn("存在独立运行的进程", status.stdout)
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertFalse(Path(f"/proc/{pid}/exe").exists())
        self.assertEqual(["stop"], (self.root / "actions").read_text().splitlines())

    def test_failed_start_keeps_install_record(self):
        self.archive('test -s "$HOME/.zfile-script/.zfile-install-info.ini" || exit 99\nexit 7')
        result = self.run_script("install")
        self.assertNotEqual(0, result.returncode)
        self.assertIn(f"install_path={self.path}", self.info.read_text())
        self.assertNotIn("安装完成,", result.stdout)
        status = self.run_script("status")
        self.assertIn(str(self.path), status.stdout)
        self.assertNotIn("已运行版本不是通过脚本", status.stdout)

    def test_failed_install_returns_to_menu(self):
        self.archive("exit 7")
        result = self.run_script(stdin="1\n\n0\n")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(2, result.stdout.count(">>> 操作菜单"))
        self.assertIn("启动检查失败", result.stdout)
        self.assertNotIn("安装完成,", result.stdout)

    def test_local_archive_is_used_only_for_install(self):
        self.archive()
        result = self.run_script("install")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertFalse((self.root / "download.calls").exists())
        self.command("ss", 'echo "LISTEN 0 10 127.0.0.1:18989 0.0.0.0:*"')
        self.env["ZFILE_INSTALL_ARCHIVE"] = "/missing/cache.tar.gz"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("https://c.jun6.net/ZFILE-PRO/", (self.root / "download.calls").read_text())
        self.assertIn("server.port=18989", (self.path / "application.properties").read_text())
        self.assertTrue(list((self.path / "backup").glob("*/application.properties")))

    def test_missing_local_archive_fails_without_download(self):
        path = self.archive()
        path.unlink()
        result = self.run_script("install")
        self.assertNotEqual(0, result.returncode)
        self.assertFalse(self.info.exists())
        self.assertFalse((self.root / "download.calls").exists())
        self.assertNotIn("安装完成,", result.stdout)

    def prepare_update(self, service="zfile.service"):
        (self.bin / "ss").unlink(missing_ok=True)
        self.archive()
        installed = self.run_script("install")
        self.assertEqual(0, installed.returncode, installed.stdout + installed.stderr)
        (self.path / "payload.txt").write_text("old package")
        self.command("ss", 'echo "LISTEN 0 10 127.0.0.1:18989 0.0.0.0:*"')
        self.env.update(TEST_SERVICE=service, TEST_ROOT=str(self.path))
        self.command("systemctl", '''
set -e
echo "$*" >> "$HOME/systemctl.calls"
case "$1" in
    list-unit-files)
        printf "%s enabled\nautovt@.service disabled\n" "$TEST_SERVICE"
        [ -z "${TEST_ALIAS:-}" ] || echo "$TEST_ALIAS alias"
        [ -z "${TEST_CONFLICT:-}" ] || echo "$TEST_CONFLICT enabled"
        ;;
    show)
        shift
        for unit in "$@"; do
            [ "$unit" != -p ] || break
            [ "$unit" != autovt@.service ] || exit 46
            if [ "$unit" = "${TEST_CONFLICT:-}" ]; then echo "Id=$unit"
            elif [ "$unit" = "$TEST_SERVICE" ] || [ "$unit" = "${TEST_ALIAS:-}" ]; then echo "Id=$TEST_SERVICE"
            else continue; fi
            echo "Type=${TEST_SERVICE_TYPE:-forking}"
            echo "User=root"
            echo "WorkingDirectory=$TEST_ROOT"
            echo "ExecStart={ path=$TEST_ROOT/${TEST_ENTRY:-bin/start.sh} ; argv[]=start.sh ; }"
            echo
        done ;;
    stop)
        echo stop >> "$HOME/actions"
        [ "${FAIL_STOP:-0}" = 0 ] || exit 42
        kill -TERM "$(tail -1 "$HOME/test-pids")" ;;
    start)
        echo start >> "$HOME/actions"
        if [ "$TEST_ENTRY" = zfile/zfile ]; then
            "$TEST_ROOT/$TEST_ENTRY" 300 </dev/null >/dev/null 2>&1 &
            echo $! >> "$HOME/test-pids"
        else
            "$TEST_ROOT/bin/start.sh"
        fi ;;
    is-active) echo active ;;
    is-enabled) echo enabled ;;
    status) echo "selected=$2" ;;
esac
''')
        self.command("wget", '''
set -e
[ "$1" != --spider ] || { echo 'HTTP/1.1 200 OK'; exit 0; }
echo download >> "$HOME/actions"
kill -0 "$(tail -1 "$HOME/test-pids")"
[ "${FAIL_DOWNLOAD:-0}" = 0 ] || exit 43
cp "$TEST_ARCHIVE" "$2"
''')

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_update_uses_service_for_installation(self):
        for service in ("zfile.service", "zfile-pro.service", "custom-zfile.service"):
            with self.subTest(service=service):
                self.prepare_update(service)
                result = self.run_script("update")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())
                self.assertEqual("new package", (self.path / "payload.txt").read_text())
                calls = (self.root / "systemctl.calls").read_text()
                self.assertIn(f"stop {service}\n", calls)
                self.assertIn(f"start {service}\n", calls)
                self.assertEqual("old package", next((self.path / "backup").glob("*/payload.txt")).read_text())
                self.stop_children()
                shutil.rmtree(self.path)
                self.info.unlink()
                (self.root / "actions").unlink()

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_update_failure_keeps_original_files_and_process(self):
        for failure, expected in (("FAIL_DOWNLOAD", ["download"]), ("FAIL_STOP", ["download", "stop"])):
            with self.subTest(failure=failure):
                self.prepare_update()
                self.env[failure] = "1"
                result = self.run_script("update")
                self.assertNotEqual(0, result.returncode)
                self.assertNotIn("更新完成", result.stdout)
                self.assertEqual(expected, (self.root / "actions").read_text().splitlines())
                self.assertEqual("old package", (self.path / "payload.txt").read_text())
                os.kill(int((self.root / "test-pids").read_text().splitlines()[-1]), 0)
                self.stop_children()
                shutil.rmtree(self.path)
                self.info.unlink()
                (self.root / "actions").unlink()
                del self.env[failure]

    def test_invalid_package_does_not_stop_running_program(self):
        self.prepare_update()
        Path(self.env["TEST_ARCHIVE"]).write_bytes(b"not a tar archive")
        result = self.run_script("update")
        self.assertNotEqual(0, result.returncode)
        self.assertEqual(["download"], (self.root / "actions").read_text().splitlines())
        self.assertEqual("old package", (self.path / "payload.txt").read_text())
        os.kill(int((self.root / "test-pids").read_text().splitlines()[-1]), 0)

    def test_rejects_running_executable_replaced_during_start(self):
        self.prepare_update(service="unused.service")
        self.env["TEST_ROOT"] = str(self.root / "another-install")
        self.archive(start='''root=$(cd "$(dirname "$0")/.." && pwd)
"$root/zfile/zfile-pro" 300 </dev/null >/dev/null 2>&1 &
pid=$!
echo "$pid" >> "$HOME/test-pids"
deadline=$((SECONDS+5))
while [ "$(readlink /proc/$pid/exe)" != "$root/zfile/zfile-pro" ]; do
    (( SECONDS < deadline )) || exit 1
    sleep 0.01
done
cp "$root/zfile/zfile-pro" "$root/zfile/next"
mv "$root/zfile/next" "$root/zfile/zfile-pro"
''')
        result = self.run_script("update")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("仍在运行替换前的程序", result.stdout)
        self.assertNotIn("更新完成", result.stdout)
        self.assertTrue(list((self.path / "backup").glob("*/application.properties")))

    def test_update_ignores_service_for_another_directory(self):
        self.prepare_update()
        self.env["TEST_ROOT"] = str(self.root / "another-install")
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(["download"], (self.root / "actions").read_text().splitlines())
        self.assertEqual("new package", (self.path / "payload.txt").read_text())

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_service_controls_and_logs_use_actual_unit(self):
        self.prepare_update("custom-zfile.service")
        self.env["TEST_SERVICE_TYPE"] = "simple"
        result = self.run_script("service", "status")
        self.assertIn("selected=custom-zfile", result.stdout)
        self.command("journalctl", 'printf "journal %s\\n" "$*"')
        result = self.run_script("logs", "-n", "5")
        self.assertIn("journal --unit custom-zfile.service --lines 5 --no-pager", result.stdout)
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        result = self.run_script("start")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(["stop", "start"], (self.root / "actions").read_text().splitlines())

    def test_recorded_native_install_ignores_other_container(self):
        self.archive()
        self.assertEqual(0, self.run_script("install").returncode)
        self.command("docker", '''case "$1" in
    -v) echo 'Docker test' ;;
    ps) printf 'zfile\nzfile-pro\n' ;;
    inspect) exit 1 ;;
    stop|start|run|rm) echo "$*" >> "$HOME/docker.actions" ;;
    *) exit 1 ;;
esac''')
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertFalse((self.root / "docker.actions").exists())
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertFalse(Path(f"/proc/{pid}/exe").exists())

    def test_recorded_docker_install_ignores_other_edition(self):
        self.info.parent.mkdir()
        self.info.write_text("install_version=2\ninstall_type=2\n")
        self.env.update(ZFILE_NON_INTERACTIVE="1", ZFILE_AUTO_YES="y")
        self.command("docker", '''case "$1" in
    ps) printf 'zfile\nzfile-pro\n' ;;
    stop) echo "$*" > "$HOME/docker.actions" ;;
    *) exit 1 ;;
esac''')
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual("stop zfile-pro\n", (self.root / "docker.actions").read_text())

    def test_uninstall_removes_recorded_directory_only(self):
        self.archive()
        self.assertEqual(0, self.run_script("install").returncode)
        other = self.root / "other-install"
        (other / "zfile").mkdir(parents=True)
        shutil.copy(shutil.which("sleep"), other / "zfile/zfile-pro")
        process = subprocess.Popen([str(other / "zfile/zfile-pro"), "300"])
        self.addCleanup(process.wait)
        self.addCleanup(process.terminate)
        self.command("ps", f"echo 'root {process.pid} 1 0 ? 00:00:00 {other}/zfile/zfile-pro --server.port=18990'")
        result = self.run_script("uninstall")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertFalse(self.path.exists())
        self.assertTrue((other / "zfile/zfile-pro").exists())
        self.assertIsNone(process.poll())

    def test_home_shows_system_and_runtime_details_above_menu(self):
        self.prepare_update()
        menu = self.run_script(stdin="0\n")
        status = self.run_script("status")
        self.assertEqual(0, menu.returncode, menu.stdout + menu.stderr)
        self.assertEqual(0, status.returncode, status.stdout + status.stderr)
        self.assertIn(str(self.path), menu.stdout)
        self.assertIn("18989", menu.stdout)
        header = menu.stdout.split(">>> 操作菜单", 1)[0]
        for label in ("脚本路径", "操作系统", "架构", "内核", "当前用户", "Docker", "Docker Compose", "作者", "官网", "Github",
                      "https://docs.zfile.vip", "进程 ID", "数据目录", "systemd 服务"):
            self.assertIn(label, header)
            self.assertIn(label, status.stdout)
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertIn(pid, header)
        self.assertIn("zfile.service (active=active, enabled=enabled)", header)
        self.assertNotIn("统一版", header)
        self.assertNotIn("当前安装版本", header)
        self.make_legacy_native()
        legacy = self.run_script("status")
        self.assertIn("旧开源版", legacy.stdout)
        self.assertIn(pid, legacy.stdout)
        labels = [line.split(" : ", 1)[0] for line in header.splitlines() if " : " in line]
        self.assertEqual({20}, {sum(1 if ord(char) < 128 else 2 for char in label) for label in labels})

    def test_docker_install_preserves_literal_mount_paths(self):
        db = self.root / "data space$(printf EXPANDED)"
        data = self.root / "files ' quoted"
        self.env.update(ZFILE_NON_INTERACTIVE="1", ZFILE_INSTALL_TYPE="2", ZFILE_PORT="18989",
                        ZFILE_DB_PATH=str(db), ZFILE_DATA_PATH=str(data), ZFILE_DOCKER_MIRROR="1")
        self.command("docker", '''case "$1" in
    run) printf '%s\\0' "$@" > "$HOME/docker.args" ;;
    *) exit 1 ;;
esac''')
        result = self.run_script("install")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        args = (self.root / "docker.args").read_bytes().decode().split("\0")[:-1]
        mounts = [args[i + 1] for i, arg in enumerate(args) if arg == "-v"]
        self.assertEqual([f"{db}/db/:/root/.zfile-v4/db/", f"{db}/logs/:/root/.zfile-v4/logs/",
                          "/var/run/docker.sock:/var/run/docker.sock:ro", f"{data}/:/data/file/"], mounts)

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_service_alias_updates_once_using_canonical_unit(self):
        self.prepare_update()
        self.env["TEST_ALIAS"] = "custom-alias.service"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())
        calls = (self.root / "systemctl.calls").read_text().splitlines()
        self.assertIn("stop zfile.service", calls)
        self.assertNotIn("stop custom-alias.service", calls)
        queries = [call for call in calls if call.startswith("show ")]
        self.assertEqual(1, len(queries))
        self.assertIn("custom-alias.service zfile.service", queries[0])

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_distinct_services_for_same_directory_fail_before_stop(self):
        self.prepare_update()
        self.env["TEST_CONFLICT"] = "second.service"
        result = self.run_script("update")
        self.assertNotEqual(0, result.returncode)
        self.assertEqual(["download"], (self.root / "actions").read_text().splitlines())
        self.assertEqual("old package", (self.path / "payload.txt").read_text())
        result = self.run_script("service", "stop")
        self.assertNotEqual(0, result.returncode)
        self.assertEqual(["download"], (self.root / "actions").read_text().splitlines())

    def test_file_logs_use_configuration_and_not_manager_log(self):
        self.prepare_update()
        custom = self.path / "custom logs"
        custom.mkdir()
        (custom / "zfile.log").write_text("first\napplication message\n")
        (custom / "manager.log").write_text("manager message\n")
        self.command("journalctl", 'echo unexpected-journal; exit 55')
        for mode in ("portable", "forking", "service-config"):
            with self.subTest(mode=mode):
                self.env["TEST_ROOT"] = str(self.root / "another-install" if mode == "portable" else self.path)
                config = self.path / (".zfile-service.properties" if mode == "service-config" else "application.properties")
                config.write_text("zfile.log.path=custom logs\n")
                result = self.run_script("logs", "-n", "1")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertIn("application message", result.stdout)
                self.assertEqual(f"日志文件: {custom}/zfile.log", result.stdout.rstrip().splitlines()[-1])
                self.assertNotIn("manager message", result.stdout)
                self.assertNotIn("first\n", result.stdout)
                (self.path / "application.properties").write_text("zfile.log.path=wrong-directory\n")

    def test_followed_file_logs_show_path_after_interrupt(self):
        self.installed()
        log = self.path / "zfile.log"
        log.write_text("followed application message\n")
        (self.path / "application.properties").write_text(f"zfile.log.path={self.path}\n")
        process = subprocess.Popen(["bash", str(SCRIPT), "logs", "-f"], stdout=subprocess.PIPE,
                                   stderr=subprocess.PIPE, env=self.env, start_new_session=True)
        self.addCleanup(process.wait)
        self.addCleanup(lambda: os.killpg(process.pid, signal.SIGTERM) if process.poll() is None else None)
        self.assertTrue(select.select([process.stdout], [], [], 5)[0], "日志未输出")
        first = os.read(process.stdout.fileno(), 4096).decode()
        os.killpg(process.pid, signal.SIGINT)
        stdout, stderr = process.communicate(timeout=5)
        output = first + stdout.decode()
        self.assertIn("followed application message", output)
        self.assertTrue(output.rstrip().endswith(f"日志文件: {log}"), output + stderr.decode())

    def test_logs_use_running_process_override_and_report_missing_file(self):
        self.installed()
        (self.path / "zfile").mkdir()
        shutil.copy(sys.executable, self.path / "zfile/zfile-pro")
        custom = self.root / "runtime logs"
        custom.mkdir()
        log = custom / "zfile.log"
        log.write_text("runtime application message\n")
        (custom / "manager.log").write_text("manager message\n")
        (self.path / "application.properties").write_text("zfile.log.path=unused\n")
        process = subprocess.Popen([str(self.path / "zfile/zfile-pro"), "-c", "import time; time.sleep(300)",
                                    f"--zfile.log.path={custom}"])
        self.addCleanup(process.wait)
        self.addCleanup(process.terminate)
        result = self.run_script("logs")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("runtime application message", result.stdout)
        log.unlink()
        result = self.run_script("logs")
        self.assertNotEqual(0, result.returncode)
        self.assertIn(str(log), result.stdout)
        self.assertNotIn("manager message", result.stdout)

    def make_legacy_native(self):
        self.info.write_text(self.info.read_text().replace("install_version=2", "install_version=1")
                             .replace("ZFILE-PRO/zfile-pro-release", "ZFILE/zfile-release") + "custom=value\n")
        (self.path / "zfile/zfile-pro").rename(self.path / "zfile/zfile")
        (self.path / "bin/version.sh").unlink()

    def test_legacy_native_migrates_after_verifying_unified_package(self):
        self.prepare_update()
        self.make_legacy_native()
        self.env["TEST_ROOT"] = str(self.root / "another-install")
        config = (self.path / "application.properties").read_bytes()
        old_pid = (self.root / "test-pids").read_text().strip()
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("/ZFILE-PRO/zfile-pro-release_linux_", result.stdout)
        self.assertFalse(Path(f"/proc/{old_pid}/exe").exists())
        self.assertFalse((self.root / "version-query.calls").exists())
        self.assertEqual(config, (self.path / "application.properties").read_bytes())
        self.assertTrue(list((self.path / "backup").glob("*/zfile/zfile")))
        record = self.info.read_text()
        for value in ("install_version=2\n", "install_type=1\n", "custom=value\n", "/ZFILE-PRO/zfile-pro-release_linux_"):
            self.assertIn(value, record)
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertIn(pid, self.run_script("status").stdout)
        self.assertEqual(0, self.run_script("stop").returncode)
        self.assertFalse(Path(f"/proc/{pid}/exe").exists())

    @unittest.skipUnless(Path("/run/systemd/system").is_dir(), "需要 systemd 环境")
    def test_legacy_service_running_binary_directly_uses_new_program(self):
        self.prepare_update()
        self.make_legacy_native()
        self.env["TEST_ENTRY"] = "zfile/zfile"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())
        self.assertTrue((self.path / "zfile/zfile").samefile(self.path / "zfile/zfile-pro"))
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertIn(pid, self.run_script("status").stdout)

    def test_failed_legacy_start_preserves_record(self):
        self.prepare_update()
        self.make_legacy_native()
        self.archive(start="exit 41")
        before = self.info.read_bytes()
        result = self.run_script("update")
        self.assertNotEqual(0, result.returncode)
        self.assertIn("程序备份目录", result.stdout)
        self.assertEqual(before, self.info.read_bytes())

    def test_unified_program_with_stale_record_is_detected_and_reconciled_on_update(self):
        self.prepare_update()
        shutil.copy(self.path / "zfile/zfile-pro", self.path / "zfile/zfile")
        self.info.write_text(self.info.read_text().replace("install_version=2", "install_version=1"))
        pid = (self.root / "test-pids").read_text().strip()
        status = self.run_script("status")
        self.assertIn(pid, status.stdout)
        self.assertIn("install_version=1\n", self.info.read_text())
        self.env["TEST_RUNNING_VERSION"] = "5.1.1"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertFalse((self.root / "actions").exists())
        self.assertIn("install_version=2\n", self.info.read_text())
        self.assertEqual(f"/proc/{pid}/exe\n", (self.root / "version-query.calls").read_text())

    def test_legacy_java_open_source_update(self):
        self.check_legacy_java_update(1, 4)

    def test_legacy_update_records_native_type_for_following_operations(self):
        self.check_legacy_java_update(2, 5)

    def check_legacy_java_update(self, version, install_type):
        self.prepare_update()
        (self.path / "zfile/zfile-pro").unlink()
        self.env["TEST_ROOT"] = str(self.root / "another-install")
        self.info.write_text(self.info.read_text().replace("install_type=1", f"install_type={install_type}")
                             .replace("install_version=2", f"install_version={version}") + "custom=value\n")
        stop = self.path / "bin/stop.sh"
        stop.write_text('#!/bin/bash\nkill -TERM "$(tail -1 "$HOME/test-pids")"\n')
        stop.chmod(0o755)
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("install_type=1\n", self.info.read_text())
        self.assertIn("install_version=2\n", self.info.read_text())
        self.assertIn("custom=value\n", self.info.read_text())
        self.assertFalse((self.root / "version-query.calls").exists())
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        pid = (self.root / "test-pids").read_text().splitlines()[-1]
        self.assertFalse(Path(f"/proc/{pid}/exe").exists())

    def test_legacy_process_selection_uses_recorded_directory(self):
        self.installed()
        other = self.root / "other-java-install"
        other.mkdir()
        self.env.update(ZFILE_NON_INTERACTIVE="1", ZFILE_AUTO_YES="y")
        for version, install_type, marker in ((1, 4, "ZfileApplication"), (2, 5, "zfile-launch")):
            with self.subTest(install_type=install_type):
                processes = [subprocess.Popen([sys.executable, "-c", "import time; time.sleep(300)"], cwd=root)
                             for root in (self.path, other)]
                for process in processes:
                    self.addCleanup(process.wait)
                    self.addCleanup(process.terminate)
                own, foreign = processes
                self.info.write_text(f"install_version={version}\ninstall_type={install_type}\ninstall_path={self.path}\n")
                self.command("ps", f'''if [ "$1" = -p ]; then exec /usr/bin/ps "$@"; fi
echo 'root {foreign.pid} 1 0 ? 00:00:00 java {marker}'
echo 'root {own.pid} 1 0 ? 00:00:00 java {marker}'
''')
                result = self.run_script("stop")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertEqual(-signal.SIGKILL, own.wait(timeout=2))
                self.assertIsNone(foreign.poll())

    def prepare_existing_compose(self, driver):
        compose = self.root / "compose with spaces"
        compose.mkdir(exist_ok=True)
        (compose / "docker-compose.yml").write_text("services:\n  files:\n    image: zhaojun1998/zfile-pro:latest\n")
        self.env.update(ZFILE_NON_INTERACTIVE="1", ZFILE_INSTALL_TYPE="3", ZFILE_COMPOSE_PATH=str(compose),
                        TEST_COMPOSE_DRIVER=driver)
        self.command("compose-test", '''case "$1" in
    version|--version) echo 'Compose test' ;;
    up) [ "${FAIL_COMPOSE:-0}" = 0 ] || exit 52; touch "$HOME/compose-started" ;;
    ps) printf 'cid-file\ncid-db\n'; [ "${AMBIGUOUS_COMPOSE:-0}" = 0 ] || echo cid-second ;;
    *) exit 1 ;;
esac''')
        self.command("docker", '''case "$1" in
    compose) [ "$TEST_COMPOSE_DRIVER" = plugin ] || exit 1; shift; exec compose-test "$@" ;;
    ps) [ ! -e "$HOME/compose-started" ] || printf 'files-custom\nzfile-pro\n' ;;
    inspect)
        case "$3" in
            *Config.Image*)
                case "$4" in
                    cid-file) echo '/files-custom|zhaojun1998/zfile-pro:latest' ;;
                    cid-db) echo '/database|mysql:8' ;;
                    cid-second) echo '/files-second|zhaojun1998/zfile-pro:latest' ;;
                esac ;;
            *HostPort*) echo 3001 ;;
        esac ;;
    stop|logs|run) echo "$*" >> "$HOME/docker.actions" ;;
    *) exit 1 ;;
esac''')
        self.command("docker-compose", 'exec compose-test "$@"')
        return compose

    def test_existing_compose_records_actual_container_for_later_commands(self):
        for driver in ("plugin", "standalone"):
            with self.subTest(driver=driver):
                compose = self.prepare_existing_compose(driver)
                result = self.run_script("install")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                info = dict(line.split("=", 1) for line in self.info.read_text().splitlines())
                self.assertEqual(("3", str(compose), "files-custom", "3001"),
                                 (info["install_type"], info["compose_path"], info["container_name"], info["install_port"]))
                for command in ("logs", "stop", "update"):
                    result = self.run_script(command)
                    self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                calls = (self.root / "docker.actions").read_text().splitlines()
                self.assertEqual("logs --tail 100 files-custom", calls[0])
                self.assertEqual("stop files-custom", calls[1])
                self.assertTrue(calls[2].endswith("--run-once --cleanup files-custom"))
                self.info.unlink()
                (self.root / "compose-started").unlink()
                (self.root / "docker.actions").unlink()

    def test_compose_failure_or_ambiguous_target_does_not_save_record(self):
        for failure in ("FAIL_COMPOSE", "AMBIGUOUS_COMPOSE"):
            with self.subTest(failure=failure):
                self.prepare_existing_compose("plugin")
                self.env[failure] = "1"
                result = self.run_script("install")
                self.assertNotEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertFalse(self.info.exists())
                self.assertNotIn("安装完成,", result.stdout)
                self.assertFalse((self.root / "docker.actions").exists())
                (self.root / "compose-started").unlink(missing_ok=True)
                del self.env[failure]


    def package_server(self):
        archive = self.archive()
        self.env.pop("ZFILE_INSTALL_ARCHIVE")
        state = {"body": archive.read_bytes(), "checksum": True, "head_status": 200, "get_status": 200,
                 "corrupt": False, "requests": []}

        class Handler(BaseHTTPRequestHandler):
            def do_HEAD(self):
                state["requests"].append("HEAD")
                self.send_response(state["head_status"])
                if state["checksum"]:
                    self.send_header("X-Checksum-Sha256", hashlib.sha256(state["body"]).hexdigest())
                self.send_header("Content-Length", str(len(state["body"])))
                self.end_headers()

            def do_GET(self):
                state["requests"].append("GET")
                body = b"broken transfer" if state["corrupt"] else state["body"]
                self.send_response(state["get_status"])
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *args):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)
        self.env["TEST_PACKAGE_URL"] = f"http://127.0.0.1:{server.server_port}/release.tar.gz"
        self.command("wget", f'''args=("$@")
args[${{#args[@]}}-1]="$TEST_PACKAGE_URL"
exec {shutil.which('wget')} "${{args[@]}}"
''')
        return state

    def install_from_package_server(self):
        state = self.package_server()
        result = self.run_script("install")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.command("ss", 'echo "LISTEN 0 10 127.0.0.1:18989 0.0.0.0:*"')
        return state

    def test_download_cache_revalidates_content_and_recovers_corruption(self):
        state = self.install_from_package_server()
        cache = self.root / ".zfile-script/cache/zfile-pro-release_linux_amd64.tar.gz"
        self.assertEqual(state["body"], cache.read_bytes())
        self.assertEqual(["HEAD", "GET"], state["requests"])
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(["HEAD", "GET", "HEAD"], state["requests"])
        self.assertIn("使用缓存", result.stdout)

        state["body"] = self.archive(payload="updated package").read_bytes()
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual("updated package", (self.path / "payload.txt").read_text())
        self.assertEqual(2, state["requests"].count("GET"))
        self.assertEqual(state["body"], cache.read_bytes())

        cache.write_bytes(b"damaged local cache")
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(3, state["requests"].count("GET"))
        self.assertEqual(state["body"], cache.read_bytes())

    def test_failed_download_or_checksum_keeps_cache_and_running_program(self):
        state = self.install_from_package_server()
        cache = self.root / ".zfile-script/cache/zfile-pro-release_linux_amd64.tar.gz"
        original = cache.read_bytes()
        state["body"] = self.archive(payload="updated package").read_bytes()
        for failure in ("get_status", "corrupt"):
            with self.subTest(failure=failure):
                state[failure] = 500 if failure == "get_status" else True
                result = self.run_script("update")
                self.assertNotEqual(0, result.returncode)
                self.assertEqual(original, cache.read_bytes())
                self.assertEqual("new package", (self.path / "payload.txt").read_text())
                os.kill(int((self.root / "test-pids").read_text().splitlines()[-1]), 0)
                self.assertFalse((self.path / "backup").exists())
                self.assertNotIn("更新完成", result.stdout)
                state[failure] = 200 if failure == "get_status" else False

    def test_missing_checksum_or_failed_head_downloads_fresh_content(self):
        state = self.install_from_package_server()
        for failure in ("checksum", "head_status"):
            with self.subTest(failure=failure):
                state[failure] = False if failure == "checksum" else 405
                state["body"] = self.archive(payload=failure).read_bytes()
                gets = state["requests"].count("GET")
                result = self.run_script("update")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertEqual(gets + 1, state["requests"].count("GET"))
                self.assertEqual(failure, (self.path / "payload.txt").read_text())
                state[failure] = True if failure == "checksum" else 200

    def script_response(self, content):
        remote = self.root / "remote-install.sh"
        remote.write_text(content)
        self.env["TEST_REMOTE_SCRIPT"] = str(remote)
        self.command("curl", '''echo "$*" >> "$HOME/script-check.calls"
while [ $# -gt 0 ]; do
    if [ "$1" = -o ]; then cp "$TEST_REMOTE_SCRIPT" "$2"; exit; fi
    shift
done
exit 1''')

    def test_startup_checks_once_and_only_announces_newer_script(self):
        for version, available in (("1.1.10", True), ("1.1.2", False), ("1.0.9", False)):
            with self.subTest(version=version):
                self.script_response(f'#!/bin/bash\nVERSION="{version}"\ntouch "$HOME/remote-executed"\n')
                result = self.run_script(stdin="h\n\n0\n")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                calls = (self.root / "script-check.calls").read_text().splitlines()
                self.assertEqual(1, len(calls))
                self.assertIn("--max-time 3", calls[0])
                self.assertIn("--connect-timeout 2", calls[0])
                self.assertIn("--retry 0", calls[0])
                self.assertEqual(available, f"发现脚本新版本 v{version}" in result.stdout)
                if available:
                    self.assertIn("选择 8 更新脚本", result.stdout)
                self.assertFalse((self.root / "remote-executed").exists())
                self.assertEqual(2, result.stdout.count(">>> 操作菜单"))
                (self.root / "script-check.calls").unlink()
                (self.root / ".zfile-script/script-update-check").unlink()

    def test_failed_script_check_is_silent_and_keeps_menu_available(self):
        self.command("curl", 'echo "curl: simulated timeout" >&2; exit 28')
        result = self.run_script(stdin="0\n")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertNotIn("simulated timeout", result.stdout + result.stderr)
        self.assertNotIn("发现脚本新版本", result.stdout)
        self.assertGreater((self.root / ".zfile-script/zfile-script.log").stat().st_size, 0)

    def test_script_check_persists_for_ten_minutes_and_expires(self):
        self.script_response('#!/bin/bash\nVERSION="1.1.10"\n')
        self.command("date", 'if [ "$1" = +%s ]; then echo "$TEST_NOW"; else exec /usr/bin/date "$@"; fi')
        self.env["TEST_NOW"] = "2000000000"
        first = self.run_script(stdin="h\n\n0\n")
        self.assertNotIn("正在检测脚本新版本", first.stdout + first.stderr)
        self.env["TEST_NOW"] = "2000000599"
        second = self.run_script(stdin="0\n")
        self.assertNotIn("正在检测脚本新版本", second.stderr)
        self.assertIn("发现脚本新版本 v1.1.10", second.stdout)
        self.assertEqual(1, len((self.root / "script-check.calls").read_text().splitlines()))
        self.env["TEST_NOW"] = "2000000600"
        self.script_response('#!/bin/bash\nVERSION="1.1.2"\n')
        third = self.run_script(stdin="0\n")
        self.assertNotIn("正在检测脚本新版本", third.stdout + third.stderr)
        self.assertNotIn("发现脚本新版本", third.stdout)
        self.assertEqual(2, len((self.root / "script-check.calls").read_text().splitlines()))

    def test_failed_script_check_has_cooldown_and_manual_update_can_retry(self):
        self.command("curl", 'echo checked >> "$HOME/script-check.calls"; echo timeout >&2; exit 28')
        for _ in range(2):
            result = self.run_script(stdin="0\n")
            self.assertEqual(0, result.returncode)
            self.assertNotIn("发现脚本新版本", result.stdout)
        self.assertEqual(1, len((self.root / "script-check.calls").read_text().splitlines()))
        result = self.run_script("self_update")
        self.assertNotEqual(0, result.returncode)
        self.assertEqual(2, len((self.root / "script-check.calls").read_text().splitlines()))

    def test_native_package_without_version_command_requires_explicit_confirmation(self):
        self.prepare_update()
        (self.path / "bin/version.sh").unlink()
        self.env.pop("ZFILE_NON_INTERACTIVE")
        declined = self.run_script("update", stdin="\n")
        self.assertEqual(0, declined.returncode, declined.stdout + declined.stderr)
        self.assertIn("无法自动比较程序版本", declined.stdout)
        self.assertFalse((self.root / "actions").exists())
        confirmed = self.run_script("update", stdin="y\n")
        self.assertEqual(0, confirmed.returncode, confirmed.stdout + confirmed.stderr)
        self.assertTrue((self.root / "actions").exists(), confirmed.stdout)
        self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())
        self.assertFalse((self.root / "version-query.calls").exists())

    def test_same_or_newer_program_skips_download_and_restart(self):
        self.prepare_update()
        for version in ("5.1.1", "5.1.1+build.2", "5.1.2", "5.2.0-SNAPSHOT"):
            with self.subTest(version=version):
                self.env["TEST_RUNNING_VERSION"] = version
                result = self.run_script("update")
                self.assertEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertFalse((self.root / "actions").exists())
                self.assertFalse((self.path / "backup").exists())
                self.assertEqual("old package", (self.path / "payload.txt").read_text())
                os.kill(int((self.root / "test-pids").read_text().splitlines()[-1]), 0)

    def test_update_reads_running_binary_instead_of_replaced_disk_file(self):
        self.prepare_update()
        self.env.update(TEST_RUNNING_VERSION="5.1.0", TEST_DISK_VERSION="5.1.1")
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertTrue((self.root / "actions").exists(), result.stdout)
        self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())
        old_pid = (self.root / "test-pids").read_text().splitlines()[0]
        self.assertEqual(f"/proc/{old_pid}/exe\n", (self.root / "version-query.calls").read_text())

    def test_stopped_program_reads_disk_version_and_skips_same_version(self):
        self.prepare_update()
        result = self.run_script("stop")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.env["TEST_DISK_VERSION"] = "5.1.1"
        (self.root / "actions").unlink()
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertFalse((self.root / "actions").exists())
        self.assertEqual(f"{self.path}/zfile/zfile-pro\n", (self.root / "version-query.calls").read_text())

    def test_prerelease_updates_to_same_number_stable_release(self):
        self.prepare_update()
        self.env["TEST_RUNNING_VERSION"] = "5.1.1-rc.1"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertTrue((self.root / "actions").exists(), result.stdout)
        self.assertEqual(["download", "stop", "start"], (self.root / "actions").read_text().splitlines())

    def test_manual_checks_allow_slow_dns_and_retry_timeouts(self):
        self.prepare_update()
        self.env["TEST_RUNNING_VERSION"] = "5.1.1"
        result = self.run_script("update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.script_response(SCRIPT.read_text())
        result = self.run_script("self_update")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        for operation, timeout in (("program", 20), ("script", 30)):
            args = (self.root / f"{operation}-check.calls").read_text()
            self.assertIn("--connect-timeout 10", args)
            self.assertIn(f"--max-time {timeout}", args)
            self.assertIn("--retry 2", args)

    def test_version_check_failure_preserves_running_program(self):
        self.prepare_update()
        for key, value in (("FAIL_RELEASE", "1"), ("TEST_RELEASE_VERSION", "unknown"),
                           ("TEST_RUNNING_VERSION", "unknown")):
            with self.subTest(failure=key):
                self.env[key] = value
                result = self.run_script("update")
                self.assertNotEqual(0, result.returncode, result.stdout + result.stderr)
                self.assertFalse((self.root / "actions").exists())
                self.assertEqual("old package", (self.path / "payload.txt").read_text())
                os.kill(int((self.root / "test-pids").read_text().splitlines()[-1]), 0)
                del self.env[key]

    def test_journal_logs_end_with_actual_service_source_and_preserve_failure(self):
        self.prepare_update()
        self.env["TEST_SERVICE_TYPE"] = "simple"
        self.command("journalctl", 'echo application-message; exit "${JOURNAL_EXIT:-0}"')
        for code in (0, 47):
            self.env["JOURNAL_EXIT"] = str(code)
            result = self.run_script("logs")
            self.assertEqual(code, result.returncode, result.stdout + result.stderr)
            self.assertTrue(result.stdout.rstrip().endswith("日志来源: systemd journal（zfile.service）"))
            self.assertIn("application-message", result.stdout)

    def test_invalid_self_update_preserves_current_script(self):
        candidate = self.root / "install.sh"
        shutil.copy(SCRIPT, candidate)
        original = candidate.read_bytes()
        for content in ("<html>not a script</html>", '#!/bin/bash\nVERSION="9.0.0"\nif then\n'):
            with self.subTest(content=content):
                self.script_response(content)
                result = subprocess.run(["bash", str(candidate), "self_update"], input="\n", text=True,
                                        capture_output=True, env=self.env, timeout=15)
                self.assertNotEqual(0, result.returncode)
                self.assertEqual(original, candidate.read_bytes())

    def test_self_update_replaces_script_and_restarts_after_confirmation(self):
        candidate = self.root / "install.sh"
        shutil.copy(SCRIPT, candidate)
        content = '#!/bin/bash\nVERSION="9.0.0"\necho "running updated script"\n'
        self.script_response(content)
        result = subprocess.run(["bash", str(candidate), "self_update"], input="\n", text=True,
                                capture_output=True, env=self.env, timeout=15)
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertEqual(content, candidate.read_text())
        self.assertIn("running updated script", result.stdout)

    def test_runtime_detail_failure_does_not_close_menu(self):
        self.installed()
        self.command("systemctl", 'echo "systemctl: simulated failure" >&2; exit 1')
        result = self.run_script(stdin="0\n")
        self.assertEqual(0, result.returncode, result.stdout + result.stderr)
        self.assertIn("运行详情读取失败", result.stdout)
        self.assertIn(">>> 操作菜单", result.stdout)
        self.assertIn("systemctl: simulated failure", result.stderr)
        status = self.run_script("status")
        self.assertNotEqual(0, status.returncode)


if __name__ == "__main__":
    unittest.main()
