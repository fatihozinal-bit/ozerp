#!/usr/bin/env bash
# Köprünün Mac denemesini başlatır, sonucunu bekler (.github/workflows/kopru.yml › mac-bekci).
# GitHub'da Mac kıtlığı var (Kasım 2026'dan beri): 15 dakikada boş Mac bulunamazsa iş hiç başlamadan iptal ediliyor ve depo sahibine
# "Run failed" e-postası gidiyordu. Mac işini bu yüzden doğrudan push değil bu bekçi başlatır ve iki durumu ayırır:
#   Mac bulundu, test başarısız → bekçi de başarısız olur (e-posta gelir; gerçek hata)
#   Mac bulunamadı              → sıradaki Mac türü denenir; hiçbiri bulunamazsa sarı uyarı yazılır, çalışma başarılı sayılır (e-posta gelmez)
set -euo pipefail
DEPO="repos/$GITHUB_REPOSITORY/actions" ARA="${ARA:-20}" SINIR="${SINIR:-720}" # sn; GitHub 0, 5 ve 10. dakikada Mac arıyor, 12'den sonrasını beklemek boşuna
api(){ local i c; for i in 1 2 3 4 5; do if c=$(gh api "$@"); then printf '%s\n' "$c"; return 0; fi; sleep "$ARA"; done; echo "::error::GitHub API yanıt vermedi: $*" >&2; return 1; }

n=0
for mac in ${MACLER:-macos-latest macos-15-intel macos-latest}; do
  n=$((n + 1)); kimlik="$GITHUB_RUN_ID.$GITHUB_RUN_ATTEMPT.$n"
  echo "$n. deneme: $mac"
  api -X POST "$DEPO/workflows/kopru.yml/dispatches" -f "ref=$GITHUB_REF_NAME" -f "inputs[mac]=$mac" -f "inputs[sha]=$GITHUB_SHA" -f "inputs[kimlik]=$kimlik" > /dev/null
  no=''; for _ in $(seq 1 15); do sleep "$ARA"
    no=$(api "$DEPO/workflows/kopru.yml/runs?event=workflow_dispatch&per_page=50" --jq "[.workflow_runs[] | select(.display_title | endswith(\" $kimlik\"))][0].id // empty"); [ -z "$no" ] || break; done
  [ -n "$no" ] || { echo "::error::Mac denemesi başlatılamadı ($kimlik)"; exit 1; }
  adres="https://github.com/$GITHUB_REPOSITORY/actions/runs/$no"; echo "  $adres"
  bas=$SECONDS iptal=''
  while :; do
    s=$(api "$DEPO/runs/$no/jobs" --jq '[.jobs[] | select(.name == "mac")][0] | [.status, .conclusion, (.steps | length)] | map(. // "" | tostring) | join("|")')
    IFS='|' read -r durum sonuc adim <<< "$s"
    if [ "$durum" = completed ]; then
      if [ "$sonuc" = success ]; then echo "✓ Mac denemesi geçti ($mac)"; echo "✓ Mac denemesi geçti: [$mac]($adres)" >> "$GITHUB_STEP_SUMMARY"; exit 0; fi
      if [ "$sonuc" = cancelled ] && { [ "$adim" = 0 ] || [ -n "$iptal" ]; }; then echo "  boş Mac bulunamadı"; break; fi
      echo "::error title=Köprü Mac'te başarısız::Mac bulundu, test $sonuc: $adres"; exit 1
    fi
    if [ "$durum" != in_progress ] && [ -z "$iptal" ] && [ $((SECONDS - bas)) -ge "$SINIR" ]; then iptal=1; gh api -X POST "$DEPO/runs/$no/cancel" > /dev/null || true; fi
    sleep "$ARA"
  done
done
echo "::warning title=Mac denemesi yapılamadı::GitHub $n denemede boş Mac bulamadı. Köprüde hata bulunmadı ama bu sürüm Mac'te denenmedi. Sonra denemek için: Re-run all jobs."
echo "⚠ GitHub $n denemede boş Mac bulamadı; bu sürüm Mac'te **denenmedi**. Sonra denemek için: Re-run all jobs." >> "$GITHUB_STEP_SUMMARY"
