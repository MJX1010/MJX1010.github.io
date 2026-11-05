FROM node:22-slim AS builder
WORKDIR /usr/src/app
COPY package.json .
COPY package-lock.json* .
RUN npm ci

FROM node:22-slim
WORKDIR /usr/src/app
COPY --from=builder /usr/src/app/ /usr/src/app/
COPY . .
# Host has Windows node_modules excluded by .dockerignore; image uses Linux deps from builder.
EXPOSE 8080 3011
ENV CHOKIDAR_USEPOLLING=1
CMD ["npx", "quartz", "build", "--serve", "--port", "8080", "--wsPort", "3011"]