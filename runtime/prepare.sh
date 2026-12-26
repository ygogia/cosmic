#!/bin/sh
# Run at the repository root. Downloads are a separate step from offline use.
set -eu
docker_bin=${COSMIC_DOCKER:-docker}
if ! command -v "$docker_bin" >/dev/null && [ -x /Applications/Docker.app/Contents/Resources/bin/docker ]; then
  docker_bin=/Applications/Docker.app/Contents/Resources/bin/docker
fi
case "$("$docker_bin" version --format '{{.Server.Arch}}')" in
  arm64) arch=arm64; binary=9d7982929cde4d9c021c6792e5a0cee1716bb1ca6a0d4653776595e248de7e91 ;;
  amd64) arch=x64; binary=c88b424a2f51751706c078811b5927c11c2d7d22b720678470d06caf86cad8ac ;;
  *) echo "Expected an ARM64 or AMD64 Linux engine" >&2; exit 1 ;;
esac
test -f node_modules/yaml/package.json || { echo "Run npm ci --ignore-scripts first" >&2; exit 1; }
mkdir -p .cosmic/inference
(
  cd .cosmic/inference
  verify() {
    printf '%s  %s\n' "$1" "$2" | shasum -a 256 -c -
  }
  acquire() {
    if [ ! -f "$1" ]; then
      curl -fsSL --retry 2 --proto '=https' --proto-redir '=https' "$2" -o "$1.part"
      verify "$3" "$1.part"
      mv "$1.part" "$1"
    fi
    verify "$3" "$1"
  }
  acquire linux.tar.gz "https://github.com/ggml-org/llama.cpp/releases/download/b13721/llama-b13721-bin-ubuntu-$arch.tar.gz" "$binary"
  acquire qwen3.gguf "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf" 9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031
  mkdir -p linux
  tar -xzf linux.tar.gz -C linux --strip-components=1
  test -x linux/llama-completion
)
"$docker_bin" build --network=none -f runtime/Core.Dockerfile -t cosmic-vault:local .
"$docker_bin" build -t cosmic-inference:local - < runtime/Model.Dockerfile
