.PHONY: demo up down generate pipeline test dev build screenshots video brief psql clean help

help:
	@echo "make demo         start Postgres, generate data, run the pipeline, export JSON"
	@echo "make dev          run the dashboard locally (http://localhost:5173)"
	@echo "make test         run the pytest suite"
	@echo "make screenshots  capture the dashboard pages into docs/screenshots"
	@echo "make video        record the 2-minute demo video into docs/video (macOS: say + ffmpeg)"
	@echo "make brief        2-page PDF for non-technical readers (docs/Nicolas-Engels-Fan360.pdf)"
	@echo "make psql         open a SQL shell on the demo database"
	@echo "make down         stop Postgres"

demo: up generate pipeline

up:
	@docker info >/dev/null 2>&1 || (command -v colima >/dev/null && colima start) \
		|| (echo "Docker is not running: start Docker Desktop or Colima first." && exit 1)
	docker compose up -d --wait

down:
	docker compose down

generate:
	uv run python -m scripts.generate

pipeline:
	uv run python -m pipeline.run

test:
	uv run pytest -q

dashboard/node_modules: dashboard/package.json
	cd dashboard && npm install
	@touch dashboard/node_modules

dev: dashboard/node_modules
	cd dashboard && npm run dev

build: dashboard/node_modules
	cd dashboard && npm run build

screenshots: build
	cd dashboard && npx playwright install chromium && npm run screenshots

video: build
	cd dashboard && npx playwright install chromium && npm run video

brief: dashboard/node_modules
	cd dashboard && npm run brief

psql:
	docker compose exec postgres psql -U fan360 -d fan360

clean:
	docker compose down -v
	rm -rf data/raw .venv dashboard/node_modules dashboard/dist
