#!/bin/sh
# 0.3.0: 실제 동작은 harness 바이너리에 있다 (tools/harness). 이 파일은 호출만 한다. 사용법·출력은 0.2.0과 같다.
HARNESS_ROOT=$(cd "$(dirname "$0")/../.." && pwd) || exit 0
. "$HARNESS_ROOT/.harness/lib/bin.sh"
harness_exec 0 hook prompt-submit "$@"
