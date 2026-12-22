# NicheStats — tareas habituales.
# Uso: make            (lista de comandos)
#      make setup      (primera instalación)
#      make dev        (arrancar en http://localhost:4321)

SHELL := /bin/bash
.DEFAULT_GOAL := help

NODE_MAJOR   ?= 22
NODE_DIR     ?= $(HOME)/.local/node
PORT         ?= 4321
# Node instalado con `make node` vive en ~/.local/node: lo añadimos al PATH de cada comando
export PATH := $(NODE_DIR)/bin:$(PATH)
# make lanza las órdenes simples sin shell y no ve el PATH de arriba: las pasamos por env
NPX  := env PATH="$(PATH)" npx
NPM  := env PATH="$(PATH)" npm
NODE := env PATH="$(PATH)" node

UNAME_S := $(shell uname -s | tr '[:upper:]' '[:lower:]')
UNAME_M := $(shell uname -m)
NODE_ARCH := $(if $(filter arm64 aarch64,$(UNAME_M)),arm64,x64)
NODE_OS := $(if $(filter darwin,$(UNAME_S)),darwin,linux)

## —— Instalación ——————————————————————————————————————————————

.PHONY: help
help: ## Muestra esta ayuda
	@echo "NicheStats"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'
	@echo ""
	@echo "Primera vez: make setup  →  edita .env  →  make claude-login  →  make dev"

.PHONY: setup
setup: node-check deps env dirs ## Instalación completa (Node, dependencias, .env y carpetas de datos)
	@echo ""
	@echo "✔ Listo. Siguientes pasos:"
	@echo "  1. Pon tu clave de YouTube Data API v3 en .env (YOUTUBE_API_KEY=…)"
	@echo "  2. make claude-login   (IA con tu plan de Claude, opcional)"
	@echo "  3. make dev            → http://localhost:$(PORT)"

.PHONY: node-check
node-check: ## Comprueba que hay Node >= 22 (si no, ejecuta `make node`)
	@if ! command -v node >/dev/null 2>&1; then \
		echo "✖ No hay Node.js. Instálalo con: make node   (o desde https://nodejs.org)"; exit 1; \
	fi; \
	v=$$(node -p 'process.versions.node.split(".")[0]'); \
	if [ "$$v" -lt "$(NODE_MAJOR)" ]; then \
		echo "✖ Node $$v es demasiado antiguo (hace falta >= $(NODE_MAJOR)). Ejecuta: make node"; exit 1; \
	fi; \
	echo "✔ Node $$(node -v) ($$(command -v node))"

.PHONY: node
node: ## Instala Node 22 LTS oficial en ~/.local/node (sin sudo, verificando el checksum)
	@set -euo pipefail; \
	tmp=$$(mktemp -d); trap 'rm -rf "$$tmp"' EXIT; \
	base=https://nodejs.org/dist/latest-v$(NODE_MAJOR).x; \
	curl -fsSL "$$base/SHASUMS256.txt" -o "$$tmp/SHASUMS256.txt"; \
	file=$$(grep -o "node-v[0-9.]*-$(NODE_OS)-$(NODE_ARCH).tar.gz" "$$tmp/SHASUMS256.txt" | head -1); \
	echo "Descargando $$file…"; \
	curl -fsSL "$$base/$$file" -o "$$tmp/$$file"; \
	(cd "$$tmp" && grep " $$file\$$" SHASUMS256.txt | shasum -a 256 -c -); \
	mkdir -p "$$(dirname $(NODE_DIR))"; rm -rf "$(NODE_DIR)"; \
	tar -xzf "$$tmp/$$file" -C "$$tmp"; mv "$$tmp/$${file%.tar.gz}" "$(NODE_DIR)"; \
	echo "✔ Node $$($(NODE_DIR)/bin/node -v) instalado en $(NODE_DIR)"; \
	echo "  Para usarlo fuera de make, añade a tu ~/.zshrc:  export PATH=\"$(NODE_DIR)/bin:\$$PATH\""

.PHONY: deps
deps: ## Instala las dependencias (npm ci)
	$(NPM) ci

.PHONY: env
env: ## Crea .env a partir de .env.example si no existe
	@if [ -f .env ]; then echo "✔ .env ya existe (no se toca)"; else cp .env.example .env && echo "✔ .env creado: rellena YOUTUBE_API_KEY"; fi

.PHONY: dirs
dirs:
	@mkdir -p data

.PHONY: doctor
doctor: node-check ## Revisa la configuración (.env, Claude CLI, base de datos)
	@set -e; \
	k=$$(grep -E '^YOUTUBE_API_KEY=.+' .env 2>/dev/null || true); \
	if [ -n "$$k" ]; then echo "✔ YOUTUBE_API_KEY configurada"; else echo "✖ Falta YOUTUBE_API_KEY en .env"; fi; \
	if [ -n "$$(grep -E '^DATABASE_URL=.+' .env 2>/dev/null || true)" ]; then echo "• Base de datos: Postgres externo (DATABASE_URL)"; else echo "✔ Base de datos: Postgres embebido en data/pg"; fi; \
	c=$$($(MAKE) -s claude-bin 2>/dev/null || true); \
	if [ -z "$$c" ]; then echo "• Sin Claude Code: la IA es opcional (curl -fsSL https://claude.ai/install.sh | bash)"; \
	elif "$$c" auth status >/dev/null 2>&1; then echo "✔ Claude Code con la sesión iniciada"; \
	else echo "• Claude Code sin sesión: la IA no funcionará (make claude-login)"; fi

.PHONY: claude-bin
claude-bin:
	@command -v claude 2>/dev/null || ls -d "$(HOME)"/Library/Application\ Support/Claude/claude-code/*/*/claude.app/Contents/MacOS/claude 2>/dev/null | sort -V | tail -1

.PHONY: claude-login
claude-login: ## Inicia sesión en Claude Code con tu plan de Claude, para la IA (opcional)
	@c="$$($(MAKE) -s claude-bin)"; \
	if [ -z "$$c" ]; then echo "✖ No encuentro Claude Code. Instálalo: curl -fsSL https://claude.ai/install.sh | bash"; exit 1; fi; \
	"$$c" auth login

## —— Desarrollo ————————————————————————————————————————————————

.PHONY: up
up: ## Levanta la app para probarla (comprueba todo, arranca o reutiliza y prueba las rutas)
	@./.claude/skills/levantar-app/levantar.sh --smoke

.PHONY: dev
dev: node-check ## Arranca la app en modo desarrollo (http://localhost:4321)
	$(NPX) astro dev --port $(PORT)

.PHONY: dev-bg
dev-bg: node-check ## Arranca la app en segundo plano
	$(NPX) astro dev --background --port $(PORT)

.PHONY: stop
stop: ## Para el servidor en segundo plano
	$(NPX) astro dev stop

.PHONY: status
status: ## Estado del servidor en segundo plano
	$(NPX) astro dev status

.PHONY: logs
logs: ## Logs del servidor en segundo plano
	$(NPX) astro dev logs

.PHONY: check
check: ## Comprueba los tipos (astro check)
	$(NPX) astro check

## —— Producción ————————————————————————————————————————————————

.PHONY: build
build: node-check ## Compila para producción (dist/)
	$(NPX) astro build

.PHONY: desktop
desktop: node-check ## App de escritorio: compila y la abre sin empaquetar (para probarla)
	$(NODE) scripts/desktop-build.mjs --open

.PHONY: desktop-dist
desktop-dist: node-check ## App de escritorio: genera los .dmg (Apple Silicon e Intel) en release/
	$(NODE) scripts/desktop-build.mjs --dist

.PHONY: icons
icons: node-check ## Regenera el icono de la app (.icns) y los favicons a partir de los SVG del logo
	$(NODE) scripts/make-icons.mjs

.PHONY: start
start: build ## Compila y arranca en modo producción
	HOST=127.0.0.1 PORT=$(PORT) $(NODE) ./dist/server/entry.mjs

## —— Base de datos ———————————————————————————————————————————————

.PHONY: db-generate
db-generate: ## Genera una migración tras cambiar src/server/db/schema.ts
	$(NPX) drizzle-kit generate

.PHONY: db-up
db-up: ## Arranca Postgres 17 en Docker (opcional; luego pon DATABASE_URL en .env)
	docker compose up -d
	@echo "Añade a .env:  DATABASE_URL=postgres://nichefinder:nichefinder@localhost:5432/nichefinder"

.PHONY: db-down
db-down: ## Para el Postgres de Docker
	docker compose down

.PHONY: db-reset
db-reset: ## BORRA la base de datos embebida (data/pg). Requiere CONFIRM=1
	@if [ "$(CONFIRM)" != "1" ]; then echo "Esto borra todos tus canales, búsquedas, paneles y proyectos guardados en data/pg."; echo "Si estás seguro: make db-reset CONFIRM=1"; exit 1; fi
	rm -rf data/pg data/thumbs
	@echo "✔ Base de datos borrada. Se recrea vacía al arrancar."

.PHONY: clean
clean: ## Borra compilados y dependencias (no toca tus datos)
	rm -rf dist .astro node_modules
