# Project Matcha

-include .env
export

NAME          = matcha
COMPOSE       = docker compose
DB_CONTAINER  = matcha-database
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

status:
	@echo ""
	@echo "$(YELLOW)⚙️  ENVIRONMENT CONFIG$(RESET)"
	@echo "  Node Environment: $(GREEN)${NODE_ENV}$(RESET)"
	@echo "  Database Name:    $(GREEN)${DB_NAME}$(RESET)"
	@echo "  Database User:    $(GREEN)${DB_USER}$(RESET)"
	@echo ""
	@echo "$(YELLOW)🐳 CONTAINER HEALTH & STATUS$(RESET)"
	@echo "  ----------------------------------------------------------------------------------"
	@printf "  %-20s | %-30s | %s\n" "CONTAINER" "STATUS" "PORTS"
	@echo "  ----------------------------------------------------------------------------------"
	@docker ps -a --filter "name=matcha" --format "{{.Names}}|{{.Status}}|{{.Ports}}" 2>/dev/null | while IFS='|' read -r name status ports; do \
		clean_ports=$$(echo "$$ports" | sed -E 's/0\.0\.0\.0:/localhost:/g' | sed -E 's/->[0-9]+\/tcp//g' | sed -E 's/\[::\]://g'); \
		[ -z "$$clean_ports" ] && clean_ports="None (Internal)"; \
		if echo "$$status" | grep -q "Up"; then \
			printf "  %-20s | $(GREEN)%-30s$(RESET) | %s\n" "$$name" "$$status" "$$clean_ports"; \
		else \
			printf "  %-20s | $(RED)%-30s$(RESET) | %s\n" "$$name" "$$status" "$$clean_ports"; \
		fi; \
	done
	@echo "  ----------------------------------------------------------------------------------"
	@echo ""
	@echo "$(YELLOW)🌐 ACTIVE ENDPOINTS$(RESET)"
	@echo "  Frontend Web:   $(BLUE)http://localhost:$${FRONTEND_PORT:-3000}$(RESET)"
	@echo "  Backend API:    $(BLUE)http://localhost:$${PORT:-5000}$(RESET)"
	@echo "  Database Port:  $(BLUE)localhost:$${DB_PORT:-5432}$(RESET)"
	@echo ""
	@echo "$(YELLOW)🗄️  DATABASE METRICS ($(DB_NAME))$(RESET)"
	@echo "  Users Total:       $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users;" 2>/dev/null || echo "0")"
	@echo "  Verified Users:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM users WHERE is_verified = true;" 2>/dev/null || echo "0")"
	@echo "  Profiles Total:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles;" 2>/dev/null || echo "0")"
	@echo "  Online Profiles:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM profiles WHERE is_online = true;" 2>/dev/null || echo "0")"
	@echo "  Mutual Matches:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(l1.*) FROM likes l1 JOIN likes l2 ON l1.liker_id = l2.liked_id AND l1.liked_id = l2.liker_id WHERE l1.liker_id < l1.liked_id;" 2>/dev/null || echo "0")"
	@echo "  Avg Fame Rating:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT ROUND(AVG(fame_rating)::numeric, 1) FROM profiles;" 2>/dev/null || echo "0")"
	@echo "  Tags Count:        $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM tags;" 2>/dev/null || echo "0")"
	@echo "  Pictures Count:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM pictures;" 2>/dev/null || echo "0")"
	@echo "  Likes Total:       $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM likes;" 2>/dev/null || echo "0")"
	@echo "  Messages Total:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM messages;" 2>/dev/null || echo "0")"
	@echo "  Blocks Total:      $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM blocks;" 2>/dev/null || echo "0")"
	@echo "  Reports Total:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT count(*) FROM reports;" 2>/dev/null || echo "0")"
	@echo "  Database Size:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT pg_size_pretty(pg_database_size('$(DB_NAME)'));" 2>/dev/null | tr -d ' ' || echo "0 KB")"
	@echo ""
	@echo "$(YELLOW)👤 DETAILED USER PROFILE (ID 42)$(RESET)"
	@echo ""
	@for uid in 42; do \
		echo "  $(BLUE)[#$$uid] User Profile Summary:$(RESET)"; \
		echo "    • Username:     @$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT username FROM users WHERE id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Full Name:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT first_name || ' ' || last_name FROM users WHERE id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Email:        $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT email FROM users WHERE id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Password Hash: $(RED)$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT password_hash FROM users WHERE id = $$uid;" 2>/dev/null | xargs)$(RESET)"; \
		echo "    • Gender/Seek:  $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT gender || ' | Seeking: ' || sexual_preference FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Birthdate:    $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT birthdate::text FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs | cut -d' ' -f1)"; \
		echo "    • Fame Score:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT fame_rating FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)"; \
		echo "    • Location:     $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT location_name FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)"; \
		echo "      - Latitude:   $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT latitude FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)"; \
		echo "      - Longitude:  $$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT longitude FROM profiles WHERE user_id = $$uid;" 2>/dev/null | xargs)"; \
		echo ""; \
	done
	@echo "$(YELLOW)🔐 AUTHENTICATION & API CURL COMMANDS$(RESET)"
	@DB_USER_NAME=$$(docker exec $(DB_CONTAINER) psql -U $(DB_USER) -d $(DB_NAME) -t -c "SELECT username FROM users WHERE id = 42;" 2>/dev/null | xargs); \
	TOKEN=$$(curl -s -X POST http://localhost:5000/api/auth/login \
		-H "Content-Type: application/json" \
		-d "{\"username\": \"$$DB_USER_NAME\", \"password\": \"Password123!\"}" | jq -r '.token // empty'); \
	if [ -n "$$TOKEN" ] && [ "$$TOKEN" != "null" ]; then \
		echo "  $(GREEN)✔ Login as @$$DB_USER_NAME successful! Token acquired.$(RESET)"; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/profiles/me -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/browsing/candidates -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/tags -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/interactions/blocks -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/chat/conversations -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
		echo ""; \
		echo "  ➤ curl -s http://localhost:5000/api/notifications -H \"Authorization: Bearer $$TOKEN\" | jq ."; \
	else \
		echo "  $(RED)✖ Login failed or unexpected response.$(RESET)"; \
	fi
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
	@echo "$(YELLOW)🧪 Testing$(RESET)"
	@echo "  make test         - Run backend tests"
	@echo ""
	@echo "$(YELLOW)📊 Monitoring & API$(RESET)"
	@echo "  make status       - Check container health, DB metrics, & auto-generate curl commands"
	@echo ""

# Extra
GREEN  = \033[1;32m
RED    = \033[1;31m
YELLOW = \033[1;33m
BLUE   = \033[1;34m
RESET  = \033[0m

.PHONY: all backend frontend env up down clean fclean re status test help db-schema db-seed db-psql db-tables db-reset $(NAME)
