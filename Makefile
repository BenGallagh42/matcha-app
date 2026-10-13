# Project Matcha

-include .env
export

NAME          = matcha
COMPOSE       = docker compose
DB_CONTAINER  = matcha-database
API_CONTAINER = matcha-backend
SCHEMA        = backend/src/db/schema.sql

FRONTEND_PORT ?= 3000
BACKEND_PORT  ?= 5000
DB_PORT       ?= 5432
MAIL_PORT     ?= 8025

# Colors
GREEN  = \033[1;32m
RED    = \033[1;31m
YELLOW = \033[1;33m
BLUE   = \033[1;34m
RESET  = \033[0m

all: env
	@$(MAKE) --no-print-directory $(NAME)

$(NAME): up-db db-schema up wait-api db-seed banner

env:
	@if [ ! -f .env ]; then \
		echo "$(RED)❌ No .env found.$(RESET)"; \
		exit 1; \
	else \
		echo "$(GREEN)✅ Root .env verified$(RESET)"; \
	fi

up-db:
	@echo "$(BLUE)🗄️  Launching Database container...$(RESET)"
	@$(COMPOSE) up -d --build db

up:
	@echo "$(BLUE)💘 Launching remaining containers...$(RESET)"
	@$(COMPOSE) up -d --build

backend:
	@echo "$(BLUE)🚀 Launching Backend service...$(RESET)"
	@$(COMPOSE) up -d --build backend

frontend:
	@echo "$(BLUE)🎨 Launching Frontend service...$(RESET)"
	@$(COMPOSE) up -d --build frontend

down:
	@echo "$(YELLOW)🛑 Stopping containers (keeping database & images)...$(RESET)"
	@$(COMPOSE) down
	@echo "$(GREEN)✅ Containers stopped$(RESET)"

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

db-schema:
	@echo "$(BLUE)🛠️  Applying raw SQL schema to $(DB_NAME)...$(RESET)"
	@echo "$(BLUE)⏳ Waiting for PostgreSQL to finish initialization...$(RESET)"
	@until [ "$$(docker inspect -f '{{.State.Health.Status}}' $(DB_CONTAINER) 2>/dev/null)" = "healthy" ]; do sleep 1; done
	@docker exec -i $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) < $(SCHEMA)
	@echo "$(GREEN)✅ Schema loaded$(RESET)"

db-seed:
	@echo "$(BLUE)🌱 Seeding the database (500 profiles)...$(RESET)"
	@docker exec $(API_CONTAINER) npx tsx src/db/seed.ts
	@echo "$(GREEN)✅ Database seeded$(RESET)"

db-reset: db-schema db-seed

db-psql:
	@docker exec -it $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME)

banner: status-container
	@echo ""
	@echo "$(GREEN)  💘 Matcha is up$(RESET)"
	@echo ""
	@echo "     Open the site   $(BLUE)http://localhost:$${FRONTEND_PORT:-3000}$(RESET)"
	@echo "     API             $(BLUE)http://localhost:$${BACKEND_PORT:-5000}/api$(RESET)"
	@echo "     Database        $(BLUE)http://localhost:$${DB_PORT:-5432}$(RESET)"
	@echo "     MailHog UI      $(BLUE)http://localhost:$${MAILHOG_PORT:-8025}$(RESET)"
	@echo ""
	@echo "     Seeded logins   $(BLUE)seed_user_0@example.com$(RESET) .. $(BLUE)seed_user_499@example.com$(RESET)"
	@echo "     Password        $(BLUE)Password123!$(RESET)  (same for every seeded account)"
	@echo "     Already matched $(BLUE)$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -tA -c "SELECT u1.email || '  and  ' || u2.email FROM likes l JOIN likes m ON m.liker_id = l.liked_id AND m.liked_id = l.liker_id JOIN users u1 ON u1.id = l.liker_id JOIN users u2 ON u2.id = l.liked_id WHERE l.liker_id < l.liked_id LIMIT 1;" 2>/dev/null || echo "run make db-reset to seed")$(RESET)"
	@echo ""
	@echo "     make status     Full system overview"
	@echo "     make help       Every command"
	@echo ""
status: status-container status-endpoints status-database status-users status-curl

status-container:
	@echo ""
	@echo "----------------------------------------------------------------------------------------------------"
	@printf "%-20s | %-12s | %-30s | %s\n" "CONTAINER" "STATE" "STATUS" "PORTS"
	@echo "----------------------------------------------------------------------------------------------------"
	@docker ps -a --filter "name=matcha" --format "{{.Names}}|{{.Status}}|{{.Ports}}" 2>/dev/null | while IFS='|' read -r name status ports; do \
		clean_ports=$$(echo "$$ports" | sed -E 's/0\.0\.0\.0:/localhost:/g' | sed -E 's/->[0-9]+\/tcp//g' | sed -E 's/\[::\]://g'); \
		[ -z "$$clean_ports" ] && clean_ports="None (Internal)"; \
		if echo "$$status" | grep -q "Up"; then \
			printf "%-20s | $(GREEN)%-12s$(RESET) | %-30s | %s\n" "$$name" "ONLINE" "$$status" "$$clean_ports"; \
		else \
			printf "%-20s | $(RED)%-12s$(RESET) | %-30s | %s\n" "$$name" "OFFLINE" "$$status" "$$clean_ports"; \
		fi; \
	done
	@echo "----------------------------------------------------------------------------------------------------\n"

status-endpoints:
	@echo ""
	@echo "  Frontend Web:   $(BLUE)http://localhost:$${FRONTEND_PORT:-3000}$(RESET)"
	@echo "  Backend API:    $(BLUE)http://localhost:$${BACKEND_PORT:-5000}/api$(RESET)"
	@echo "  Database Port:  $(BLUE)http://localhost:$${DB_PORT:-5432}$(RESET)"
	@echo "  MailHog UI:     $(BLUE)http://localhost:$${MAILHOG_PORT:-8025}$(RESET)\n"

status-database:
	@echo "  Users Total:       $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users;" 2>/dev/null || echo "0")"
	@echo "  Verified Users:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users WHERE is_verified = true;" 2>/dev/null || echo "0")"
	@echo "  Profiles Total:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles;" 2>/dev/null || echo "0")"
	@echo "  Online Profiles:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles WHERE is_online = true;" 2>/dev/null || echo "0")"
	@echo "  Mutual Matches:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(l1.*) FROM likes l1 JOIN likes l2 ON l1.liker_id = l2.liked_id AND l1.liked_id = l2.liker_id WHERE l1.liker_id < l1.liked_id;" 2>/dev/null || echo "0")"
	@echo "  Database Size:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT pg_size_pretty(pg_database_size('$(DB_NAME)'));" 2>/dev/null | tr -d ' ' || echo "0 KB")\n"

status-users:
	@for uid in 42; do \
		echo "  $(BLUE)[#$$uid] User Profile Summary:$(RESET)"; \
		echo "    • Username:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT username FROM users WHERE id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Email:        $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT email FROM users WHERE id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Fame Score:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT fame_rating FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)\n"; \
	done

status-curl:
	@DB_USER_NAME=$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT username FROM users WHERE id = 42;" 2>/dev/null | xargs); \
	TOKEN=$$(curl -s -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" -d "{\"username\": \"$$DB_USER_NAME\", \"password\": \"Password123!\"}" | jq -r '.token // empty'); \
	if [ -n "$$TOKEN" ] && [ "$$TOKEN" != "null" ]; then \
		echo "  $(GREEN)✔ Login as $$DB_USER_NAME successful!$(RESET)"; \
		echo "  ➤ curl -s http://localhost:5000/api/profiles/me -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
	else \
		echo "  $(RED)✖ Login failed or unexpected response.$(RESET)"; \
	fi
	@echo ""

help:
	@echo "$(GREEN)⚡ Matcha Makefile Commands$(RESET)\n"
	@echo "$(YELLOW)🚀 Core Rules$(RESET)"
	@echo "  make              - Build, start, load schema & seed"
	@echo "  make backend      - Build & start backend service only"
	@echo "  make frontend     - Build & start frontend service only"
	@echo "  make up           - Build & start all containers"
	@echo "  make down         - Stop containers (keep database & images)"
	@echo "  make clean        - Stop containers & drop the database"
	@echo "  make fclean       - Clean + remove images & node_modules"
	@echo "  make re           - Full reset & restart\n"
	@echo "$(YELLOW)🗄️ Database Tools$(RESET)"
	@echo "  make db-schema    - Load raw SQL schema"
	@echo "  make db-seed      - Populate DB with 500 test profiles"
	@echo "  make db-reset     - Apply schema & seed"
	@echo "  make db-psql      - Open interactive psql shell\n"
	@echo "$(YELLOW)📊 Monitoring$(RESET)"
	@echo "  make status       - Run all status checks"
	@echo "  make status-*     - Run specific (container, endpoints, database, users, curl)"

.PHONY: all env up-db up backend frontend down clean fclean re wait-api db-schema db-seed db-reset db-psql banner status status-container status-endpoints status-database status-users status-curl help $(NAME)
