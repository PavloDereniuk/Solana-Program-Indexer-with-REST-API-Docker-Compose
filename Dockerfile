FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --production=false

COPY tsconfig.json ./
COPY src/ src/
COPY sql/ sql/
COPY idl/ idl/

RUN npm run build

CMD ["node", "dist/index.js"]
