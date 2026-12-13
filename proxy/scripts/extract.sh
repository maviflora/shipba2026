#!/bin/sh
# Saca el texto de un PDF o una imagen en Linux (y en cualquier Unix con poppler y
# tesseract). Nada sale de la máquina.
# Uso: sh extract.sh <pdf|image> [ruta]   (sin ruta: base64 por stdin)
# Necesita pdftotext y pdftoppm (poppler-utils) y, para escaneados e imágenes, tesseract.
set -eu
MAX_SCANNED_PAGES=10
kind="$1"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

if [ $# -ge 2 ]; then file="$2"; else file="$tmp/in"; base64 -d > "$file"; fi
[ -s "$file" ] || { echo 'archivo vacío o ilegible' >&2; exit 1; }

langs=eng
tesseract --list-langs 2>/dev/null | grep -qx spa && langs=spa+eng
ocr() { tesseract "$1" stdout -l "$langs" 2>/dev/null; }

if [ "$kind" = image ]; then
  # Sobre fondo blanco: el texto negro de un PNG transparente no se detecta.
  if command -v convert >/dev/null 2>&1 && convert "$file" -background white -flatten "$tmp/flat.png" 2>/dev/null
  then ocr "$tmp/flat.png"; else ocr "$file"; fi
  exit 0
fi

pages="$(pdfinfo "$file" 2>/dev/null | awk '/^Pages:/ {print $2}')"
[ -n "$pages" ] || { echo 'PDF ilegible o protegido' >&2; exit 1; }
i=1
while [ "$i" -le "$pages" ]; do
  text="$(pdftotext -q -f "$i" -l "$i" -layout "$file" - | tr -d '\f')"
  if [ -n "$(printf '%s' "$text" | tr -d '[:space:]')" ]; then
    printf '%s\n' "$text"
  else
    # Página escaneada: se lee como imagen.
    [ "$i" -le "$MAX_SCANNED_PAGES" ] || { echo 'PDF escaneado demasiado largo' >&2; exit 1; }
    pdftoppm -q -f "$i" -l "$i" -r 200 -png "$file" "$tmp/p"
    for img in "$tmp"/p*.png; do ocr "$img"; rm -f "$img"; done
  fi
  i=$((i + 1))
done
