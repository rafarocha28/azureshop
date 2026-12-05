const config = require('./config');
const { createRepository } = require('./db');
const { createApp } = require('./app');

async function main() {
  const repository = await createRepository();
  const server = createApp(repository).listen(config.port, '0.0.0.0', () => {
    console.log(`Imersão Arquiteto Azure disponível na porta ${config.port} (${repository.provider}).`);
  });
  let shuttingDown = false;
  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExit = setTimeout(async () => {
      try { await repository.close(); } finally { process.exit(1); }
    }, 10000);
    forceExit.unref();
    server.close(async () => {
      clearTimeout(forceExit);
      try { await repository.close(); } finally { process.exit(0); }
    });
    server.closeIdleConnections?.();
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => { console.error(error); process.exit(1); });
