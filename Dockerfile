FROM node:18-alpine

EXPOSE 3000

WORKDIR /app

ENV NODE_ENV=production

# Accept DATABASE_URL as build argument with a default dummy value
ARG DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"
ENV DATABASE_URL=$DATABASE_URL

COPY package.json package-lock.json* ./

RUN npm ci --omit=dev && npm cache clean --force
# Remove CLI packages since we don't need them in production by default.
# Remove this line if you want to run CLI commands in your container.
RUN npm remove @shopify/cli

COPY . .

# Generate Prisma client before building
RUN npx prisma generate

RUN npm run build

CMD ["npm", "run", "docker-start"]
