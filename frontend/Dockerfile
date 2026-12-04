# ---------- Stage 1: build the React app ----------
FROM node:24-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Version shown in the navbar – passed in by the CI pipeline from the git tag
ARG APP_VERSION=dev
ENV VITE_APP_VERSION=$APP_VERSION
RUN npm run build

# ---------- Stage 2: serve it with Nginx ----------
FROM nginx:alpine

# Install the latest security patches for the base OS packages
RUN apk upgrade --no-cache

# Our Nginx config (serves React + forwards /api to the backend)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Only the built static files are copied – no Node.js in the final image
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
