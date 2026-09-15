# Project Matcha

-include .env
export

NAME          = matcha
COMPOSE       = docker compose
DB_CONTAINER  = matcha-postgres
SCHEMA        = backend/src/db/schema.sql

# Mandatory
all: $(NAME)

$(NAME): env up db-schema

backend:
	@echo "$(BLUE)🚀 Launching Backend service...$(RESET)"
	@$(COMPOSE) up -d backend

frontend:
	@echo "$(BLUE)🎨 Launching Frontend service...$(RESET)"
	@$(COMPOSE) up -d frontend

env:
	@if [ ! -f .env ]; then \
		echo "$(RED)❌ Root .env missing! Copy .env.example to .env$(RESET)"; \
		exit 1; \
	fi
	@echo "$(GREEN)✅ Root .env verified$(RESET)"

up:
	@echo "$(BLUE)💘 Launching Matcha containers...$(RESET)"
	@$(COMPOSE) up -d

down:
	@echo "$(YELLOW)🛑 Stopping containers (keeping volumes)...$(RESET)"
	@$(COMPOSE) down
	@echo "$(GREEN)✅ Containers stopped$(RESET)"

clean:
	@echo "$(YELLOW)🧹 Stopping containers...$(RESET)"
	@$(COMPOSE) down

fclean: clean
	@echo "$(RED)💥 Full wipe of volumes, containers, and node_modules...$(RESET)"
	@$(COMPOSE) down -v --remove-orphans
	-@rm -rf backend/node_modules frontend/node_modules
	@echo "$(GREEN)✅ Clean state restored$(RESET)"

re: fclean all


# Database
db-schema:
	@echo "$(BLUE)🛠️  Applying raw SQL schema to $(DB_NAME)...$(RESET)"
	@until docker exec $(DB_CONTAINER) pg_isready -U $(DB_USER) >/dev/null 2>&1; do sleep 1; done
	@docker exec -i $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) < $(SCHEMA)
	@echo "$(GREEN)✅ Schema loaded$(RESET)"

db-seed:
	@docker exec -it matcha-backend npx tsx src/db/seed.ts

db-psql:
	@docker exec -it $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME)

db-tables:
	@docker exec -it $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -c "\dt"

db-reset: db-schema db-seed

# Monitoring
status:
	@echo "$(BLUE)━━━ Matcha System Dashboard ━━━$(RESET)"
	@echo "$(YELLOW)🐳 CONTAINER STATUS$(RESET)"
	@docker ps --filter "name=matcha" --format "  {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || echo "  No containers running"
	@echo ""
	@echo "$(YELLOW)🌐 NETWORK SERVICES$(RESET)"
	@echo "  Frontend App:   http://localhost:3000"
	@echo "  Backend API:    http://localhost:5000"
	@echo "  Database Port:  localhost:5432"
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
test: re db-seed
	cat package.json | docker exec -i matcha-backend sh -c "cat > /app/package.json"
	docker exec -it matcha-backend npm install
	docker exec -it matcha-backend npm test -- --run

help:
	@echo "$(GREEN)⚡ Matcha Makefile Commands$(RESET)"
	@echo ""
	@echo "$(YELLOW)🚀 Core Rules (Mandatory)$(RESET)"
	@echo "  make              - Start everything"
	@echo "  make backend      - Start backend service"
	@echo "  make frontend     - Start frontend service"
	@echo "  make down         - Stop containers (keep volumes)"
	@echo "  make clean        - Stop containers"
	@echo "  make fclean       - Wipe containers, volumes & node_modules"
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
	@echo "  make status       - Check container & user row count"
	@echo ""

# Extra
GREEN  = \033[1;32m
RED    = \033[1;31m
YELLOW = \033[1;33m
BLUE   = \033[1;34m
RESET  = \033[0m

.PHONY: all env up down clean fclean re status help db-schema db-seed db-psql db-tables db-reset $(NAME)
