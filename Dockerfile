# Cocode in one container: the Express API + the built React website.
# Two stages: "build" has all tools; the final image only has what is needed to run.

# ---------- Stage 1: build the website ----------
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite puts VITE_* values INTO the website at build time, so they are build arguments.
# They are PUBLIC values (Supabase URL + publishable key), never secrets.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
RUN npm run build

# ---------- Stage 2: small image that runs the app ----------
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY --from=build /app/dist ./dist
# Run as the normal "node" user, not as root (safer).
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:3001/api/health || exit 1
CMD ["node", "server/index.js"]
