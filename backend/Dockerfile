FROM node:20-alpine

# The repo is an npm workspace: backend depends on "@matcha/shared", which is a
# sibling folder, not a published package. npm only resolves it when the root
# manifest that declares the workspaces is present, so the build starts at /app
# and copies the root package.json plus shared/ before installing. Installing
# from backend/ alone makes npm look for @matcha/shared on the public registry
# and fail with a 404.
WORKDIR /app

COPY package*.json ./
COPY shared/ ./shared/
COPY backend/package*.json ./backend/

# Workspaces hoist dependencies to /app/node_modules - one level above the
# ./backend:/app/backend bind mount in docker-compose.yml, so the mount cannot
# hide them. That is why this service needs no anonymous node_modules volume.
WORKDIR /app/backend
RUN npm install

COPY backend/ ./

EXPOSE 5000
CMD ["npm", "run", "dev"]
