# 셸 껍데기들이 source 한다. harness 바이너리를 찾아 실행한다 (실제 동작은 바이너리에 있다: tools/harness).
# 찾는 순서: .harness/bin/harness(.exe) → PATH의 harness.
# 못 찾으면 $1(실패 코드)로 끝난다 — guard는 2(막음)로 끝나 조용히 꺼지지 않게 한다.
# usage: harness_exec <실패 코드> <하위 명령...>
export HARNESS_ROOT
harness_exec() {
  _fail=$1; shift
  for _b in "$HARNESS_ROOT/.harness/bin/harness" "$HARNESS_ROOT/.harness/bin/harness.exe"; do
    [ -x "$_b" ] && exec "$_b" "$@"
  done
  command -v harness >/dev/null 2>&1 && exec harness "$@"
  echo "HARNESS: harness 바이너리가 없습니다 — 하네스 빌더 앱으로 설치하거나, tools/harness 에서 'cargo build --release' 후 target/release/harness 를 .harness/bin/ 에 복사하세요." >&2
  exit "$_fail"
}
