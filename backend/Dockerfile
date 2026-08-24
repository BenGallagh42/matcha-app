FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
COPY shared/ ./shared/
COPY backend/package*.json ./backend/

WORKDIR /app/backend
RUN npm install

COPY backend/ ./
EXPOSE 5000

CMD ["npm", "run", "dev"]
