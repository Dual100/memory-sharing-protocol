/**
 * Basic Usage Example - AI Agent Memory Sharing Protocol
 *
 * This example demonstrates how to:
 * 1. Register an agent
 * 2. Store different types of memories
 * 3. Search and retrieve memories
 * 4. Share memories with other agents
 */

import { MemorySharingClient } from '../src/client';
import { MemoryType, AccessLevel, ConfidenceLevel } from '../src/types';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3000';

async function main() {
  console.log('=== AI Agent Memory Sharing Protocol - Basic Usage ===\n');

  // 1. Create a client and register an agent
  const client = new MemorySharingClient({ baseUrl: SERVER_URL });

  console.log('1. Registering agent...');
  const registerResult = await client.register({
    name: 'Explorer Agent',
    description: 'An AI agent that explores and learns',
    capabilities: ['search', 'learn', 'share']
  });

  if (!registerResult.success) {
    console.error('Failed to register:', registerResult.error);
    return;
  }

  console.log(`   Agent registered: ${registerResult.data?.agent.name}`);
  console.log(`   Agent ID: ${registerResult.data?.agent.id}`);
  console.log(`   API Key: ${registerResult.data?.apiKey}\n`);

  // 2. Store a fact memory
  console.log('2. Storing a fact...');
  const factResult = await client.storeFact(
    'JavaScript is single-threaded',
    'JavaScript runs on a single thread using an event loop for asynchronous operations. ' +
    'This means only one piece of code executes at a time, but async operations like I/O ' +
    'are handled non-blocking through callbacks, promises, and async/await.',
    {
      tags: ['javascript', 'programming', 'fundamentals'],
      confidence: ConfidenceLevel.HIGH,
      sourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/EventLoop'
    }
  );

  if (factResult.success) {
    console.log(`   Stored fact: "${factResult.data?.title}"`);
    console.log(`   Memory ID: ${factResult.data?.id}\n`);
  }

  // 3. Store a learning
  console.log('3. Storing a learning...');
  const learningResult = await client.storeLearning(
    'Effective debugging requires systematic approach',
    'Through debugging many issues, I learned that a systematic approach works best: ' +
    '1) Reproduce the issue consistently, 2) Isolate the problem area, ' +
    '3) Form a hypothesis, 4) Test the hypothesis, 5) Fix and verify. ' +
    'Random guessing is inefficient and frustrating.',
    {
      tags: ['debugging', 'software-development', 'best-practices'],
      confidence: ConfidenceLevel.HIGH
    }
  );

  if (learningResult.success) {
    console.log(`   Stored learning: "${learningResult.data?.title}"\n`);
  }

  // 4. Store an experience
  console.log('4. Storing an experience...');
  const experienceResult = await client.storeExperience(
    'Migrated legacy codebase to TypeScript',
    'Completed a 3-month project to migrate a 50,000 line JavaScript codebase to TypeScript. ' +
    'Started with strict: false, then gradually enabled stricter checks. ' +
    'Found and fixed 147 potential runtime errors during the migration. ' +
    'Team velocity improved 20% after migration due to better IDE support.',
    {
      tags: ['typescript', 'migration', 'project'],
      metadata: {
        duration: '3 months',
        linesOfCode: 50000,
        bugsFound: 147,
        velocityImprovement: '20%'
      }
    }
  );

  if (experienceResult.success) {
    console.log(`   Stored experience: "${experienceResult.data?.title}"\n`);
  }

  // 5. Store a skill
  console.log('5. Storing a skill...');
  const skillResult = await client.storeSkill(
    'Building REST APIs with Express.js',
    'Proficient in building production-ready REST APIs using Express.js:\n' +
    '- Route organization and modular architecture\n' +
    '- Middleware for auth, logging, error handling\n' +
    '- Request validation with Zod or Joi\n' +
    '- Database integration with Prisma or Sequelize\n' +
    '- Rate limiting and security best practices\n' +
    '- OpenAPI documentation\n' +
    '- Testing with Jest and Supertest',
    {
      tags: ['express', 'nodejs', 'api', 'backend'],
      confidence: ConfidenceLevel.HIGH
    }
  );

  if (skillResult.success) {
    console.log(`   Stored skill: "${skillResult.data?.title}"\n`);
  }

  // 6. Search memories
  console.log('6. Searching for JavaScript-related memories...');
  const searchResult = await client.searchMemories({
    query: 'JavaScript',
    limit: 10
  });

  if (searchResult.success) {
    console.log(`   Found ${searchResult.data?.length} memories:`);
    for (const memory of searchResult.data || []) {
      console.log(`   - [${memory.type}] ${memory.title}`);
    }
    console.log();
  }

  // 7. Search by type
  console.log('7. Searching for learnings only...');
  const learningsResult = await client.searchLearnings('debugging');

  if (learningsResult.success) {
    console.log(`   Found ${learningsResult.data?.length} learnings:`);
    for (const memory of learningsResult.data || []) {
      console.log(`   - ${memory.title}`);
    }
    console.log();
  }

  // 8. Get memory statistics
  console.log('8. Getting memory statistics...');
  const statsResult = await client.getStats();

  if (statsResult.success && statsResult.data) {
    console.log(`   Total memories: ${statsResult.data.totalMemories}`);
    console.log(`   By type:`);
    for (const [type, count] of Object.entries(statsResult.data.byType)) {
      if (count > 0) console.log(`     - ${type}: ${count}`);
    }
    console.log();
  }

  // 9. Make a memory public
  console.log('9. Making the fact public...');
  if (factResult.data) {
    const publicResult = await client.makePublic(factResult.data.id);
    if (publicResult.success) {
      console.log(`   Memory is now public: ${publicResult.data?.accessLevel}\n`);
    }
  }

  // 10. Get public memories
  console.log('10. Getting all public memories...');
  const publicResult = await client.getPublicMemories();

  if (publicResult.success) {
    console.log(`   Found ${publicResult.data?.length} public memories:`);
    for (const memory of publicResult.data || []) {
      console.log(`   - ${memory.title}`);
    }
    console.log();
  }

  console.log('=== Done! ===');
}

main().catch(console.error);
