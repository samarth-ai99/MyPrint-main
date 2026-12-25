# myprint.lol runs as ONE process: the Razorpay API from server.ts plus the
# built Vite frontend served from dist/. A static host cannot create Razorpay
# orders or verify payment signatures, which is what broke checkout.
FROM node:22-slim

WORKDIR /app

# Dependencies first, so the layer survives source-only changes.
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["./node_modules/.bin/tsx", "server.ts"]
