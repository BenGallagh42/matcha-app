# Project Matcha

-include .env
export

NAME          = matcha
COMPOSE       = docker compose
DB_CONTAINER  = matcha-postgres
API_CONTAINER = matcha-backend
SCHEMA        = backend/src/db/schema.sql

# Same defaults as docker-compose.yml, so printed URLs match the published ports.
FRONTEND_PORT ?= 3000
BACKEND_PORT  ?= 5000
DB_PORT       ?= 5432

# Mandatory
# .env is gitignored, so a fresh clone needs a sub-make to re-read it once created.
all: env
	@$(MAKE) --no-print-directory $(NAME)

$(NAME): up wait-api db-reset banner

backend:
	@echo "$(BLUE)🚀 Launching Backend service...$(RESET)"
	@$(COMPOSE) up -d --build backend

frontend:
	@echo "$(BLUE)🎨 Launching Frontend service...$(RESET)"
	@$(COMPOSE) up -d --build frontend

env:
	@if [ ! -f .env ]; then \
		echo "$(YELLOW)⚙️  No .env found — creating one from .env.example$(RESET)"; \
		cp .env.example .env; \
		echo "$(GREEN)✅ .env created (set JWT_SECRET and the SMTP values before real use)$(RESET)"; \
	else \
		echo "$(GREEN)✅ Root .env verified$(RESET)"; \
	fi

# --build or Compose silently reuses a stale image and never sees new dependencies.
up:
	@echo "$(BLUE)💘 Building images and launching containers...$(RESET)"
	@$(COMPOSE) up -d --build

# Compose returns once containers are started, which is before db-seed can exec.
wait-api:
	@echo "$(BLUE)⏳ Waiting for the API container...$(RESET)"
	@i=0; while [ $$i -lt 60 ]; do \
		if [ "$$(docker inspect -f '{{.State.Running}}' $(API_CONTAINER) 2>/dev/null)" = "true" ]; then \
			echo "$(GREEN)✅ API container running$(RESET)"; exit 0; \
		fi; \
		i=$$((i + 1)); sleep 1; \
	done; \
	echo "$(RED)❌ $(API_CONTAINER) never came up (60s). Check: $(COMPOSE) logs backend$(RESET)"; \
	exit 1

down:
	@echo "$(YELLOW)🛑 Stopping containers (keeping database & images)...$(RESET)"
	@$(COMPOSE) down
	@echo "$(GREEN)✅ Containers stopped$(RESET)"

#   target   containers   database   images    node_modules
#   down     removed      kept       kept      kept
#   clean    removed      REMOVED    kept      kept
#   fclean   removed      removed    REMOVED   REMOVED
clean:
	@echo "$(YELLOW)🧹 Stopping containers and dropping the database...$(RESET)"
	@$(COMPOSE) down -v --remove-orphans
	@echo "$(GREEN)✅ Containers and database volume removed (make db-reset to reseed)$(RESET)"

fclean: clean
	@echo "$(RED)💥 Removing images and node_modules...$(RESET)"
	@$(COMPOSE) down -v --rmi local --remove-orphans
	-@rm -rf backend/node_modules frontend/node_modules
	@echo "$(GREEN)✅ Clean state restored$(RESET)"

re: fclean all


# Database
db-schema:
	@echo "$(BLUE)🛠️  Applying raw SQL schema to $(DB_NAME)...$(RESET)"
	@until docker exec $(DB_CONTAINER) pg_isready -U $(DB_USER) >/dev/null 2>&1; do sleep 1; done
	@docker exec -i $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) < $(SCHEMA)
	@echo "$(GREEN)✅ Schema loaded$(RESET)"

# No -t here: it aborts whenever make runs without a terminal (scripts, CI, pipes).
db-seed:
	@echo "$(BLUE)🌱 Seeding the database (500 profiles)...$(RESET)"
	@docker exec $(API_CONTAINER) npx tsx src/db/seed.ts
	@echo "$(GREEN)✅ Database seeded$(RESET)"

db-psql:
	@docker exec -it $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME)

db-tables:
	@docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -c "\dt"

# schema.sql drops every table first, so reseeding never stacks a second batch.
db-reset: db-schema db-seed

banner:
	@echo ""
	@echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(RESET)"
	@echo "$(GREEN)  💘 Matcha is up$(RESET)"
	@echo ""
	@echo "     Open the site   $(BLUE)http://localhost:$(FRONTEND_PORT)$(RESET)"
	@echo "     API             http://localhost:$(BACKEND_PORT)/api"
	@echo "     Database        localhost:$(DB_PORT)"
	@echo ""
	@echo "     make status     containers & row counts"
	@echo "     make help       every command"
	@echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(RESET)"
	@echo ""

# Monitoring
status:
	@echo "$(BLUE)━━━ Matcha System Dashboard ━━━$(RESET)"
	@echo "$(YELLOW)🐳 CONTAINER STATUS$(RESET)"
	@docker ps --filter "name=matcha" --format "  {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || echo "  No containers running"
	@echo ""
	@echo "$(YELLOW)🌐 NETWORK SERVICES$(RESET)"
	@echo "  Frontend App:   http://localhost:$(FRONTEND_PORT)"
	@echo "  Backend API:    http://localhost:$(BACKEND_PORT)"
	@echo "  Database Port:  localhost:$(DB_PORT)"
	@echo ""
	@echo "$(YELLOW)🗄️ DATABASE METRICS$(RESET)"
	@echo "  Users Total:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users;" 2>/dev/null || echo "0")"
	@echo "  Verified Users: $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users WHERE is_verified = true;" 2>/dev/null || echo "0")"
	@echo "  Profiles Total: $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles;" 2>/dev/null || echo "0")"
	@echo "  Online Profiles:$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles WHERE is_online = true;" 2>/dev/null || echo "0")"
	@echo "  Tags Count:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM tags;" 2>/dev/null || echo "0")"
	@echo "  Pictures Count: $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM pictures;" 2>/dev/null || echo "0")"
	@echo "  Likes Total:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM likes;" 2>/dev/null || echo "0")"
	@echo "  Messages Total: $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM messages;" 2>/dev/null || echo "0")"
	@echo "  Blocks Total:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM blocks;" 2>/dev/null || echo "0")"
	@echo "  Reports Total:  $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM reports;" 2>/dev/null || echo "0")"
	@echo ""

# Test
# re already seeds, so seeding again here would stack a second batch of 500.
test: re
	@docker exec $(API_CONTAINER) npm test -- --run

help:
	@echo "$(GREEN)⚡ Matcha Makefile Commands$(RESET)"
	@echo ""
	@echo "$(YELLOW)🚀 Core Rules (Mandatory)$(RESET)"
	@echo "  make              - Build, start, load schema & seed 500 profiles"
	@echo "  make backend      - Build & start backend service"
	@echo "  make frontend     - Build & start frontend service"
	@echo "  make down         - Stop containers (keep database & images)"
	@echo "  make clean        - Stop containers & drop the database (keep images)"
	@echo "  make fclean       - clean + remove images & node_modules"
	@echo "  make re           - Full reset & restart"
	@echo ""
	@echo "$(YELLOW)🗄️ Database Tools$(RESET)"
	@echo "  make db-schema    - Reload schema.sql"
	@echo "  make db-seed      - Populate 500 profiles"
	@echo "  make db-reset     - Apply schema & seed"
	@echo "  make db-psql      - Open interactive psql shell"
	@echo "  make db-tables    - List DB tables"
	@echo ""
	@echo "$(YELLOW)📊 Monitoring$(RESET)"
	@echo "  make status       - Check containers & row counts"
	@echo "  make test         - Full reset, then run the backend test suite"
	@echo ""

# Extra
GREEN  = \033[1;32m
RED    = \033[1;31m
YELLOW = \033[1;33m
BLUE   = \033[1;34m
RESET  = \033[0m

# backend/ and frontend/ exist as folders, so these targets need .PHONY to run.
.PHONY: all env backend frontend up wait-api down clean fclean re status help test \
        banner db-schema db-seed db-psql db-tables db-reset $(NAME)
