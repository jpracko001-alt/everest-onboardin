FROM node:22-slim

WORKDIR /app
COPY . .

# No npm install needed — zero external dependencies (see README).
RUN mkdir -p data/uploads

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
