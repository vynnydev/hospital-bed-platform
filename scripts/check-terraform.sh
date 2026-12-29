#!/usr/bin/env bash
# Validates and tests every Terraform folder that has tests, with a simulated provider.
# It never plans against AWS nor creates anything, and it ignores the AWS settings of this machine.
set -euo pipefail
cd "$(dirname "$0")/.."

unset AWS_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true

found=0
for tests in infra/terraform/*/tests infra/terraform/modules/*/tests; do
  [[ -d "$tests" ]] || continue
  found=$((found + 1))
  folder=$(dirname "$tests")
  echo "== $folder"
  # Read-only lock file: a provider version that was not reviewed is refused.
  terraform -chdir="$folder" init -backend=false -input=false -lockfile=readonly
  terraform -chdir="$folder" validate
  terraform -chdir="$folder" test
done
[[ "$found" -gt 0 ]] || { echo "Falhou: nenhuma pasta com testes" >&2; exit 1; }
