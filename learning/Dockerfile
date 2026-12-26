FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
RUN mkdir /data && chown node:node /data
COPY *.mjs activities.json ./
COPY web ./web
USER node
EXPOSE 8787
CMD ["node", "server.mjs"]
