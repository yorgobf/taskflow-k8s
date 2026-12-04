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

# Nginx config template (serves React + forwards /api to the backend).
# Filled in at container start from environment variables.
COPY templates/ /etc/nginx/templates/

# Defaults – override with -e / Compose / Kubernetes ConfigMap
#   BACKEND_URL: Docker Compose service name. In Kubernetes use the full DNS
#   name (e.g. http://backend.m2-project.svc.cluster.local:4000) because the
#   nginx resolver does not use the resolv.conf search domains.
ENV BACKEND_URL=http://backend:4000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER=^(BACKEND_URL|NGINX_LOCAL_RESOLVERS)$

# Only the built static files are copied – no Node.js in the final image
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
