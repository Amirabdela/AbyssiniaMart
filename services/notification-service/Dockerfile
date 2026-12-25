FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY shared ./shared
COPY services/notification-service ./services/notification-service
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
ENV DATA_DIR=/data
EXPOSE 3006
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:3006/health || exit 1
CMD ["node", "--no-warnings", "services/notification-service/server.js"]
