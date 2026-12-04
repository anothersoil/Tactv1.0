FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates bzip2 libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY scripts/fetch-model.cjs ./scripts/fetch-model.cjs
RUN node scripts/fetch-model.cjs
COPY source ./source
COPY server.cjs speech-worker.cjs cloud-speech-worker.cjs tencent-asr.cjs recorder-worklet.js email-auth.cjs mail-provider.cjs install-support.cjs ./
RUN npm run build && npm test && chown -R node:node /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000 ASR_THREADS=1
USER node
EXPOSE 10000
CMD ["node", "server.cjs"]
