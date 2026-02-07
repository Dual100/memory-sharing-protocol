/**
 * Standalone Server Example
 *
 * Run this to start the Memory Sharing Protocol server.
 * Then use the client examples or curl to interact with it.
 */

import { initializeDatabase, closeDatabase } from '../src/storage/database';
import { createServer, startServer } from '../src/api/server';

const PORT = parseInt(process.env.PORT || '3000', 10);
const DB_PATH = process.env.MEMORY_DB_PATH || './data/memories.db';

console.log('=== AI Agent Memory Sharing Protocol Server ===\n');
console.log(`Starting server on port ${PORT}...`);
console.log(`Database path: ${DB_PATH}\n`);

// Initialize database
const db = initializeDatabase(DB_PATH);
console.log('Database initialized');

// Create Express app
const app = createServer({
  port: PORT,
  db,
  enableLogging: true,
  rateLimitMax: 100,
  rateLimitWindowMs: 60000
});

// Start server
startServer(app, PORT);

console.log('\nExample curl commands:\n');
console.log('# Register a new agent');
console.log(`curl -X POST http://localhost:${PORT}/agents/register \\`);
console.log(`  -H "Content-Type: application/json" \\`);
console.log(`  -d '{"name": "My Agent", "description": "A test agent"}'\n`);

console.log('# Create a memory (replace YOUR_API_KEY)');
console.log(`curl -X POST http://localhost:${PORT}/memories \\`);
console.log(`  -H "Content-Type: application/json" \\`);
console.log(`  -H "X-API-Key: YOUR_API_KEY" \\`);
console.log(`  -d '{"type": "fact", "title": "Test", "content": "Test content"}'\n`);

console.log('# Search memories');
console.log(`curl -X POST http://localhost:${PORT}/memories/search \\`);
console.log(`  -H "Content-Type: application/json" \\`);
console.log(`  -H "X-API-Key: YOUR_API_KEY" \\`);
console.log(`  -d '{"query": "test"}'\n`);

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down server...');
  closeDatabase(db);
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nShutting down server...');
  closeDatabase(db);
  process.exit(0);
});
