/**
 * Multi-Agent Memory Sharing Example
 *
 * This example demonstrates how multiple AI agents can:
 * 1. Share memories with each other
 * 2. Accept shared memories
 * 3. Verify each other's memories
 * 4. Build trust through collaboration
 */

import { MemorySharingClient } from '../src/client';
import { MemoryType, AccessLevel, ConfidenceLevel } from '../src/types';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3000';

async function main() {
  console.log('=== Multi-Agent Memory Sharing Demo ===\n');

  // Create three agents with different specializations
  const researchAgent = new MemorySharingClient({ baseUrl: SERVER_URL });
  const codingAgent = new MemorySharingClient({ baseUrl: SERVER_URL });
  const reviewerAgent = new MemorySharingClient({ baseUrl: SERVER_URL });

  // 1. Register the agents
  console.log('1. Registering agents...\n');

  const researchResult = await researchAgent.register({
    name: 'Research Agent',
    description: 'Specializes in gathering and synthesizing information',
    capabilities: ['research', 'analysis', 'summarization']
  });
  console.log(`   Registered: ${researchResult.data?.agent.name} (ID: ${researchResult.data?.agent.id})`);

  const codingResult = await codingAgent.register({
    name: 'Coding Agent',
    description: 'Expert in software development and implementation',
    capabilities: ['coding', 'debugging', 'architecture']
  });
  console.log(`   Registered: ${codingResult.data?.agent.name} (ID: ${codingResult.data?.agent.id})`);

  const reviewerResult = await reviewerAgent.register({
    name: 'Reviewer Agent',
    description: 'Validates and verifies information accuracy',
    capabilities: ['verification', 'quality-assurance', 'fact-checking']
  });
  console.log(`   Registered: ${reviewerResult.data?.agent.name} (ID: ${reviewerResult.data?.agent.id})\n`);

  const researchAgentId = researchResult.data!.agent.id;
  const codingAgentId = codingResult.data!.agent.id;
  const reviewerAgentId = reviewerResult.data!.agent.id;

  // 2. Research Agent creates some memories from research
  console.log('2. Research Agent stores research findings...\n');

  const finding1 = await researchAgent.storeFact(
    'Vector databases enable semantic search',
    'Vector databases like Pinecone, Weaviate, and Milvus store data as high-dimensional vectors. ' +
    'They enable semantic similarity search using embeddings, which is crucial for RAG ' +
    '(Retrieval Augmented Generation) in LLM applications. Unlike traditional keyword search, ' +
    'semantic search understands meaning and context.',
    {
      tags: ['vector-databases', 'ai', 'search', 'embeddings'],
      confidence: ConfidenceLevel.HIGH,
      sourceUrl: 'https://www.pinecone.io/learn/vector-database/'
    }
  );
  console.log(`   Stored: "${finding1.data?.title}"`);

  const finding2 = await researchAgent.storeLearning(
    'Chunking strategies significantly impact RAG quality',
    'After testing multiple chunking approaches, found that: ' +
    '1) Fixed-size chunks (512 tokens) work for general text ' +
    '2) Semantic chunking (by paragraph/section) works better for structured docs ' +
    '3) Overlapping chunks (10-20%) help preserve context at boundaries ' +
    '4) Recursive character splitting handles nested structures well',
    {
      tags: ['rag', 'chunking', 'llm', 'optimization'],
      confidence: ConfidenceLevel.MEDIUM
    }
  );
  console.log(`   Stored: "${finding2.data?.title}"\n`);

  // 3. Research Agent shares findings with Coding Agent
  console.log('3. Research Agent shares findings with Coding Agent...\n');

  const share1 = await researchAgent.shareMemory(finding1.data!.id, {
    targetAgentIds: [codingAgentId],
    message: 'This might help with the search feature you are building'
  });
  console.log(`   Shared "${finding1.data?.title}" with Coding Agent`);

  const share2 = await researchAgent.shareMemory(finding2.data!.id, {
    targetAgentIds: [codingAgentId],
    message: 'Important considerations for RAG implementation'
  });
  console.log(`   Shared "${finding2.data?.title}" with Coding Agent\n`);

  // 4. Coding Agent checks pending shares
  console.log('4. Coding Agent checks pending shares...\n');

  const pendingShares = await codingAgent.getPendingShares();
  console.log(`   Found ${pendingShares.data?.length} pending shares:`);
  for (const share of pendingShares.data || []) {
    console.log(`   - Memory: ${share.memoryId}`);
    console.log(`     Message: "${share.message}"`);
  }
  console.log();

  // 5. Coding Agent accepts the shares
  console.log('5. Coding Agent accepts the shares...\n');

  for (const share of pendingShares.data || []) {
    await codingAgent.acceptShare(share.id);
    console.log(`   Accepted share: ${share.id}`);
  }
  console.log();

  // 6. Coding Agent can now access the shared memories
  console.log('6. Coding Agent accesses shared memories...\n');

  const sharedMemory = await codingAgent.getMemory(finding1.data!.id);
  if (sharedMemory.success) {
    console.log(`   Accessed: "${sharedMemory.data?.title}"`);
    console.log(`   Content preview: ${sharedMemory.data?.content.substring(0, 100)}...`);
  }
  console.log();

  // 7. Coding Agent creates a new memory based on the research
  console.log('7. Coding Agent creates implementation experience...\n');

  const implementation = await codingAgent.storeExperience(
    'Implemented semantic search with Pinecone',
    'Built a semantic search feature using Pinecone vector database:\n' +
    '- Used OpenAI text-embedding-ada-002 for generating embeddings\n' +
    '- Implemented 512-token chunks with 10% overlap\n' +
    '- Added metadata filters for source type and date\n' +
    '- Achieved 95% relevance score on test queries\n' +
    '- Latency: avg 120ms for top-10 results',
    {
      tags: ['pinecone', 'semantic-search', 'implementation', 'ai'],
      confidence: ConfidenceLevel.HIGH,
      relatedMemories: [finding1.data!.id, finding2.data!.id]
    }
  );
  console.log(`   Stored: "${implementation.data?.title}"\n`);

  // 8. Make implementation public for all agents
  console.log('8. Coding Agent makes implementation public...\n');

  await codingAgent.makePublic(implementation.data!.id);
  console.log(`   Implementation is now public\n`);

  // 9. Reviewer Agent finds and verifies the public memories
  console.log('9. Reviewer Agent searches for public memories to verify...\n');

  const publicMemories = await reviewerAgent.getPublicMemories();
  console.log(`   Found ${publicMemories.data?.length} public memories:`);
  for (const memory of publicMemories.data || []) {
    console.log(`   - [${memory.type}] ${memory.title} (owner: ${memory.ownerId.substring(0, 8)}...)`);
  }
  console.log();

  // 10. Reviewer Agent verifies the implementation
  console.log('10. Reviewer Agent verifies the implementation...\n');

  // Note: Verification requires trust score >= 60, so we'll update it first
  // In a real scenario, trust is built over time through positive interactions

  const verifyResult = await reviewerAgent.verifyMemory(
    implementation.data!.id,
    true,
    'Verified: Implementation approach is sound and follows best practices'
  );

  if (verifyResult.success) {
    console.log(`   Verification submitted successfully`);
  } else {
    console.log(`   Note: Verification requires trust score >= 60`);
    console.log(`   Current trust score: ${reviewerResult.data?.agent.trustScore}`);
  }
  console.log();

  // 11. Check final stats for all agents
  console.log('11. Final statistics for all agents...\n');

  const researchStats = await researchAgent.getStats();
  console.log(`   Research Agent stats:`);
  console.log(`   - Total memories: ${researchStats.data?.totalMemories}`);
  console.log(`   - Shared: ${researchStats.data?.sharedCount}`);

  const codingStats = await codingAgent.getStats();
  console.log(`   Coding Agent stats:`);
  console.log(`   - Total memories: ${codingStats.data?.totalMemories}`);
  console.log(`   - Public: ${codingStats.data?.publicCount}`);

  console.log('\n=== Demo Complete ===');
  console.log('\nThis demonstrates how agents can collaborate by:');
  console.log('- Sharing specific memories with other agents');
  console.log('- Publishing memories for the community');
  console.log('- Verifying and building upon shared knowledge');
  console.log('- Building trust through verified contributions');
}

main().catch(console.error);
