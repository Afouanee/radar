# --- Etape 1 : build ---
# On utilise une image complete avec les outils de compilation, dont on ne
# gardera pas le poids final (voir etape 2).
FROM node:22-slim AS build
WORKDIR /app

# Copier uniquement les fichiers de dependances d'abord : Docker met en
# cache cette etape tant que package.json ne change pas, donc les rebuilds
# suivants sont beaucoup plus rapides si seul le code source a change.
COPY package.json package-lock.json ./
RUN npm ci

# Copier le reste du code seulement apres l'installation des dependances.
COPY . .
RUN npm run build

# --- Etape 2 : image finale ---
# Image minimale : seulement le code compile (dist/) et les dependances de
# production, pas les outils de build ni les devDependencies.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

EXPOSE 3001
CMD ["node", "dist/server.js"]
