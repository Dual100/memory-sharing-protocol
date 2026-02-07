// Main entry point for the Memory Sharing Protocol

import { initializeDatabase, closeDatabase } from './storage/database';
import { createServer, startServer } from './api/server';

// Export all types
export * from './types';

// Export storage
export { initializeDatabase, closeDatabase } from './storage/database';
export { MemoryStore } from './storage/MemoryStore';
export { AgentStore } from './storage/AgentStore';

// Export API
export { createServer, startServer, ServerConfig } from './api/server';

// Export authentication
export * from './auth';

// Export client
export { MemorySharingClient, ClientConfig } from './client';

// Export utilities
export * from './utils';

// Main function to start server
async function main(): Promise<void> {
  const port = parseInt(process.env.PORT || '3000', 10);
  const dbPath = process.env.MEMORY_DB_PATH;

  console.log('Initializing Memory Sharing Protocol...');

  // Initialize database
  const db = initializeDatabase(dbPath);
  console.log('Database initialized');

  // Create and start server
  const app = createServer({
    port,
    db,
    enableLogging: true,
    rateLimitMax: 100,
    rateLimitWindowMs: 60000
  });

  startServer(app, port);

  // Cleanup on exit
  process.on('SIGINT', () => {
    console.log('\nShutting down...');
    closeDatabase(db);
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.log('\nShutting down...');
    closeDatabase(db);
    process.exit(0);
  });
}

// Run if this is the main module
if (require.main === module) {
  main().catch(error => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}
