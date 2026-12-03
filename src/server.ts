import fastify from 'fastify';

const server = fastify({ logger: true });

server.get('/health', async () => ({ status: 'ok' }));

try {
  await server.listen({ port: 3000, host: '127.0.0.1' });
} catch (error) {
  server.log.error(error);
  process.exit(1);
}
