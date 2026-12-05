# Backend image: Node.js + Express API
FROM node:24-alpine

# Install the latest security patches for the base OS packages
RUN apk upgrade --no-cache

WORKDIR /app

# Install only production dependencies (cached unless package files change)
COPY package*.json ./
# then remove npm itself: it's only needed to install, not to run the app,
# and its bundled packages were the source of the image's HIGH vulnerabilities
RUN npm ci --omit=dev \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Copy the application code
COPY . .

# Run as the non-root "node" user (security best practice)
USER node

# Version reported by /api/info (set at build time: --build-arg APP_VERSION=1.1)
ARG APP_VERSION=dev
ENV PORT=4000 \
    APP_VERSION=$APP_VERSION
EXPOSE 4000

CMD ["node", "server.js"]
