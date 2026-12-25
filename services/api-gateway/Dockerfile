FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY contracts ./contracts
COPY services/api-gateway ./services/api-gateway
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "--no-warnings", "services/api-gateway/server.js"]
