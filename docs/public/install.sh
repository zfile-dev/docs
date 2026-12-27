#!/bin/bash

# ============================================================
#                     ZFile 管理脚本
# ============================================================

# --------------- 初始化设置 ---------------
export TZ='Asia/Shanghai'
set -e

SCRIPT_PATH=$(readlink -f "$0")
BASEDIR=$(dirname "$(realpath "$0")")

# --------------- 颜色定义 ---------------
if [ -t 1 ]; then
    RED=$(printf '\033[31m')
    GREEN=$(printf '\033[32m')
    YELLOW=$(printf '\033[33m')
    BLUE=$(printf '\033[34m')
    CYAN=$(printf '\033[36m')
    GRAY=$(printf '\033[37m')
    BOLD=$(printf '\033[1m')
    DIM=$(printf '\033[2m')
    RESET=$(printf '\033[0m')
else
    RED="" GREEN="" YELLOW="" BLUE="" CYAN="" GRAY="" BOLD="" DIM="" RESET=""
fi

# --------------- 系统信息 ---------------
get_opsy() {
    [ -f /etc/redhat-release ] && awk '{print ($1,$3~/^[0-9]/?$3:$4)}' /etc/redhat-release && return
    [ -f /etc/os-release ] && awk -F'[= "]' '/PRETTY_NAME/{print $3,$4,$5}' /etc/os-release && return
    [ -f /etc/lsb-release ] && awk -F'[="]+' '/DESCRIPTION/{print $2}' /etc/lsb-release && return
}

OPSY=$(get_opsy)
LBIT=$(getconf LONG_BIT)
KERN=$(uname -r)
ARCH=$(uname -m)
HOME_DIR=$(cd ~ && pwd)

case "$ARCH" in
    x86_64)         ARCH="amd64" ;;
    aarch64|arm64)  ARCH="arm64" ;;
    armv7l|armv6l)  ARCH="arm" ;;
esac

DOCKER_COMPOSE_TYPE=$(
    if docker compose version &>/dev/null; then echo "docker compose"
    elif docker-compose --version &>/dev/null; then echo "docker-compose"
    else echo "none"
    fi
)

# --------------- 脚本元信息 ---------------
SCRIPT_NAME="ZFile 管理脚本"
WEB_URL="https://www.zfile.vip"
DOCS_URL="https://docs.zfile.vip"
GITHUB_URL="https://github.com/zfile-dev/zfile"
AUTHOR="Zhao Jun <873019219@qq.com>, QQ: 873019219"
VERSION="1.1.5"
SCRIPT_UPDATE_URL="$DOCS_URL/install.sh"
AVAILABLE_SCRIPT_VERSION=""
PROGRAM_RELEASE_URL="https://c.jun6.net/ZFILE-PRO/latest-release.properties"

# --------------- 日志 ---------------
STEP_NAME=""
mkdir -p "$HOME_DIR/.zfile-script"
LOG_FILE="$HOME_DIR/.zfile-script/zfile-script.log"

log_level() {
    local level=$1 content=$2 stdout=${3:-true} stdoutPrefix=${4:-false}
    local prefix color
    prefix="[${level}] $(date '+%Y-%m-%d %H:%M:%S') ${STEP_NAME}"
    case "$level" in
        ERROR) color=$RED ;;
        WARN)  color=$YELLOW ;;
        INFO)  color=$GREEN ;;
        *)     color=$GRAY ;;
    esac
    if [ "$stdout" = true ]; then
        if [ "$stdoutPrefix" = true ]; then
            echo -e "${color}${prefix} ${content}${RESET}"
        else
            echo -e "${color}${content}${RESET}"
        fi
    fi
    echo "${prefix} ${content}" >> "$LOG_FILE"
}

log_debug() { log_level "DEBUG" "$1" "$2" "$3"; }
log_info()  { log_level "INFO"  "$1" "$2" "$3"; }
log_warn()  { log_level "WARN"  "$1" "$2" "$3"; }
log_error() { log_level "ERROR" "$1" "$2" "$3"; }

# --------------- UI 辅助 ---------------
DIVIDER_WIDTH=66

print_divider() {
    local char="${1:--}"
    printf "%b" "${DIM}"
    printf "%${DIVIDER_WIDTH}s\n" | tr ' ' "$char"
    printf "%b" "${RESET}"
}

print_section() {
    printf "\n%b\n" "${BOLD}${CYAN}>>> $1${RESET}"
}

# 标签中的中文占两列，ASCII 占一列。
print_kv_cn() {
    local cn_key=$1 value=$2 pad spaces="" width=0 i char
    for ((i=0; i<${#cn_key}; i++)); do
        char=${cn_key:i:1}
        if [[ "$char" == [\ -~] ]]; then
            width=$((width + 1))
        else
            width=$((width + 2))
        fi
    done
    pad=$((18 - width))
    [ "$pad" -gt 0 ] && printf -v spaces "%${pad}s" ""
    printf "  %b%s%s%b : %s\n" "${BOLD}" "$cn_key" "$spaces" "${RESET}" "$value"
}

# --------------- 全局变量 ---------------
INSTALL_VERSION_MAP=(
    [1]="旧开源版"
    [2]=""
)

INSTALL_TYPE_MAP=(
    [1]="直接安装"
    [2]="docker 安装"
    [3]="docker-compose 安装"
    [4]="直接安装(4.1.5及以前)"
    [5]="直接安装(4.1.6 Pro及以前)"
)

INPUT_PORT=""
INPUT_PATH=""
INPUT_INSTALL_VERSION=""
INPUT_INSTALL_TYPE=""
INPUT_DOCKER_IMAGE_MIRROR=""
INPUT_YN=""

IS_SCRIPT_INSTALL=false
INSTALL_VERSION=""
INSTALL_TYPE=""
ZFILE_RUNNING_STATUS=""
INSTALL_FINISH_EXTRA_TIPS=""

INSTALL_INFO_FILE="$HOME_DIR/.zfile-script/.zfile-install-info.ini"

# 非交互模式（CLI/CI 调用），由 ZFILE_NON_INTERACTIVE=1 启用
is_non_interactive() {
    [ "${ZFILE_NON_INTERACTIVE:-0}" = "1" ]
}

# --------------- 工具方法 ---------------
get_install_info() {
    local key=$1
    [ -f "$INSTALL_INFO_FILE" ] || { echo ""; return; }
    grep "^$key=" "$INSTALL_INFO_FILE" | cut -d'=' -f2-
}

save_install_info() {
    : > "$INSTALL_INFO_FILE"
    local kv
    for kv in "$@"; do
        echo "$kv" >> "$INSTALL_INFO_FILE"
    done
}

clear_install_info() {
    : > "$INSTALL_INFO_FILE"
}

get_container_name() {
    [ "$1" = "1" ] && echo "zfile" || echo "zfile-pro"
}

installed_container_name() {
    local name
    name=$(get_install_info "container_name")
    if [ "$IS_SCRIPT_INSTALL" = true ] && [ -n "$name" ]; then
        printf '%s\n' "$name"
    else
        get_container_name "$INSTALL_VERSION"
    fi
}

get_image_name() {
    local version=$1 mirror=$2
    [ "$version" = "1" ] && echo "$mirror:latest" || echo "$mirror-pro:latest"
}

get_download_file_name() {
    local release_arch="$ARCH"
    [ "$release_arch" = "arm64" ] && release_arch="arm"
    [ "$1" = "1" ] && echo "zfile-release_linux_${release_arch}.tar.gz" \
                   || echo "zfile-pro-release_linux_${release_arch}.tar.gz"
}

get_download_url() {
    local file_name
    file_name=$(get_download_file_name "$1")
    [ "$1" = "1" ] && echo "https://c.jun6.net/ZFILE/$file_name" \
                   || echo "https://c.jun6.net/ZFILE-PRO/$file_name"
}

check_port_in_use() {
    local port=$1
    if command -v netstat &>/dev/null && netstat -tuln 2>/dev/null | grep -q ":$port "; then return 0; fi
    if command -v ss      &>/dev/null && ss      -tuln 2>/dev/null | grep -q ":$port "; then return 0; fi
    if command -v lsof    &>/dev/null && lsof -i :"$port" &>/dev/null; then return 0; fi
    return 1
}

download_headers() {
    if command -v wget &>/dev/null; then
        wget --spider --server-response --timeout=10 --tries=1 --header='Cache-Control: no-cache' "$1" 2>&1
    elif command -v curl &>/dev/null; then
        curl -fsSLI --connect-timeout 5 --max-time 10 -H 'Cache-Control: no-cache' "$1"
    else
        echo "未安装 wget 或 curl" >&2
        return 1
    fi
}

download_file() (
    set -e
    local url=$1 file_name=$2 headers checksum="" actual cache_dir cache_file work_dir
    cache_dir="$HOME_DIR/.zfile-script/cache"
    cache_file="$cache_dir/$(basename "$file_name")"
    mkdir -p "$cache_dir"
    work_dir=$(mktemp -d "$cache_dir/.download.XXXXXX")
    trap 'rm -rf -- "$work_dir"' EXIT

    if headers=$(download_headers "$url" 2>&1); then
        checksum=$(printf '%s\n' "$headers" | tr -d '\r' | awk '
            /^[[:space:]]*HTTP\// {value=""}
            tolower($1) == "x-checksum-sha256:" {value=tolower($2)}
            END {print value}')
        if ! [[ "$checksum" =~ ^[0-9a-f]{64}$ ]]; then
            checksum=""
            log_info "下载源未提供有效的 SHA-256 校验值，执行完整下载。"
        elif ! command -v sha256sum &>/dev/null; then
            checksum=""
            log_warn "本机缺少 sha256sum，执行完整下载。"
        fi
    else
        log_warn "无法取得服务端校验信息，将完整下载。"
        log_debug "$headers" false
    fi
    if [ -n "$checksum" ] && [ -f "$cache_file" ]; then
        # 校验独立副本，避免另一次下载替换缓存时读到不同内容。
        cp -- "$cache_file" "$work_dir/package"
        actual=$(sha256sum "$work_dir/package")
        if [ "${actual%% *}" = "$checksum" ]; then
            log_info "服务端校验一致，使用缓存: $cache_file"
            mv -- "$work_dir/package" "$file_name"
            exit 0
        fi
        log_info "缓存与服务端不一致，重新下载。"
    fi

    log_debug "从 $url 下载文件到 $file_name"
    if command -v wget &>/dev/null; then
        wget -O "$work_dir/package" --header='Cache-Control: no-cache' "$url"
    elif command -v curl &>/dev/null; then
        curl -fL -H 'Cache-Control: no-cache' -o "$work_dir/package" "$url"
    else
        log_error "未安装 wget 或 curl"
        exit 1
    fi
    if [ -n "$checksum" ]; then
        actual=$(sha256sum "$work_dir/package")
        if [ "${actual%% *}" != "$checksum" ]; then
            log_error "下载文件的 SHA-256 与服务端不一致，已中止操作，请重新下载。"
            exit 1
        fi
        cp -- "$work_dir/package" "$file_name"
        mv -f -- "$work_dir/package" "$cache_file"
    else
        mv -- "$work_dir/package" "$file_name"
    fi
)

# --------------- 输入读取 ---------------
read_port() {
    local msg=$1 default_port=$2 port prompt
    if is_non_interactive && [ -n "$ZFILE_PORT" ]; then
        port="$ZFILE_PORT"
    else
        if [ -n "$default_port" ]; then prompt="${msg}（默认：${default_port}）[1-65535]: "
        else prompt="${msg} [1-65535]: "
        fi
        echo -n "$prompt"
        read -r port
        port=${port:-$default_port}
    fi
    if ! [[ "$port" =~ ^[0-9]+$ ]] || [ "$port" -lt 1 ] || [ "$port" -gt 65535 ]; then
        log_error "端口号 ${port} 无效，请输入一个有效的端口号（1-65535）"
        is_non_interactive && exit 1
        read_port "$msg" "$default_port"
        return
    fi
    if check_port_in_use "$port"; then
        log_error "端口 $port 已被占用"
        is_non_interactive && exit 1
        read_port "$msg" "$default_port"
        return
    fi
    INPUT_PORT="$port"
}

read_path() {
    local msg=$1 default_path=$2 create_path=${3:-false} allow_path_not_empty=${4:-false} env_var=${5:-}
    local input_path prompt env_value

    if is_non_interactive && [ -n "$env_var" ]; then
        env_value="${!env_var:-}"
        if [ -n "$env_value" ]; then
            input_path="$env_value"
        elif [ -n "$default_path" ]; then
            input_path="$default_path"
        else
            log_error "非交互模式下未设置 $env_var 且无默认值"
            exit 1
        fi
    else
        if [ -n "$default_path" ]; then prompt="${msg}（默认：${default_path}）: "
        else prompt="${msg}: "
        fi
        echo -n "$prompt"
        read -r input_path
        input_path=${input_path:-$default_path}
    fi

    if [ "${input_path:0:1}" != "/" ]; then
        log_error "输入的目录 ${input_path} 不合法，目录必须以 / 开头"
        is_non_interactive && exit 1
        read_path "$msg" "$default_path" "$create_path" "$allow_path_not_empty" "$env_var"
        return
    fi

    if [ "$allow_path_not_empty" = false ] && [ -d "$input_path" ] \
       && [ -n "$(ls -A "$input_path" 2>/dev/null)" ]; then
        log_error "目录 $input_path 不为空，请检查或重新填写！"
        is_non_interactive && exit 1
        read_path "$msg" "$default_path" "$create_path" "$allow_path_not_empty" "$env_var"
        return
    fi

    if [ ! -d "$input_path" ]; then
        if [ "$create_path" = true ]; then
            if ! mkdir -p "$input_path" 2>/dev/null; then
                log_error "创建目录 $input_path 失败！"
                is_non_interactive && exit 1
                read_path "$msg" "$default_path" "$create_path" "$allow_path_not_empty" "$env_var"
                return
            fi
        else
            log_error "目录 $input_path 不存在！"
            is_non_interactive && exit 1
            read_path "$msg" "$default_path" "$create_path" "$allow_path_not_empty" "$env_var"
            return
        fi
    fi

    INPUT_PATH=$(echo "$input_path" | sed 's/\/\{1,\}/\//g' | sed 's/\/$//')
}

# 通用选择菜单：read_choice <提示> <变量名> <选项1> <选项2> ...
read_choice() {
    local prompt=$1 var_name=$2
    shift 2
    local options=("$@") n=$#
    local i selected_option

    for ((i=0; i<n; i++)); do
        printf "  %b%d.%b %s\n" "${BOLD}${GREEN}" "$((i+1))" "${RESET}" "${options[$i]}"
    done
    echo -n "${prompt} [1-${n}]: "
    read -r selected_option
    if ! [[ "$selected_option" =~ ^[0-9]+$ ]] || [ "$selected_option" -lt 1 ] || [ "$selected_option" -gt "$n" ]; then
        log_error "选项 ${selected_option} 无效，请重新选择"
        read_choice "$prompt" "$var_name" "${options[@]}"
        return
    fi
    printf -v "$var_name" '%s' "$selected_option"
}

read_install_version() {
    # 5.0 起只发布一个安装包，内部继续使用 2 兼容原捐赠版产物与历史安装记录。
    INPUT_INSTALL_VERSION="2"
}

read_install_type() {
    if is_non_interactive && [ -n "$ZFILE_INSTALL_TYPE" ]; then
        INPUT_INSTALL_TYPE="$ZFILE_INSTALL_TYPE"
        return
    fi
    read_choice "请选择安装方式" INPUT_INSTALL_TYPE "直接安装" "docker 安装" "docker-compose 安装"
}

read_docker_image_mirror() {
    local choice
    if is_non_interactive && [ -n "$ZFILE_DOCKER_MIRROR" ]; then
        choice="$ZFILE_DOCKER_MIRROR"
    else
        read_choice "请选择 Docker 镜像源" choice \
            "DockerHub(仅推荐国外机器使用)" \
            "华为香港镜像" \
            "华为北京镜像"
    fi
    case "$choice" in
        1) INPUT_DOCKER_IMAGE_MIRROR="zhaojun1998/zfile" ;;
        2) INPUT_DOCKER_IMAGE_MIRROR="swr.ap-southeast-1.myhuaweicloud.com/zfile-dev/zfile" ;;
        3) INPUT_DOCKER_IMAGE_MIRROR="swr.cn-north-1.myhuaweicloud.com/zfile-dev/zfile" ;;
        *) log_error "无效的镜像源选项: $choice"; exit 1 ;;
    esac
}

read_yn() {
    local msg=$1 default_choice=$2 choice
    if is_non_interactive; then
        choice="${ZFILE_AUTO_YES:-$default_choice}"
    else
        echo -n "${msg}（默认：${default_choice}）[y/n]: "
        read -r choice
        choice=${choice:-$default_choice}
    fi
    case "$choice" in
        [yY][eE][sS]|[yY]) INPUT_YN="y" ;;
        [nN][oO]|[nN])     INPUT_YN="n" ;;
        *)
            log_error "确认选项 ${choice} 无效，请重新选择"
            is_non_interactive && exit 1
            read_yn "$msg" "$default_choice"
            ;;
    esac
}

# --------------- 已安装版本检测 ---------------
check_container_name_is_compose() {
    local container_name=$1 compose_version
    if docker inspect "$container_name" &>/dev/null; then
        compose_version=$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.version" }}' "$container_name")
        [ -n "$compose_version" ] && return 0
    fi
    return 1
}

check_container_name_is_running() {
    docker ps --format '{{.Names}}' | grep -Fxq -- "$1"
}

# 检测某个 docker 容器（包括 docker-compose 创建的）
detect_docker_install() {
    local container_name=$1 version=$2
    docker ps -a --format '{{.Names}}' 2>/dev/null | grep -q "^${container_name}$" || return 1
    INSTALL_VERSION="$version"
    if check_container_name_is_running "$container_name"; then
        ZFILE_RUNNING_STATUS="启动"
    else
        ZFILE_RUNNING_STATUS="未启动"
    fi
    if check_container_name_is_compose "$container_name"; then
        INSTALL_TYPE="3"
    else
        INSTALL_TYPE="2"
    fi
    return 0
}

# 检测本地进程
detect_process_install() {
    local pattern=$1 version=$2 install_type=$3
    if ps -ef | grep -F "$pattern" | grep -v grep >/dev/null 2>&1; then
        INSTALL_VERSION="$version"
        INSTALL_TYPE="$install_type"
        ZFILE_RUNNING_STATUS="启动"
        return 0
    fi
    return 1
}

detect_running_version() {
    if [ -x "$(command -v docker)" ]; then
        detect_docker_install "zfile"     "1" && return 0
        detect_docker_install "zfile-pro" "2" && return 0
    fi

    detect_process_install 'ZfileApplication'   "1" "4" && return 0
    detect_process_install 'zfile-launch'       "2" "5" && return 0
    detect_process_install 'zfile/zfile --'     "1" "1" && return 0
    detect_process_install 'zfile/zfile-pro --' "2" "1" && return 0
}

reset_variable() {
    INPUT_PORT="" INPUT_PATH="" INPUT_INSTALL_VERSION="" INPUT_INSTALL_TYPE=""
    INPUT_DOCKER_IMAGE_MIRROR="" INPUT_YN=""
    IS_SCRIPT_INSTALL=false
    INSTALL_VERSION="" INSTALL_TYPE="" ZFILE_RUNNING_STATUS=""
    INSTALL_FINISH_EXTRA_TIPS=""
    LOCAL_SERVICE="" LOCAL_SERVICE_TYPE="" LOCAL_SERVICE_USER="" LOCAL_MANAGER_SERVICE=false MANAGER_NAME_TAKEN=false MENU_SERVICE_ACTIVE="" MENU_HAS_INDEPENDENT_PROCESS=false
}

get_install_type_and_version() {
    local pids
    if [ -f "$INSTALL_INFO_FILE" ]; then
        INSTALL_VERSION=$(get_install_info "install_version")
        INSTALL_TYPE=$(get_install_info "install_type")
        if [ -n "$INSTALL_VERSION" ] && [ -n "$INSTALL_TYPE" ]; then
            IS_SCRIPT_INSTALL=true
            ZFILE_RUNNING_STATUS="未启动"
            case "$INSTALL_TYPE" in
                2|3)
                    if check_container_name_is_running "$(installed_container_name)"; then
                        ZFILE_RUNNING_STATUS="启动"
                    fi
                    ;;
                1|4|5)
                    pids=$(installed_local_pids)
                    if [ -n "$pids" ]; then
                        ZFILE_RUNNING_STATUS="启动"
                    fi
                    ;;
            esac
            return 0
        fi
    fi
    # 未检测到已安装实例是正常状态，不能因 set -e 退出脚本
    detect_running_version || true
}

# --------------- Header / Menu ---------------
print_tips() {
    if [ -n "$INSTALL_TYPE" ] && [ -n "$INSTALL_VERSION" ] && [ "$IS_SCRIPT_INSTALL" = false ]; then
        local container_name
        container_name=$(installed_container_name)
        log_error "已运行版本不是通过脚本安装的 ZFile，请手动${BOLD}停止并卸载${RESET}${RED}后再使用脚本！${RESET}"
        if [ "$INSTALL_TYPE" = "2" ] || [ "$INSTALL_TYPE" = "3" ]; then
            log_debug "tips: 可使用 docker rm -f $container_name 命令卸载 ZFile！"
        else
            log_debug "tips: 请使用 安装目录/bin/stop.sh 停止 ZFile！(然后备份该目录下的文件再删除该目录即可)"
            log_debug "安装目录一般为 $HOME_DIR/$container_name (如果你没修改过的话)"
        fi
        return 0
    fi
}

show_system_info() {
    local docker_info docker_compose_info

    if command -v docker >/dev/null 2>&1; then
        docker_info=$(docker -v 2>/dev/null)
    else
        docker_info="${YELLOW}未安装${RESET}"
    fi
    case "$DOCKER_COMPOSE_TYPE" in
        "docker compose")  docker_compose_info=$(docker compose version 2>/dev/null) ;;
        "docker-compose")  docker_compose_info=$(docker-compose --version 2>/dev/null) ;;
        *)                 docker_compose_info="${YELLOW}未安装${RESET}" ;;
    esac

    print_kv_cn "作者" "$AUTHOR"
    print_kv_cn "官网" "$WEB_URL"
    print_kv_cn "文档" "$DOCS_URL"
    print_kv_cn "Github" "$GITHUB_URL"
    print_divider
    print_kv_cn "脚本路径" "$SCRIPT_PATH"
    print_kv_cn "操作系统" "$OPSY"
    print_kv_cn "架构" "$ARCH ($LBIT Bit)"
    print_kv_cn "内核" "$KERN"
    print_kv_cn "当前用户" "$(whoami)"
    print_kv_cn "Docker" "$docker_info"
    print_kv_cn "Docker Compose" "$docker_compose_info"
    print_divider
}

show_header() {
    local status_color type_text install_path install_port details_result=0
    printf '\n%b%s  v%s%b\n' "${BOLD}${CYAN}" "$SCRIPT_NAME" "$VERSION" "$RESET"
    print_divider
    show_system_info

    if [ -z "$INSTALL_TYPE" ]; then
        type_text="${YELLOW}未安装${RESET}"
    else
        type_text="${GREEN}${INSTALL_TYPE_MAP[$INSTALL_TYPE]}${RESET}"
    fi
    if [ -n "$INSTALL_VERSION" ] && [ -n "${INSTALL_VERSION_MAP[$INSTALL_VERSION]}" ]; then
        print_kv_cn "当前安装版本" "${INSTALL_VERSION_MAP[$INSTALL_VERSION]}"
    fi
    print_kv_cn "当前安装方式" "$type_text"
    install_path=$(get_install_info "install_path")
    [ -n "$install_path" ] || install_path=$(get_install_info "compose_path")
    install_port=$(get_install_info "install_port")
    [ -z "$install_path" ] || print_kv_cn "安装目录" "$install_path"
    [ -z "$install_port" ] || print_kv_cn "监听端口" "$install_port"
    if [ -n "$ZFILE_RUNNING_STATUS" ]; then
        if [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
            status_color=$GREEN
        else
            status_color=$YELLOW
        fi
        print_kv_cn "当前运行状态" "${status_color}${ZFILE_RUNNING_STATUS}${RESET}"
    fi
    if [ -n "$INSTALL_VERSION" ]; then
        if ! show_runtime_details; then
            log_warn "运行详情读取失败，请检查以上错误。"
            details_result=1
        fi
    fi

    if [ "$IS_SCRIPT_INSTALL" = false ] && [ -n "$INSTALL_TYPE" ]; then
        echo
        print_tips
    fi
    print_divider
    if [ -n "$AVAILABLE_SCRIPT_VERSION" ]; then
        printf '%b发现脚本新版本 v%s，选择 8 更新脚本。%b\n' "$YELLOW" "$AVAILABLE_SCRIPT_VERSION" "$RESET"
    fi
    [ "${1:-false}" = false ] || return "$details_result"
}

# --------------- 安装 ---------------
install() {
    if [ -n "$INSTALL_VERSION" ] && [ -n "$INSTALL_TYPE" ]; then
        log_error "已安装 ZFile，无法重复安装，请先卸载"
        return 0
    fi
    print_section "选择安装方式"
    read_install_version
    read_install_type

    case "$INPUT_INSTALL_TYPE" in
        1) install_zfile ;;
        2) install_docker_zfile ;;
        3) install_docker_compose_zfile ;;
    esac

    log_info "安装完成, 访问 $INPUT_PORT 端口即可访问，如无法访问请检查防火墙/安全组是否开放！"
    if [ -n "$INSTALL_FINISH_EXTRA_TIPS" ]; then
        log_info "$INSTALL_FINISH_EXTRA_TIPS"
    fi
}

install_zfile() {
    local install_path install_db_path install_port path_name url file_name

    path_name=$(get_container_name "$INPUT_INSTALL_VERSION")
    url=$(get_download_url "$INPUT_INSTALL_VERSION")
    file_name=$(get_download_file_name "$INPUT_INSTALL_VERSION")

    read_path "请输入 ZFile 程序存放目录" "$HOME_DIR/$path_name/" true false "ZFILE_INSTALL_PATH"
    install_path="$INPUT_PATH"
    read_path "请输入 ZFile 数据库、日志及缓存目录，没有会自动创建" "$HOME_DIR/.zfile-v4/" true true "ZFILE_DB_PATH"
    install_db_path="$INPUT_PATH"
    read_port "请输入 ZFile 端口号" 8080
    install_port="$INPUT_PORT"

    if [ -n "${ZFILE_INSTALL_ARCHIVE:-}" ]; then
        if [ ! -f "$ZFILE_INSTALL_ARCHIVE" ]; then
            log_error "本地安装包不存在: $ZFILE_INSTALL_ARCHIVE"
            return 1
        fi
        log_info "使用本地安装包: $ZFILE_INSTALL_ARCHIVE"
        cp -- "$ZFILE_INSTALL_ARCHIVE" "$install_path/$file_name"
    else
        download_file "$url" "$install_path/$file_name"
    fi
    tar -zxf "$install_path/$file_name" -C "$install_path"
    rm -f "$install_path/$file_name"
    if [ ! -f "$install_path/application.properties" ] && [ -f "$install_path/application.properties.example" ]; then
        cp "$install_path/application.properties.example" "$install_path/application.properties"
    fi
    sed -i "s/8080/$install_port/g" "$install_path/application.properties"
    sed -i "s|\${user.home}/.zfile-v4|$install_db_path|g" "$install_path/application.properties"
    chmod +x "$install_path"/bin/*.sh
    save_install_info \
        "install_type=$INPUT_INSTALL_TYPE" \
        "install_version=$INPUT_INSTALL_VERSION" \
        "install_path=$install_path" \
        "install_db_path=$install_db_path" \
        "install_port=$install_port" \
        "install_download_url=$url"

    if ! "$install_path/bin/start.sh"; then
        log_error "程序已安装并保存安装信息，但启动检查失败。请运行 $SCRIPT_PATH status 和 $SCRIPT_PATH logs 检查，再运行 $SCRIPT_PATH start。"
        exit 1
    fi
}

install_docker_zfile() {
    local container_name install_image install_command install_db_path install_data_path
    if ! command -v docker &>/dev/null; then
        log_error "未安装 Docker"
        exit 1
    fi

    read_docker_image_mirror
    read_path "请输入 ZFile 数据库、日志及缓存目录，没有会自动创建" "$HOME_DIR/.zfile-v4/" true true "ZFILE_DB_PATH"
    install_db_path="$INPUT_PATH"
    read_port "请输入 ZFile 端口号" 8080
    if is_non_interactive; then
        [ -n "$ZFILE_DATA_PATH" ] && INPUT_YN="y" || INPUT_YN="n"
    else
        read_yn "是否需向 Docker 容器内挂载文件目录(如不配置，使用本地存储无法在Docker容器内读取到宿主机内的文件目录)" "n"
    fi
    if [ "$INPUT_YN" = "y" ]; then
        read_path "请输入想将服务器哪个目录挂载到 Docker 容器内(不存在会自动创建)" "" true true "ZFILE_DATA_PATH"
        install_data_path="$INPUT_PATH"
        INSTALL_FINISH_EXTRA_TIPS="在 ZFile 添加本地存储类型的存储源时基路径填写 /data/file/ 对应宿主机的 $install_data_path 目录！"
    fi

    container_name=$(get_container_name "$INPUT_INSTALL_VERSION")
    install_image=$(get_image_name "$INPUT_INSTALL_VERSION" "$INPUT_DOCKER_IMAGE_MIRROR")

    local install_args=(docker run -d "--name=$container_name" --restart=always -p "$INPUT_PORT:8080"
        -v "$install_db_path/db/:/root/.zfile-v4/db/"
        -v "$install_db_path/logs/:/root/.zfile-v4/logs/"
        -v "$install_db_path/cache/:/root/.zfile-v4/cache/"
        -v "$install_db_path/tus/:/tmp/tus/"
        -v /var/run/docker.sock:/var/run/docker.sock:ro)
    if [ -n "$install_data_path" ]; then
        install_args+=(-v "$install_data_path/:/data/file/")
    fi
    install_args+=("$install_image")
    printf -v install_command '%q ' "${install_args[@]}"

    log_debug "安装命令: $install_command"
    log_info "将挂载 docker.sock 以显示容器详情，容器能够调用高权限 Docker API。"
    read_yn "是否确认安装 ZFile" "y"
    if [ "$INPUT_YN" = "y" ]; then
        "${install_args[@]}"
    else
        log_error "已取消安装"
        exit 1
    fi

    save_install_info \
        "install_type=$INPUT_INSTALL_TYPE" \
        "install_version=$INPUT_INSTALL_VERSION" \
        "install_db_path=$install_db_path" \
        "install_data_path=$install_data_path" \
        "install_port=$INPUT_PORT" \
        "install_image=$install_image" \
        "install_command=$install_command"
}

run_compose() {
    case "$DOCKER_COMPOSE_TYPE" in
        "docker compose") docker compose "$@" ;;
        "docker-compose") docker-compose "$@" ;;
        *) log_error "未安装 Docker Compose" >&2; return 1 ;;
    esac
}

record_existing_compose_install() {
    local compose_path=$1 ids id details name image repository selected="" selected_image version port
    ids=$(run_compose ps -q) || return 1
    for id in $ids; do
        details=$(docker inspect --format '{{.Name}}|{{.Config.Image}}' "$id") || return 1
        IFS='|' read -r name image <<< "$details"
        name=${name#/}
        repository=${image%%@*}
        repository=${repository##*/}
        repository=${repository%%:*}
        case "$name:$repository" in
            zfile:*|zfile-pro:*|*:zfile|*:zfile-pro)
                if [ -n "$selected" ]; then
                    log_error "Compose 项目包含多个 ZFile 容器，无法确定管理对象；请将要管理的实例放在独立 Compose 项目中。"
                    return 1
                fi
                selected=$name
                selected_image=$image
                version=2
                [ "$repository" != zfile ] || version=1
                ;;
        esac
    done
    if [ -z "$selected" ]; then
        log_error "Compose 已启动，但未找到 ZFile 容器，未保存安装记录。请检查容器名称或镜像名称是否为 zfile / zfile-pro。"
        return 1
    fi
    port=$(docker inspect --format '{{range (index .NetworkSettings.Ports "8080/tcp")}}{{println .HostPort}}{{end}}' "$selected") || return 1
    port=$(printf '%s\n' "$port" | awk 'NF {print; exit}')
    save_install_info \
        "install_type=3" \
        "install_version=$version" \
        "compose_path=$compose_path" \
        "container_name=$selected" \
        "install_port=$port" \
        "install_image=$selected_image"
    INPUT_PORT="${port:-Docker-Compose 文件中配置的}"
}

# YAML 单引号和 Compose 变量插值分别需要转义。
compose_path_literal() {
    printf '%s' "$1" | sed "s/'/''/g" | sed 's/[$]/$$/g'
}

install_docker_compose_zfile() {
    local container_name install_image compose_content compose_path install_data_path
    if ! command -v docker &>/dev/null; then
        log_error "未安装 Docker"
        exit 1
    fi

    container_name=$(get_container_name "$INPUT_INSTALL_VERSION")

    read_path "请输入 ZFile Docker-Compose 配置文件、日志、缓存和数据库所在目录，没有会自动创建" "$HOME_DIR/docker/$container_name/" true true "ZFILE_COMPOSE_PATH"
    compose_path="$INPUT_PATH"

    if [ -f "$compose_path/docker-compose.yml" ]; then
        read_yn "检测到目录 $compose_path 下已存在 docker-compose.yml 文件，是否直接使用该文件启动" "y"
        if [ "$INPUT_YN" = "y" ]; then
            INPUT_PORT='Docker-Compose 文件中配置的'
            cd "$compose_path" || exit
            run_compose up -d
            record_existing_compose_install "$compose_path"
            return
        fi
        read_yn "是否允许覆盖 $compose_path/docker-compose.yml 文件" "n"
        if [ "$INPUT_YN" = "n" ]; then
            log_error "请手动删除 $compose_path/docker-compose.yml 文件后重新执行安装！"
            exit 1
        fi
    fi

    read_docker_image_mirror
    install_image=$(get_image_name "$INPUT_INSTALL_VERSION" "$INPUT_DOCKER_IMAGE_MIRROR")

    read_port "请输入 ZFile 端口号" 8080
    if is_non_interactive; then
        [ -n "$ZFILE_DATA_PATH" ] && INPUT_YN="y" || INPUT_YN="n"
    else
        read_yn "是否需向 Docker 容器内挂载文件目录(如不配置，使用本地存储无法在Docker容器内读取到宿主机内的文件目录)" "n"
    fi
    if [ "$INPUT_YN" = "y" ]; then
        read_path "请输入想要挂载到 Docker 容器内的文件目录(填写宿主机内的目录，不存在会自动创建)" "" true true "ZFILE_DATA_PATH"
        install_data_path="$INPUT_PATH"
        INSTALL_FINISH_EXTRA_TIPS="在 ZFile 添加本地存储类型的存储源时基路径填写 /data/file/ 对应宿主机的 $install_data_path 目录！"
    fi

    local source
    for source in "$compose_path" "$install_data_path"; do
        if [[ "$source" == *:* || "$source" == *$'\n'* || "$source" == *$'\r'* ]]; then
            log_error "Compose 挂载目录不能包含冒号或换行"
            exit 1
        fi
    done
    compose_content="services:
    $container_name:
        image: $install_image
        container_name: $container_name
        restart: always
        ports:
        - '$INPUT_PORT:8080'
        volumes:
        - '$(compose_path_literal "$compose_path")/db/:/root/.zfile-v4/db/'
        - '$(compose_path_literal "$compose_path")/logs/:/root/.zfile-v4/logs/'
        - '$(compose_path_literal "$compose_path")/cache/:/root/.zfile-v4/cache/'
        - '$(compose_path_literal "$compose_path")/tus/:/tmp/tus/'
        - '/var/run/docker.sock:/var/run/docker.sock:ro'"
    if [ -n "$install_data_path" ]; then
        compose_content="$compose_content
        - '$(compose_path_literal "$install_data_path")/:/data/file/'"
    fi

    log_debug "将在 $compose_path 目录生成 Docker-Compose 配置文件来启动:"
    log_debug "$compose_content"
    log_info "将挂载 docker.sock 以显示容器详情，容器能够调用高权限 Docker API。"
    read_yn "是否确认安装 ZFile" "y"
    if [ "$INPUT_YN" = "y" ]; then
        echo "$compose_content" > "$compose_path/docker-compose.yml"
        cd "$compose_path" || exit
        run_compose up -d
    else
        log_error "已取消安装"
        exit 1
    fi

    save_install_info \
        "install_type=$INPUT_INSTALL_TYPE" \
        "install_version=$INPUT_INSTALL_VERSION" \
        "compose_path=$compose_path" \
        "install_data_path=$install_data_path" \
        "install_port=$INPUT_PORT" \
        "install_image=$install_image" \
        "compose_content=$compose_content"
}

# --------------- start / stop / restart ---------------
start() {
    local install_path install_port container_name
    if [ -z "$INSTALL_VERSION" ] || [ -z "$INSTALL_TYPE" ]; then
        log_error "未安装 ZFile，无法启动"
        return 0
    fi
    if [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
        log_error "ZFile 已经启动，请勿重复启动"
        return 0
    fi

    install_path=$(get_install_info "install_path")
    install_port=$(get_install_info "install_port")
    container_name=$(installed_container_name)

    case "$INSTALL_TYPE" in
        2|3) docker start "$container_name" ;;
        1|4|5)
            if [ -z "$install_path" ]; then
                log_error "安装路径未找到，请检查安装信息文件: $INSTALL_INFO_FILE"
                return 0
            fi
            if [ "$INSTALL_TYPE" = "1" ]; then
                resolve_local_service "$install_path"
            else
                LOCAL_SERVICE=""
            fi
            if [ -n "$LOCAL_SERVICE" ]; then
                local_service_action "$install_path" "$LOCAL_SERVICE" start
                verify_local_program "$install_path" "$LOCAL_SERVICE"
            else
                "$install_path/bin/start.sh"
            fi
            ;;
    esac

    ZFILE_RUNNING_STATUS="启动"
    log_info "ZFile 启动完成，访问 $install_port 端口即可访问，如无法访问请检查防火墙/安全组是否开放！"
}

# 询问后再执行：confirm_then <force?> <提示> <命令> [参数...]
confirm_then() {
    local force=$1 msg=$2
    shift 2
    if [ "$force" = true ]; then
        "$@"
        return
    fi
    read_yn "$msg" "y"
    [ "$INPUT_YN" = "y" ] && "$@"
}

kill_9_pid() {
    local pid=$1
    if [ -z "$pid" ] || ! [[ "$pid" =~ ^[0-9]+$ ]]; then
        log_warn "未找到有效进程 ID，跳过停止操作"
        return 0
    fi
    kill -9 "$pid" 2>/dev/null || true
    sleep 2
    if ps -p "$pid" >/dev/null 2>&1; then
        log_error "停止进程 id $pid 失败"
    else
        log_info "停止进程 id $pid 成功"
        ZFILE_RUNNING_STATUS="未启动"
    fi
}

stop_docker_container() {
    docker stop "$1"
    ZFILE_RUNNING_STATUS="未启动"
}

# 根据 version+type 返回 "<进程匹配模式>|<描述>"，仅适用于本地安装 1/4/5
get_local_install_meta() {
    case "$1:$2" in
        1:1) echo 'zfile/zfile --|直接安装的开源版' ;;
        1:4) echo 'ZfileApplication|直接安装(4.1.5及以前版本)的开源版' ;;
        2:1) echo 'zfile/zfile-pro --|直接安装的捐赠版' ;;
        2:5) echo 'zfile-launch|直接安装(4.1.6 Pro及以前版本)的捐赠版' ;;
    esac
}

installed_local_pids() {
    local install_path meta pattern pid
    install_path=$(get_install_info "install_path")
    if [ "$IS_SCRIPT_INSTALL" = true ] && [ "$INSTALL_TYPE" = "1" ]; then
        [ -z "$install_path" ] || local_install_pids "$install_path"
        return 0
    fi
    meta=$(get_local_install_meta "$INSTALL_VERSION" "$INSTALL_TYPE")
    pattern="${meta%%|*}"
    [ -n "$pattern" ] || return 0
    for pid in $(ps -ef | grep -F "$pattern" | grep -v grep | awk '{print $2}'); do
        if [ "$IS_SCRIPT_INSTALL" = false ]; then
            echo "$pid"
        elif [ -n "$install_path" ] && { [ "$(readlink -f "/proc/$pid/cwd")" = "$(readlink -m "$install_path")" ] \
            || tr '\0' '\n' < "/proc/$pid/cmdline" | grep -Fq -- "$install_path/"; }; then
            echo "$pid"
        fi
    done
}

stop() {
    local forceStop=${1:-false} pid container_name version_text meta desc
    if [ -z "$INSTALL_VERSION" ] || [ -z "$INSTALL_TYPE" ]; then
        log_error "未安装 ZFile，无法停止"
        return 0
    fi
    local install_path
    install_path=$(get_install_info "install_path")
    if [ "$INSTALL_TYPE" = "1" ] && [ -n "$install_path" ]; then
        resolve_local_service "$install_path"
        confirm_then "$forceStop" "是否确认停止 ZFile${LOCAL_SERVICE:+（系统服务 $LOCAL_SERVICE）}" \
            stop_local_install "$install_path" "$LOCAL_SERVICE"
        return
    fi
    if [ "$ZFILE_RUNNING_STATUS" != "启动" ]; then
        log_info "ZFile 未启动，无需停止"
        return 0
    fi

    container_name=$(installed_container_name)
    version_text="${INSTALL_VERSION_MAP[$INSTALL_VERSION]}"

    case "$INSTALL_TYPE" in
        2)
            confirm_then "$forceStop" \
                "是否确认停止 docker 安装的${version_text} ZFile, 容器名: $container_name" \
                stop_docker_container "$container_name"
            ;;
        3)
            confirm_then "$forceStop" \
                "是否确认停止 docker-compose 安装的${version_text} ZFile, 容器名: $container_name" \
                stop_docker_container "$container_name"
            ;;
        1|4|5)
            meta=$(get_local_install_meta "$INSTALL_VERSION" "$INSTALL_TYPE")
            desc="${meta##*|}"
            pid=$(installed_local_pids)
            confirm_then "$forceStop" \
                "是否确认停止${desc} ZFile，进程 id: ${pid}" \
                kill_9_pid "$pid"
            ;;
    esac
}

restart() {
    read_yn "是否确认重启 ZFile" "y"
    [ "$INPUT_YN" = "y" ] || return 0
    local install_path
    if [ "$INSTALL_TYPE" = 1 ]; then
        install_path=$(get_install_info install_path)
        resolve_local_service "$install_path" || return 1
        if [ "$LOCAL_MANAGER_SERVICE" = true ] && has_service_manager "$install_path"; then
            local_service_action "$install_path" "$LOCAL_SERVICE" restart || return 1
            verify_local_program "$install_path" "$LOCAL_SERVICE"
            return
        fi
    fi
    stop true
    start
}

# --------------- 卸载 ---------------
# 通过运行中的进程定位安装路径（仅本地安装类型 1/4/5 用于兜底）
detect_install_path_by_process() {
    local install_version=$1 install_type=$2 pattern
    case "$install_type" in
        1)
            [ "$install_version" = "1" ] && pattern='zfile/zfile --' || pattern='zfile/zfile-pro --'
            ps -ef | awk -v pat="$pattern" 'index($0, pat) && !/grep/ {print $2}' \
                | xargs -I{} ls -l "/proc/{}/exe" 2>/dev/null \
                | awk '{print $NF}' | xargs dirname 2>/dev/null | xargs dirname 2>/dev/null
            ;;
        4)
            ps -ef | grep 'ZfileApplication' | grep -v grep \
                | grep -o -- '-classpath [^:]*' | cut -d' ' -f2 \
                | xargs dirname 2>/dev/null | xargs dirname 2>/dev/null
            ;;
        5)
            ps -ef | grep 'zfile-launch' | grep -v grep | awk '{print $11}' \
                | awk -F'/' '{for(i=1;i<NF;i++) printf $i"/"}'
            ;;
    esac
}

uninstall() {
    local install_path container_name version_text install_method meta desc
    if [ -z "$INSTALL_VERSION" ] || [ -z "$INSTALL_TYPE" ]; then
        log_error "未安装 ZFile，无法卸载"
        return 0
    fi

    container_name=$(installed_container_name)
    version_text="${INSTALL_VERSION_MAP[$INSTALL_VERSION]}"

    case "$INSTALL_TYPE" in
        2|3)
            install_method="docker"
            [ "$INSTALL_TYPE" = "3" ] && install_method="docker-compose"
            read_yn "是否确认卸载 ${install_method} 安装的${version_text} ZFile, 容器名: $container_name" "y"
            if [ "$INPUT_YN" = "y" ]; then
                docker rm -f "$container_name"
                clear_install_info
            fi
            ;;
        1|4|5)
            meta=$(get_local_install_meta "$INSTALL_VERSION" "$INSTALL_TYPE")
            desc="${meta##*|}"
            read_yn "是否确认卸载${desc} ZFile" "y"
            [ "$INPUT_YN" = "y" ] || return 0

            install_path=$(get_install_info "install_path")
            if [ "$IS_SCRIPT_INSTALL" = false ] && [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
                install_path=$(detect_install_path_by_process "$INSTALL_VERSION" "$INSTALL_TYPE")
            fi
            if [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
                stop true
            fi

            if [ -z "$install_path" ]; then
                log_error "未找到安装目录，请手动删除程序目录"
                return 0
            fi

            read_yn "停止${desc} ZFile 完成，是否删除程序安装目录 $install_path 来完成卸载" "y"
            if [ "$INPUT_YN" = "y" ]; then
                rm -rf "$install_path"
                clear_install_info
            fi
            ;;
    esac
}

# 返回当前安装目录的 Native 进程；已被覆盖的可执行文件也必须先停止。
local_install_pids() {
    local install_path=$1 binary exe target
    binary=$(readlink -m "$install_path/zfile/$(get_container_name "$INSTALL_VERSION")")
    for exe in /proc/[0-9]*/exe; do
        target=$(readlink "$exe" 2>/dev/null) || continue
        if [ "${target% (deleted)}" = "$binary" ]; then
            target=${exe#/proc/}
            echo "${target%/exe}"
        fi
    done
}

process_service() {
    awk -F: '$1 == "0" || $2 == "name=systemd" {
        n=split($3, parts, "/"); for (i=n; i>0; i--) if (parts[i] ~ /\.service$/) {print parts[i]; exit}
    }' "/proc/$1/cgroup"
}

# 按安装目录确认服务归属，不能仅凭服务名停止其他实例。
resolve_local_service() {
    local install_path=$1 pid unit unit_id unit_type unit_user working_dir exec_start candidates candidate_path units properties key value binary
    local service_units=()
    LOCAL_SERVICE="" LOCAL_SERVICE_TYPE="" LOCAL_SERVICE_USER="" LOCAL_MANAGER_SERVICE=false MANAGER_NAME_TAKEN=false
    install_path=$(readlink -f "$install_path") || return 1
    command -v systemctl &>/dev/null || return 0
    [ -d /run/systemd/system ] || return 0
    units=$(systemctl list-unit-files --type=service --no-legend --no-pager) || return 1
    candidates=$(printf '%s\n' "$units" | awk 'NF {print $1}')
    for pid in $(local_install_pids "$install_path"); do
        unit=$(process_service "$pid") || return 1
        [ -z "$unit" ] || candidates+=$'\n'"$unit"
    done
    while IFS= read -r unit; do
        case "$unit" in ""|*@.service) continue ;; esac
        [ "$unit" != zfile.service ] || MANAGER_NAME_TAKEN=true
        service_units+=("$unit")
    done < <(printf '%s\n' "$candidates" | sort -u)
    [ "${#service_units[@]}" -gt 0 ] || return 0
    properties=$(systemctl show "${service_units[@]}" -p Id -p Type -p User -p WorkingDirectory -p ExecStart) || return 1
    binary="$install_path/zfile/$(get_container_name "$INSTALL_VERSION")"
    unit_id="" unit_type="" unit_user="" working_dir="" exec_start=""
    while IFS='=' read -r key value; do
        case "$key" in
            Id) unit_id="$value" ;;
            Type) unit_type="$value" ;;
            User) unit_user="$value" ;;
            WorkingDirectory) working_dir="$value" ;;
            ExecStart) exec_start="$value" ;;
        esac
        [ -z "$key" ] || continue
        candidate_path=""
        if [ -n "$working_dir" ]; then
            candidate_path=$(readlink -m "$working_dir") || return 1
        fi
        if [ "$candidate_path" = "$install_path" ] \
           || [[ "$exec_start" == *"path=$install_path/bin/start.sh ;"* ]] \
           || [[ "$exec_start" == *"path=$binary ;"* ]]; then
            if [ -z "$unit_id" ]; then
                log_error "安装目录 $install_path 对应服务缺少 Id，请检查 systemctl show 输出。" >&2
                return 1
            fi
            if [ -n "$LOCAL_SERVICE" ] && [ "$LOCAL_SERVICE" != "$unit_id" ]; then
                log_error "安装目录 $install_path 同时对应多个服务：$LOCAL_SERVICE、$unit_id，请先确认服务配置。" >&2
                return 1
            fi
            LOCAL_SERVICE="$unit_id"
            LOCAL_SERVICE_TYPE="$unit_type"
            LOCAL_SERVICE_USER="$unit_user"
            if [ "$unit_id" = zfile.service ] && [ "$unit_type" = simple ] && [[ "$exec_start" == *"path=$binary ;"* ]]; then
                LOCAL_MANAGER_SERVICE=true
            fi
        fi
        unit_id="" unit_type="" unit_user="" working_dir="" exec_start=""
    done <<< "$properties"$'\n'
}

stop_local_install() {
    local install_path=$1 service=$2 pid pids deadline
    if [ -n "$service" ]; then
        log_info "正在停止系统服务 $service..."
        local_service_action "$install_path" "$service" stop || return 1
    fi
    pids=$(local_install_pids "$install_path") || return 1
    for pid in $pids; do
        log_info "正在停止 ZFile，进程 id: $pid"
        kill -TERM "$pid" || return 1
    done
    deadline=$((SECONDS + 35))
    while true; do
        pids=$(local_install_pids "$install_path") || return 1
        [ -n "$pids" ] || break
        if [ "$SECONDS" -ge "$deadline" ]; then
            log_error "ZFile 进程未停止（PID: $pids），已中止操作。"
            return 1
        fi
        sleep 0.2
    done
    ZFILE_RUNNING_STATUS="未启动"
}

verify_local_program() {
    local install_path=$1 service=$2 pid pids binary deadline port
    binary="$install_path/zfile/$(get_container_name "$INSTALL_VERSION")"
    port=$(get_install_info "install_port")
    deadline=$((SECONDS + 30))
    while true; do
        pids=$(local_install_pids "$install_path") || return 1
        for pid in $pids; do
            # 同一路径可能仍运行被替换前的 inode；比较实际文件，不能只比较路径文本。
            if [ ! "/proc/$pid/exe" -ef "$binary" ]; then
                log_error "PID $pid 仍在运行替换前的程序，更新未完成。"
                return 1
            fi
        done
        if [ -n "$pids" ] && { [ -z "$port" ] || check_port_in_use "$port"; }; then
            if [ -z "$service" ] || systemctl is-active --quiet "$service"; then
                log_info "已确认运行进程使用当前程序文件（PID: $pids）"
                return 0
            fi
        fi
        if [ "$SECONDS" -ge "$deadline" ]; then
            log_error "未检测到程序就绪，请检查启动日志和监听端口。"
            return 1
        fi
        sleep 0.2
    done
}

update_local_install() (
    set -e
    local install_path=$1 url=$2 file_name=$3 work_dir backup_path="" service entry binary
    install_path=$(readlink -f "$install_path")
    work_dir=$(mktemp -d)
    trap 'result=$?; rm -rf -- "$work_dir"; if [ "$result" -ne 0 ]; then
        log_error "更新未完成。${backup_path:+程序备份目录: $backup_path} 请检查以上错误后再操作。"
    fi; exit "$result"' EXIT

    # 下载和解压失败时保持当前服务运行，停服后只执行本地文件切换。
    download_file "$url" "$work_dir/$file_name"
    mkdir "$work_dir/package"
    tar -zxf "$work_dir/$file_name" -C "$work_dir/package"
    binary="zfile/$(get_container_name "$INSTALL_VERSION")"
    if [ ! -f "$work_dir/package/$binary" ] || [ ! -f "$work_dir/package/bin/start.sh" ]; then
        log_error "更新包缺少主程序或启动脚本，未停止当前服务。"
        exit 1
    fi

    resolve_local_service "$install_path"
    service="$LOCAL_SERVICE"
    if [ "$INSTALL_TYPE" = "1" ] || [ -n "$service" ]; then
        stop_local_install "$install_path" "$service"
    else
        # 旧 Java 安装包使用原安装目录提供的停止入口。
        "$install_path/bin/stop.sh"
    fi

    mkdir -p "$install_path/backup"
    backup_path=$(mktemp -d "$install_path/backup/$(date +%Y-%m-%d_%H-%M-%S).XXXXXX")
    shopt -s dotglob nullglob
    for entry in "$install_path"/*; do
        [ "$entry" = "$install_path/backup" ] && continue
        cp -a -- "$entry" "$backup_path/"
    done
    cp -a -- "$work_dir/package/." "$install_path/"
    cp -p -- "$backup_path/application.properties" "$install_path/application.properties"
    chmod +x "$install_path"/bin/*.sh
    if [ -n "$service" ]; then
        log_info "正在启动系统服务 $service..."
        local_service_action "$install_path" "$service" start
    else
        "$install_path/bin/start.sh"
    fi
    verify_local_program "$install_path" "$service"
    if [ "$INSTALL_TYPE" = "4" ] || [ "$INSTALL_TYPE" = "5" ]; then
        sed -i 's/^install_type=.*/install_type=1/' "$INSTALL_INFO_FILE"
    fi
    log_info "更新完成，程序备份目录为 $backup_path"
)

# --------------- 更新 ---------------
release_version() (
    local tmp_file remote_version channel
    tmp_file=$(mktemp) || exit 1
    trap 'rm -f -- "$tmp_file"' EXIT
    fetch_text "$PROGRAM_RELEASE_URL" "$tmp_file" 10 || exit 1
    remote_version=$(sed -n 's/^latestVersion=//p' "$tmp_file" | tr -d '\r')
    channel=$(sed -n 's/^releaseChannel=//p' "$tmp_file" | tr -d '\r')
    if [ "$channel" != stable ] \
        || ! [[ "$remote_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo "正式版信息缺少有效的 stable 版本号：$PROGRAM_RELEASE_URL" >&2
        exit 1
    fi
    printf '%s\n' "$remote_version"
)

check_program_update() {
    local install_path=$1 latest current base pid pids binary
    local binaries=()
    PROGRAM_UPDATE_NEEDED=false
    log_info "正在检测 ZFile 程序新版本..."
    latest=$(release_version) || { log_error "读取正式版信息失败，已中止更新，现有程序保持运行。"; return 1; }
    pids=$(local_install_pids "$install_path") || return 1
    if [ -n "$pids" ]; then
        for pid in $pids; do binaries+=("/proc/$pid/exe"); done
    else
        binaries+=("$install_path/zfile/$(get_container_name "$INSTALL_VERSION")")
    fi
    for binary in "${binaries[@]}"; do
        current=$(timeout 5 "$binary" --version) || {
            log_error "无法读取程序版本：$binary --version，已中止更新。"
            return 1
        }
        if ! [[ "$current" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$ ]]; then
            log_error "程序返回了无效版本号：$current（$binary），已中止更新。"
            return 1
        fi
        log_info "当前程序版本：$current，正式版本：$latest"
        base=${current%%[-+]*}
        if version_is_newer "$base" "$latest"; then
            log_info "当前程序版本高于正式版本，跳过更新。"
            PROGRAM_UPDATE_NEEDED=false
            return 0
        fi
        if version_is_newer "$latest" "$base" || [[ "$current" == "$base-"* ]]; then
            PROGRAM_UPDATE_NEEDED=true
        fi
    done
    if [ "$PROGRAM_UPDATE_NEEDED" = false ]; then
        log_info "当前程序已是最新版本，无需下载或重启。"
    fi
}

update() {
    local install_path url file_name container_name update_confirmed=false

    if [ -z "$INSTALL_VERSION" ] || [ -z "$INSTALL_TYPE" ]; then
        log_error "未安装 ZFile，无法更新"
        return 0
    fi

    container_name=$(installed_container_name)

    # docker / compose 类型：使用 watchtower 更新
    if [ "$INSTALL_TYPE" = "2" ] || [ "$INSTALL_TYPE" = "3" ]; then
        read_yn "是否确认更新 ZFile，容器名: $container_name" "y"
        log_debug "将使用 watchtower 更新容器，请确保机器与 Docker Hub 之间网络通畅。"
        if [ "$INPUT_YN" = "y" ]; then
            docker run --rm \
                -v /var/run/docker.sock:/var/run/docker.sock \
                containrrr/watchtower \
                --run-once --cleanup \
                "$container_name"
            log_info "更新 Docker 运行的 ZFile 完成！"
        fi
        return 0
    fi

    if [ "$IS_SCRIPT_INSTALL" != true ] || [ -z "$(get_install_info "install_path")" ]; then
        log_error "安装记录缺少安装目录，无法更新。请检查 $INSTALL_INFO_FILE；保留现有程序和数据，不要删除安装目录。"
        return 1
    fi

    install_path=$(get_install_info "install_path")
    url=$(get_download_url "$INSTALL_VERSION")
    file_name=$(get_download_file_name "$INSTALL_VERSION")

    if [ ! -d "$install_path" ]; then
        log_error "安装路径 $install_path 不存在，可能是安装目录被删除了，无法进行更新！"
        return 0
    fi
    if [ ! -f "$install_path/application.properties" ]; then
        log_error "安装目录 $install_path 下不存在 application.properties 文件，无法进行更新！"
        return 0
    fi

    if [ "$INSTALL_TYPE" = "1" ] && [ "$INSTALL_VERSION" = "2" ]; then
        # version.sh 与 Native 版本查询入口同时引入，旧包的 --version 会启动主服务。
        if [ -f "$install_path/bin/version.sh" ]; then
            check_program_update "$install_path" || return 1
            [ "$PROGRAM_UPDATE_NEEDED" = true ] || return 0
        else
            log_warn "当前安装包未提供版本查询入口，无法自动比较程序版本。"
            read_yn "是否仍然下载正式版并更新 ZFile（下载完成后会停止旧程序并启动新版）" "n"
            [ "$INPUT_YN" = "y" ] || { log_info "已取消更新"; return 0; }
            update_confirmed=true
        fi
    else
        log_info "旧版安装方式不支持程序版本查询，将按原流程更新。"
    fi

    log_debug "更新会从 $url 下载更新包到 $install_path 目录，其他配置将沿用之前版本"
    if [ "$update_confirmed" = false ]; then
        read_yn "将更新${INSTALL_VERSION_MAP[$INSTALL_VERSION]} ZFile，下载完成后停止旧程序并启动新版本，是否继续" "y"
        if [ "$INPUT_YN" = "n" ]; then
            log_info "已取消更新"
            return 0
        fi
    fi

    update_local_install "$install_path" "$url" "$file_name"
}

# --------------- self update ---------------
fetch_text() {
    local url=$1 target=$2 timeout=$3
    if command -v curl &>/dev/null; then
        curl -fsSL --connect-timeout 2 --max-time "$timeout" "$url" -o "$target"
    elif command -v wget &>/dev/null; then
        wget -q --timeout="$timeout" --tries=1 -O "$target" "$url"
    else
        echo "未安装 curl 或 wget" >&2
        return 1
    fi
}

script_version() {
    sed -nE 's/^VERSION="([0-9]+\.[0-9]+\.[0-9]+)"\r?$/\1/p' "$1" | head -1
}

version_is_newer() {
    [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -1)" = "$1" ]
}

check_script_update() (
    local tmp_file remote_version="" checked_at now cache="$HOME_DIR/.zfile-script/script-update-check"
    now=$(date +%s)
    if [ -f "$cache" ]; then
        IFS=' ' read -r checked_at remote_version < "$cache" || true
        if [[ "$checked_at" =~ ^[0-9]{1,12}$ ]] && [ "$now" -ge "$checked_at" ] \
            && [ "$((now - checked_at))" -lt 600 ]; then
            if [[ "$remote_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && version_is_newer "$remote_version" "$VERSION"; then
                printf '%s\n' "$remote_version"
            fi
            exit 0
        fi
    fi
    tmp_file=$(mktemp "$cache.XXXXXX" 2>>"$LOG_FILE") || exit 0
    trap 'rm -f -- "$tmp_file"' EXIT
    remote_version=""
    if fetch_text "$SCRIPT_UPDATE_URL" "$tmp_file" 3 2>>"$LOG_FILE"; then
        remote_version=$(script_version "$tmp_file")
        [ -n "$remote_version" ] || log_debug "脚本更新响应缺少有效版本号。" false
    else
        log_debug "启动时检查脚本更新失败，可通过 self_update 手动重试。" false
    fi
    # 失败也记录本次尝试时间，避免网络异常时每次进入菜单都等待超时。
    printf '%s %s\n' "$now" "$remote_version" > "$tmp_file"
    mv -f "$tmp_file" "$cache" || exit 0
    if [ -n "$remote_version" ] && version_is_newer "$remote_version" "$VERSION"; then
        printf '%s\n' "$remote_version"
    fi
    exit 0
)

self_update() {
    local tmp_file remote_version
    tmp_file=$(mktemp /tmp/script.XXXXXX)
    log_info "检查更新..."
    if fetch_text "$SCRIPT_UPDATE_URL" "$tmp_file" 30; then
        remote_version=$(script_version "$tmp_file")
        if [ -z "$remote_version" ] || ! bash -n "$tmp_file"; then
            log_error "下载内容不是有效的安装脚本，保留当前脚本。"
            rm -f "$tmp_file"
            return 1
        fi
        if version_is_newer "$VERSION" "$remote_version"; then
            log_info "当前脚本 v$VERSION 高于已发布版本 v$remote_version。"
            rm -f "$tmp_file"
            return 0
        fi
        if ! cmp -s "$SCRIPT_PATH" "$tmp_file"; then
            log_debug "发现新版本，更新中..."
            mv "$tmp_file" "$SCRIPT_PATH"
            chmod +x "$SCRIPT_PATH"
            if [ "${1:-}" = --from-menu ]; then
                log_info "脚本已更新至 v$remote_version。"
                return 10
            fi
            log_info "更新完成，按回车键重启脚本..."
            read -r
            exec "$SCRIPT_PATH"
            exit 0
        else
            log_info "当前已是最新版本。"
            rm -f "$tmp_file"
        fi
    else
        log_error "无法从 $SCRIPT_UPDATE_URL 下载新版本，请检查网络连接。"
        rm -f "$tmp_file"
        return 1
    fi
}

# --------------- status ---------------
cmd_status() {
    show_header true
}

show_runtime_details() {
    local container_name install_path db_path data_path
    container_name=$(installed_container_name)
    install_path=$(get_install_info "install_path")
    db_path=$(get_install_info "install_db_path")
    data_path=$(get_install_info "install_data_path")

    case "$INSTALL_TYPE" in
        2|3)
            local cid image started status
            cid=$(docker inspect --format '{{.Id}}' "$container_name") || return 1
            image=$(docker inspect --format '{{.Config.Image}}' "$container_name") || return 1
            started=$(docker inspect --format '{{.State.StartedAt}}' "$container_name") || return 1
            status=$(docker inspect --format '{{.State.Status}}' "$container_name") || return 1
            print_kv_cn "容器名称" "$container_name"
            [ -n "$cid" ]     && print_kv_cn "容器 ID" "$cid"
            [ -n "$image" ]   && print_kv_cn "镜像" "$image"
            [ -n "$status" ]  && print_kv_cn "容器状态" "$status"
            [ -n "$started" ] && print_kv_cn "启动时间" "$started"
            ;;
        1|4|5)
            local pid
            pid=$(installed_local_pids) || return 1
            [ -n "$pid" ] && print_kv_cn "进程 ID" "$pid"
            ;;
    esac

    [ -n "$db_path" ]   && print_kv_cn "数据目录" "$db_path"
    [ -n "$data_path" ] && print_kv_cn "挂载目录" "$data_path"

    if [ "$INSTALL_TYPE" = "1" ] && [ -n "$install_path" ]; then
        resolve_local_service "$install_path" || return 1
        if [ -n "$LOCAL_SERVICE" ]; then
            local active enabled
            active=$(systemctl is-active "$LOCAL_SERVICE") || { [ "$?" -eq 3 ] || return 1; }
            enabled=$(systemctl is-enabled "$LOCAL_SERVICE") || { [ "$?" -eq 1 ] || return 1; }
            MENU_SERVICE_ACTIVE=$active
            print_kv_cn "systemd 服务" "$LOCAL_SERVICE (active=$active, enabled=$enabled)"
            local process_id managed=true
            for process_id in $pid; do
                [ "$(process_service "$process_id")" = "$LOCAL_SERVICE" ] || managed=false
            done
            if [ -n "$pid" ] && [ "$managed" = false ]; then
                MENU_HAS_INDEPENDENT_PROCESS=true
                print_kv_cn "运行归属" "存在独立运行的进程，未由 $LOCAL_SERVICE 管理"
            fi
        fi
    fi

    return 0
}

# --------------- logs ---------------
# 返回直接安装方式的日志目录
get_local_log_dir() {
    local db_path install_path config value log_path="" home="$HOME_DIR" pid arg
    install_path=$(get_install_info "install_path")
    db_path=$(get_install_info "install_db_path")
    [ -z "$db_path" ] && db_path="$HOME_DIR/.zfile-v4"
    if [ -n "$install_path" ]; then
        for config in "$install_path/application.properties" "$install_path/.zfile-service.properties"; do
            [ -f "$config" ] || continue
            value=$(awk '
                /^[[:space:]]*zfile\.log\.path[[:space:]]*=/ {
                    sub(/^[^=]*=[[:space:]]*/, ""); sub(/[[:space:]]*$/, ""); value=$0
                }
                END {print value}' "$config") || return 1
            [ -z "$value" ] || log_path=$value
        done
        for pid in $(installed_local_pids); do
            while IFS= read -r -d '' arg; do
                case "$arg" in --zfile.log.path=*|-Dzfile.log.path=*) log_path=${arg#*=} ;; esac
            done < "/proc/$pid/cmdline"
        done
    fi
    if [ -z "$log_path" ]; then
        printf '%s/logs\n' "$db_path"
        return
    fi
    if [ -n "$LOCAL_SERVICE" ]; then
        home=$(getent passwd "${LOCAL_SERVICE_USER:-root}" | cut -d: -f6)
        if [ -z "$home" ]; then
            log_error "无法确定服务运行用户 ${LOCAL_SERVICE_USER:-root} 的主目录。" >&2
            return 1
        fi
    fi
    log_path=${log_path//'${user.home}'/$home}
    if [[ "$log_path" == *'${'* ]]; then
        log_error "无法解析日志目录中的配置变量: $log_path" >&2
        return 1
    fi
    [[ "$log_path" = /* ]] || log_path="$install_path/$log_path"
    printf '%s\n' "$log_path"
}

cmd_logs() (
    local follow=false lines=100
    while [ $# -gt 0 ]; do
        case "$1" in
            -f|--follow) follow=true ;;
            -n)          shift; lines="${1:-100}" ;;
            -n*)         lines="${1#-n}" ;;
            -h|--help)
                echo "用法: $0 logs [-f] [-n N]"
                echo "  -f, --follow  跟随日志输出"
                echo "  -n N          显示最后 N 行 (默认 100)"
                return 0
                ;;
            *) log_warn "忽略未知参数: $1" ;;
        esac
        shift
    done

    if [ -z "$INSTALL_VERSION" ]; then
        log_error "未安装 ZFile，无日志可查看"
        return 1
    fi

    local container_name log_dir log_file install_path footer=""
    trap '[ -z "$footer" ] || printf "\n%s\n" "$footer"' EXIT
    container_name=$(installed_container_name)
    install_path=$(get_install_info "install_path")
    if [ "$INSTALL_TYPE" = "1" ] && [ -n "$install_path" ]; then
        resolve_local_service "$install_path"
        if [ -n "$LOCAL_SERVICE" ] && [ "$LOCAL_SERVICE_TYPE" != forking ]; then
            local journal_args=(--unit "$LOCAL_SERVICE" --lines "$lines" --no-pager)
            [ "$follow" = false ] || journal_args+=(--follow)
            footer="日志来源: systemd journal（$LOCAL_SERVICE）"
            journalctl "${journal_args[@]}"
            return
        fi
    fi

    case "$INSTALL_TYPE" in
        2|3)
            footer="日志来源: Docker 容器 $container_name"
            if [ "$follow" = true ]; then
                docker logs -f --tail "$lines" "$container_name"
            else
                docker logs --tail "$lines" "$container_name"
            fi
            ;;
        1|4|5)
            log_dir=$(get_local_log_dir)
            log_file="$log_dir/zfile.log"
            if [ ! -f "$log_file" ]; then
                log_error "未找到日志文件，预期路径: $log_file"
                return 1
            fi
            footer="日志文件: $log_file"
            if [ "$follow" = true ]; then
                tail -n "$lines" -f "$log_file"
            else
                tail -n "$lines" "$log_file"
            fi
            ;;
    esac
)

# --------------- reset-admin ---------------
cmd_reset_admin() {
    if [ -z "$INSTALL_VERSION" ] || [ -z "$INSTALL_TYPE" ]; then
        log_error "未检测到已安装的 ZFile，无法重置管理员登录信息"
        return 1
    fi
    if [ "$ZFILE_RUNNING_STATUS" != "启动" ]; then
        log_error "reset-admin 需要 ZFile 主服务正在运行，请先启动服务"
        return 1
    fi

    local container_name install_path binary wrapper
    container_name=$(installed_container_name)
    install_path=$(get_install_info "install_path")

    case "$INSTALL_TYPE" in
        2|3)
            [ "$INSTALL_VERSION" = "1" ] && binary="/root/zfile" || binary="/root/zfile-pro"
            docker exec "$container_name" "$binary" reset-admin "$@"
            ;;
        1)
            if [ -z "$install_path" ]; then
                log_error "未找到安装目录，请检查安装信息文件: $INSTALL_INFO_FILE"
                return 1
            fi
            wrapper="$install_path/bin/reset-admin.sh"
            if [ "$INSTALL_VERSION" = "2" ] && [ -x "$wrapper" ]; then
                "$wrapper" "$@"
                return $?
            fi
            [ "$INSTALL_VERSION" = "1" ] && binary="$install_path/zfile/zfile" || binary="$install_path/zfile/zfile-pro"
            if [ ! -x "$binary" ]; then
                log_error "未找到 reset-admin 可执行文件: $binary"
                return 1
            fi
            "$binary" reset-admin "$@"
            ;;
        4|5)
            log_error "当前旧版安装包不支持 reset-admin，请升级后使用"
            return 1
            ;;
    esac
}

# --------------- doctor ---------------
DOCTOR_PASS=0
DOCTOR_WARN=0
DOCTOR_FAIL=0

doctor_check() {
    local result=$1 msg=$2 hint=${3:-}
    case "$result" in
        OK)
            printf "  %b[ OK ]%b  %s\n" "${GREEN}" "${RESET}" "$msg"
            DOCTOR_PASS=$((DOCTOR_PASS + 1))
            ;;
        WARN)
            printf "  %b[WARN]%b  %s\n" "${YELLOW}" "${RESET}" "$msg"
            DOCTOR_WARN=$((DOCTOR_WARN + 1))
            if [ -n "$hint" ]; then
                printf "          %b%s%b\n" "${DIM}" "$hint" "${RESET}"
            fi
            ;;
        FAIL)
            printf "  %b[FAIL]%b  %s\n" "${RED}" "${RESET}" "$msg"
            DOCTOR_FAIL=$((DOCTOR_FAIL + 1))
            if [ -n "$hint" ]; then
                printf "          %b%s%b\n" "${DIM}" "$hint" "${RESET}"
            fi
            ;;
    esac
    return 0
}

doctor_summary() {
    echo
    print_divider
    printf "  诊断结果: %b%d 通过%b  %b%d 警告%b  %b%d 失败%b\n" \
        "${GREEN}"  "$DOCTOR_PASS" "${RESET}" \
        "${YELLOW}" "$DOCTOR_WARN" "${RESET}" \
        "${RED}"    "$DOCTOR_FAIL" "${RESET}"
    print_divider
    [ "$DOCTOR_FAIL" -gt 0 ] && return 1
    return 0
}

cmd_doctor() {
    DOCTOR_PASS=0
    DOCTOR_WARN=0
    DOCTOR_FAIL=0

    print_section "ZFile 诊断"

    if [ -z "$INSTALL_VERSION" ]; then
        doctor_check FAIL "ZFile 未安装" "运行 $0 install 进行安装"
        doctor_summary
        return $?
    fi
    doctor_check OK "ZFile 已安装：${INSTALL_VERSION_MAP[$INSTALL_VERSION]:+${INSTALL_VERSION_MAP[$INSTALL_VERSION]} / }${INSTALL_TYPE_MAP[$INSTALL_TYPE]}"

    if [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
        doctor_check OK "ZFile 服务运行中"
    else
        doctor_check FAIL "ZFile 服务未启动" "运行 $0 start 启动"
    fi

    if [ "$INSTALL_TYPE" = "2" ] || [ "$INSTALL_TYPE" = "3" ]; then
        if command -v docker &>/dev/null; then
            doctor_check OK "Docker 可用 ($(docker -v 2>/dev/null | awk '{print $3}' | tr -d ,))"
            local cn restart_count
            cn=$(installed_container_name)
            restart_count=$(docker inspect --format '{{.RestartCount}}' "$cn" 2>/dev/null)
            if [ "${restart_count:-0}" -gt 5 ]; then
                doctor_check WARN "容器 $cn 重启次数过多 ($restart_count 次)" "运行 $0 logs 查看异常"
            fi
        else
            doctor_check FAIL "Docker 不可用" "请检查 Docker 是否启动"
        fi
    fi

    local install_port
    install_port=$(get_install_info "install_port")
    if [ -n "$install_port" ] && [[ "$install_port" =~ ^[0-9]+$ ]]; then
        if check_port_in_use "$install_port"; then
            if command -v curl &>/dev/null && curl -fsS --max-time 3 "http://127.0.0.1:$install_port" >/dev/null 2>&1; then
                doctor_check OK "端口 $install_port HTTP 响应正常"
            else
                doctor_check WARN "端口 $install_port 监听中但 HTTP 无响应" "服务可能正在启动，稍候重试"
            fi
        else
            doctor_check FAIL "端口 $install_port 未被监听" "运行 $0 start 启动服务"
        fi
    fi

    local install_path avail_kb avail_mb
    install_path=$(get_install_info "install_path")
    [ -z "$install_path" ] && install_path="$HOME_DIR"
    avail_kb=$(df -P "$install_path" 2>/dev/null | tail -1 | awk '{print $4}')
    if [ -n "$avail_kb" ]; then
        avail_mb=$((avail_kb / 1024))
        if [ "$avail_mb" -lt 200 ]; then
            doctor_check FAIL "磁盘空间不足 (剩 ${avail_mb}MB)" "请清理 $install_path 所在分区"
        elif [ "$avail_mb" -lt 1024 ]; then
            doctor_check WARN "磁盘空间偏低 (剩 ${avail_mb}MB)"
        else
            doctor_check OK "磁盘空间充足 (剩 ${avail_mb}MB)"
        fi
    fi

    if [ "$INSTALL_TYPE" = "1" ] || [ "$INSTALL_TYPE" = "4" ] || [ "$INSTALL_TYPE" = "5" ]; then
        if [ -n "$install_path" ] && [ -f "$install_path/application.properties" ]; then
            doctor_check OK "配置文件存在"
        else
            doctor_check FAIL "配置文件缺失: $install_path/application.properties"
        fi
    fi

    if command -v firewall-cmd &>/dev/null && firewall-cmd --state &>/dev/null; then
        if [ -n "$install_port" ] && firewall-cmd --query-port="$install_port/tcp" &>/dev/null; then
            doctor_check OK "firewalld 已放行端口 $install_port"
        elif [ -n "$install_port" ]; then
            doctor_check WARN "firewalld 未放行端口 $install_port" \
                "firewall-cmd --add-port=$install_port/tcp --permanent && firewall-cmd --reload"
        fi
    fi

    if command -v ufw &>/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
        if [ -n "$install_port" ] && ufw status 2>/dev/null | grep -q "$install_port"; then
            doctor_check OK "ufw 已放行端口 $install_port"
        elif [ -n "$install_port" ]; then
            doctor_check WARN "ufw 未放行端口 $install_port" "ufw allow $install_port/tcp"
        fi
    fi

    doctor_summary
    return $?
}

# --------------- 系统服务 ---------------
has_service_manager() {
    [ "$INSTALL_TYPE" = 1 ] && [ -n "$1" ] && [ -x "$1/bin/zfile-manager" ]
}

# 已有脚本服务和自定义服务继续按实际 unit 名称管理，不能再创建第二个服务。
local_service_action() {
    local install_path=$1 service=$2 action=$3
    if [ "$LOCAL_MANAGER_SERVICE" = true ] && has_service_manager "$install_path"; then
        $(service_sudo) "$install_path/bin/zfile-manager" service "$action"
    else
        $(service_sudo) systemctl "$action" "$service"
    fi
}

manager_service() {
    local install_path=$1 action=$2 manager="$1/bin/zfile-manager"
    if [ "$MANAGER_NAME_TAKEN" = true ] && [ "$LOCAL_MANAGER_SERVICE" != true ]; then
        log_error "已有其他安装使用 zfile.service，请先核对服务所属目录。"
        return 1
    fi
    case "$action" in
        install)
            log_info "将通过 $manager 注册系统服务 zfile 并启用开机自启，Linux 服务默认以 root 运行。"
            read_yn "是否确认注册并启动" "y"
            [ "$INPUT_YN" = y ] || return 0
            if [ -z "$LOCAL_SERVICE" ] && [ "$ZFILE_RUNNING_STATUS" = 启动 ]; then
                stop_local_install "$install_path" "" || return 1
            fi
            $(service_sudo) "$manager" service install --auto || return 1
            $(service_sudo) "$manager" service start ;;
        uninstall|remove)
            read_yn "是否确认卸载 ZFile 系统服务" "y"
            [ "$INPUT_YN" = y ] || return 0
            $(service_sudo) "$manager" service uninstall ;;
        status|start|stop|restart)
            $(service_sudo) "$manager" service "$action" ;;
        *) log_error "未知 service 操作: $action（支持 install/uninstall/status/start/stop/restart）"; return 1 ;;
    esac
}

# 未包含管理器的旧安装包保留原来的 systemd 操作。
service_check_supported() {
    case "$INSTALL_TYPE" in
        1|4|5) ;;
        "")
            log_error "尚未安装 ZFile，请先运行 install"
            return 1
            ;;
        *)
            log_error "systemd service 仅支持直接安装方式（当前: ${INSTALL_TYPE_MAP[$INSTALL_TYPE]:-未知}）"
            return 1
            ;;
    esac
    if ! command -v systemctl &>/dev/null; then
        log_error "未检测到 systemctl，当前系统不支持 systemd"
        return 1
    fi
    return 0
}

service_name() {
    local install_path
    install_path=$(get_install_info "install_path")
    if [ -n "$install_path" ]; then
        resolve_local_service "$install_path" || return 1
        if [ -n "$LOCAL_SERVICE" ]; then
            echo "${LOCAL_SERVICE%.service}"
            return 0
        fi
    fi
    get_container_name "$INSTALL_VERSION"
}
service_sudo()      { [ "$EUID" -eq 0 ] && echo "" || echo "sudo"; }

service_install() {
    service_check_supported || return 1

    local install_path sn sf sudo_cmd current_user content
    install_path=$(get_install_info "install_path")
    if [ -z "$install_path" ] || [ ! -d "$install_path" ]; then
        log_error "未找到安装目录"
        return 1
    fi

    resolve_local_service "$install_path"
    if [ -n "$LOCAL_SERVICE" ]; then
        log_info "当前安装目录已由 $LOCAL_SERVICE 管理，可使用 service start/stop/restart/status。"
        return 0
    fi
    sn=$(get_container_name "$INSTALL_VERSION")
    sf="/etc/systemd/system/$sn.service"
    sudo_cmd=$(service_sudo)
    current_user=$(whoami)

    log_info "将创建 systemd service: $sf"
    log_debug "  服务名:   $sn"
    log_debug "  运行用户: $current_user"
    log_debug "  工作目录: $install_path"
    [ -n "$sudo_cmd" ] && log_debug "  注意: 创建 service 需 sudo 权限"

    read_yn "是否确认创建" "y"
    [ "$INPUT_YN" = "y" ] || return 0

    if [ "$ZFILE_RUNNING_STATUS" = "启动" ]; then
        log_info "正在停止当前运行的 ZFile，由 systemd 接管..."
        stop true
    fi

    content="[Unit]
Description=ZFile File Manager ($sn)
After=network.target

[Service]
Type=forking
User=$current_user
WorkingDirectory=$install_path
ExecStart=$install_path/bin/start.sh
ExecStop=$install_path/bin/stop.sh
SuccessExitStatus=143
Restart=on-failure
RestartSec=10
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
"
    echo "$content" | $sudo_cmd tee "$sf" >/dev/null
    $sudo_cmd systemctl daemon-reload
    $sudo_cmd systemctl enable "$sn"
    $sudo_cmd systemctl start "$sn"

    sleep 2
    if $sudo_cmd systemctl is-active --quiet "$sn"; then
        log_info "service $sn 安装并启动成功"
        log_info "管理命令: systemctl {start|stop|restart|status} $sn"
    else
        log_error "service $sn 启动失败，请运行 systemctl status $sn 查看"
        return 1
    fi
}

service_uninstall() {
    service_check_supported || return 1
    local sn sf sudo_cmd
    sn=$(service_name)
    sf="/etc/systemd/system/$sn.service"
    sudo_cmd=$(service_sudo)

    if [ ! -f "$sf" ]; then
        log_warn "service 文件不存在: $sf"
        return 0
    fi
    read_yn "是否确认卸载 systemd service: $sn" "y"
    [ "$INPUT_YN" = "y" ] || return 0

    $sudo_cmd systemctl stop "$sn"    2>/dev/null || true
    $sudo_cmd systemctl disable "$sn" 2>/dev/null || true
    $sudo_cmd rm -f "$sf"
    $sudo_cmd systemctl daemon-reload
    log_info "service $sn 已卸载"
}

service_status() {
    service_check_supported || return 1
    local sn
    sn=$(service_name) || return 1
    systemctl status "$sn" --no-pager
}

service_action() {
    service_check_supported || return 1
    local sn
    sn=$(service_name) || return 1
    $(service_sudo) systemctl "$1" "$sn"
}

cmd_service() {
    local action="${1:-status}" install_path
    install_path=$(get_install_info install_path)
    if [ "$INSTALL_TYPE" = 1 ] && [ -n "$install_path" ] && [ -f "$install_path/bin/zfile-manager" ] && [ ! -x "$install_path/bin/zfile-manager" ]; then
        log_error "管理器缺少执行权限，请检查 $install_path/bin/zfile-manager"
        return 1
    fi
    if has_service_manager "$install_path"; then
        resolve_local_service "$install_path" || return 1
        if [ -z "$LOCAL_SERVICE" ] || [ "$LOCAL_MANAGER_SERVICE" = true ]; then
            manager_service "$install_path" "$action"
            return
        fi
    fi
    case "$action" in
        install)            service_install ;;
        uninstall|remove)   service_uninstall ;;
        status)             service_status ;;
        start|stop|restart) service_action "$action" ;;
        *)
            log_error "未知 service 操作: $action（支持 install/uninstall/status/start/stop/restart）"
            return 1
            ;;
    esac
}

# --------------- help ---------------
show_help() {
    cat <<EOF
${BOLD}${SCRIPT_NAME} v${VERSION}${RESET}

${BOLD}用法:${RESET}
  $0                       进入交互式菜单
  $0 <command> [args...]   直接执行子命令（CLI 模式）

${BOLD}基础命令:${RESET}
  install                  安装 ZFile
  start                    启动 ZFile
  stop                     停止 ZFile
  restart                  重启 ZFile
  update                   更新到最新版本
  uninstall                卸载 ZFile
  self_update              更新本脚本

${BOLD}查看与诊断:${RESET}
  status                   查看安装信息和运行时详情
  logs [-f] [-n N]         查看日志 (-f 跟随, -n N 显示最后 N 行, 默认 100)
  doctor                   一键诊断健康状态
  reset-admin [选项]       重置管理员登录信息（服务需正在运行）

${BOLD}systemd 集成（仅直接安装方式）:${RESET}
  service install          注册并启用系统服务（开机自启）
  service uninstall        禁用并卸载系统服务
  service status           查看 service 状态
  service start|stop|restart

${BOLD}非交互安装环境变量:${RESET}
  ZFILE_NON_INTERACTIVE=1     启用非交互模式（必须）
  ZFILE_INSTALL_TYPE=1|2|3    1=直接, 2=docker, 3=docker-compose
  ZFILE_PORT=8080             端口号
  ZFILE_INSTALL_PATH=/path    程序安装目录（INSTALL_TYPE=1）
  ZFILE_DB_PATH=/path         数据库、日志与缓存目录
  ZFILE_DATA_PATH=/path       Docker 容器内挂载目录（可选，INSTALL_TYPE=2|3）
  ZFILE_COMPOSE_PATH=/path    docker-compose 目录（INSTALL_TYPE=3）
  ZFILE_DOCKER_MIRROR=1|2|3   1=DockerHub, 2=华为香港, 3=华为北京
  ZFILE_AUTO_YES=y|n          确认操作的默认值
  ZFILE_INSTALL_ARCHIVE=/path/file.tar.gz
                             首次直接安装使用指定本地包；update 在线核对服务端后下载或复用缓存

${BOLD}示例:${RESET}
  $0 status
  $0 logs -f -n 200
  $0 doctor
  $0 reset-admin
  $0 reset-admin --username admin
  $0 service install
  ZFILE_NON_INTERACTIVE=1 ZFILE_INSTALL_TYPE=2 \\
    ZFILE_PORT=8080 ZFILE_DOCKER_MIRROR=2 ZFILE_AUTO_YES=y $0 install
EOF
}

# --------------- 交互菜单 ---------------
menu_disabled_reason() {
    local action=$1 install_path
    case "$action" in
        install)
            [ -z "$INSTALL_TYPE" ] || echo "已安装"
            return 0 ;;
        self_update|help|exit) return 0 ;;
    esac
    if [ -z "$INSTALL_TYPE" ] || [ -z "$INSTALL_VERSION" ]; then
        echo "需先安装"
        return 0
    fi
    case "$action" in
        start)
            if [ "$ZFILE_RUNNING_STATUS" = 启动 ]; then echo "已启动"; return 0; fi ;;
        stop)
            if [ "$ZFILE_RUNNING_STATUS" != 启动 ] && [[ "$MENU_SERVICE_ACTIVE" != active && "$MENU_SERVICE_ACTIVE" != activating ]]; then
                echo "未启动"; return 0
            fi ;;
        reset-admin)
            if [[ "$INSTALL_TYPE" = 4 || "$INSTALL_TYPE" = 5 ]]; then echo "旧版程序不支持"
            elif [ "$ZFILE_RUNNING_STATUS" != 启动 ]; then echo "需先启动"; fi
            return 0 ;;
        service)
            if [[ "$INSTALL_TYPE" != 1 && "$INSTALL_TYPE" != 4 && "$INSTALL_TYPE" != 5 ]]; then echo "仅直接安装可用"
            elif has_service_manager "$(get_install_info install_path)"; then return 0
            elif ! command -v systemctl &>/dev/null || [ ! -d /run/systemd/system ]; then echo "系统未使用 systemd"; fi
            return 0 ;;
        service-install)
            [ -z "$LOCAL_SERVICE" ] || echo "已创建服务"
            return 0 ;;
        service-*)
            if [ -z "$LOCAL_SERVICE" ]; then echo "需先创建服务"
            elif [[ "$action" = service-start || "$action" = service-restart ]] && [ "${MENU_HAS_INDEPENDENT_PROCESS:-false}" = true ]; then echo "需先停止独立进程"
            elif [ "$action" = service-start ] && [ "$MENU_SERVICE_ACTIVE" = active ]; then echo "服务已启动"
            elif [ "$action" = service-stop ] && [[ "$MENU_SERVICE_ACTIVE" != active && "$MENU_SERVICE_ACTIVE" != activating ]]; then echo "服务未启动"; fi
            return 0 ;;
    esac
    if [[ "$action" = start || "$action" = restart || "$action" = update ]]; then
        if [[ "$INSTALL_TYPE" = 1 || "$INSTALL_TYPE" = 4 || "$INSTALL_TYPE" = 5 ]]; then
            install_path=$(get_install_info install_path)
            if [ -z "$install_path" ]; then echo "缺少安装目录记录"
            elif [ ! -d "$install_path" ]; then echo "安装目录不存在"; fi
        fi
    fi
    return 0
}

menu_item() {
    local key=$1 color=$2 action=$3 label=$4 reason
    reason=$(menu_disabled_reason "$action")
    if [ -n "$reason" ]; then
        printf '  %b%s. %s（%s）%b\n' "${DIM}${GRAY}" "$key" "$label" "$reason" "$RESET"
    else
        printf '  %b%s.%b %s\n' "${BOLD}${color}" "$key" "$RESET" "$label"
    fi
}

show_menu() {
    print_section "操作菜单"
    menu_item 1 "$GREEN" install "安装 install"
    menu_item 2 "$GREEN" start "启动 start"
    menu_item 3 "$GREEN" stop "停止 stop"
    menu_item 4 "$GREEN" restart "重启 restart"
    menu_item 5 "$GREEN" update "更新 update"
    menu_item 6 "$GREEN" uninstall "卸载 uninstall"
    menu_item 7 "$BLUE" logs "日志 logs"
    menu_item 8 "$YELLOW" self_update "更新脚本 self_update"
    menu_item r "$BLUE" reset-admin "重置管理员 reset-admin"
    menu_item s "$BLUE" service "服务 service"
    menu_item h "$CYAN" help "帮助 help"
    menu_item 0 "$RED" exit "退出 exit"
}

interactive_service() {
    local choice action reason install_path
    install_path=$(get_install_info install_path)
    if has_service_manager "$install_path" && { ! command -v systemctl &>/dev/null || [ ! -d /run/systemd/system ]; }; then
        $(service_sudo) "$install_path/bin/zfile-manager" service
        return
    fi
    resolve_local_service "$install_path" || return 1
    MENU_SERVICE_ACTIVE=""
    if [ -n "$LOCAL_SERVICE" ]; then
        MENU_SERVICE_ACTIVE=$(systemctl is-active "$LOCAL_SERVICE") || { [ "$?" -eq 3 ] || return 1; }
    fi
    menu_item 1 "$GREEN" service-install "创建服务 install"
    menu_item 2 "$GREEN" service-uninstall "卸载服务 uninstall"
    menu_item 3 "$GREEN" service-status "服务状态 status"
    menu_item 4 "$GREEN" service-start "启动服务 start"
    menu_item 5 "$GREEN" service-stop "停止服务 stop"
    menu_item 6 "$GREEN" service-restart "重启服务 restart"
    printf '请选择 service 操作 [1-6]: '
    read -r choice || return 1
    case "$choice" in
        1) action=install ;;
        2) action=uninstall ;;
        3) action=status ;;
        4) action=start ;;
        5) action=stop ;;
        6) action=restart ;;
        *) log_error "无效的选项"; return 1 ;;
    esac
    reason=$(menu_disabled_reason "service-$action")
    if [ -n "$reason" ]; then log_warn "$reason"; return 0; fi
    cmd_service "$action"
}

menu_command() {
    case "$1" in
        1|install) echo install ;;
        2|start) echo start ;;
        3|stop) echo stop ;;
        4|restart) echo restart ;;
        5|update|upgrade) echo update ;;
        6|uninstall|remove) echo uninstall ;;
        7|logs) echo logs ;;
        8|self_update) echo self_update ;;
        r|R|reset-admin) echo reset-admin ;;
        s|S|service) echo service ;;
        h|H|help|-h|--help) echo help ;;
        0|exit|quit) echo exit ;;
        *) return 1 ;;
    esac
}

interactive_loop() {
    local choice action reason result reload
    while true; do
        AVAILABLE_SCRIPT_VERSION=$(check_script_update)
        reset_variable
        get_install_type_and_version
        show_header
        show_menu

        printf '\n请输入一个选项或命令 [1-8|r|s|h|0]: '
        read -r choice || return 0
        echo
        action=""
        if ! action=$(menu_command "$choice"); then
            log_error "无效的选项"
        elif [ "$action" = exit ]; then
            printf "%b\n" "${BOLD}${CYAN}感谢使用，再见！${RESET}"
            return 0
        else
            reason=$(menu_disabled_reason "$action")
            if [ -n "$reason" ]; then
                log_warn "$reason"
            else
                # 子操作独立保留 set -e，失败中止当前操作后返回菜单。
                set +e
                (
                    set -e
                    case "$action" in
                        install) install ;;
                        start) start ;;
                        stop) stop ;;
                        restart) restart ;;
                        update) update ;;
                        uninstall) uninstall ;;
                        logs) cmd_logs ;;
                        reset-admin) cmd_reset_admin ;;
                        service) interactive_service ;;
                        help) show_help ;;
                        self_update) self_update --from-menu ;;
                    esac
                )
                result=$?
                set -e
                reload=false
                if [ "$action" = self_update ] && [ "$result" -eq 10 ]; then
                    reload=true
                elif [ "$result" -ne 0 ]; then
                    log_error "操作结束，退出码: $result"
                fi
            fi
        fi
        printf "\n%b" "${DIM}按回车回到脚本首页...${RESET}"
        read -r || return 0
        if [ "${reload:-false}" = true ]; then exec "$SCRIPT_PATH"; fi
    done
}

# --------------- 入口 ---------------
main() {
    if [ $# -eq 0 ]; then
        interactive_loop
        return
    fi

    local cmd=$1
    shift

    case "$cmd" in
        help|-h|--help)
            show_help
            return 0
            ;;
    esac

    reset_variable
    get_install_type_and_version

    case "$cmd" in
        install)              install ;;
        start)                start ;;
        stop)                 stop ;;
        restart)              restart ;;
        update|upgrade)       update ;;
        uninstall|remove)     uninstall ;;
        self_update)          self_update ;;
        status)               cmd_status ;;
        logs)                 cmd_logs "$@" ;;
        doctor|diagnose)      cmd_doctor ;;
        reset-admin)          cmd_reset_admin "$@" ;;
        service)              cmd_service "$@" ;;
        *)
            log_error "未知命令: $cmd"
            echo
            show_help
            exit 1
            ;;
    esac
}

main "$@"
