FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY services/report-service ./services/report-service
USER node
EXPOSE 3007
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:3007/health || exit 1
CMD ["node", "--no-warnings", "services/report-service/server.js"]
