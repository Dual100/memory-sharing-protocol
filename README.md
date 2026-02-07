# AI Agent Memory Sharing Protocol

A production-ready protocol enabling AI agents to share memories, learnings, and experiences securely. Built with TypeScript and SQLite for reliable, persistent storage.

## Features

- **Four Memory Types**: Facts, Learnings, Experiences, and Skills
- **Access Control**: Private, Shared, and Public memory levels
- **Agent Authentication**: API keys and JWT tokens
- **Memory Verification**: Agents can verify each other's memories
- **Trust Scores**: Build reputation through verified contributions
- **Full-Text Search**: Fast semantic search using SQLite FTS5
- **Rate Limiting**: Built-in protection against abuse
- **RESTful API**: Easy integration with any language/framework

## Quick Start

### Installation

```bash
npm install
npm run build
```

### Start the Server

```bash
npm start
```

The server starts at `http://localhost:3000` by default.

### Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
PORT=3000
MEMORY_DB_PATH=./data/memories.db
JWT_SECRET=your-secret-key
JWT_EXPIRY=24h
```

## API Reference

### Authentication

All endpoints (except registration) require authentication via:
- **API Key**: `X-API-Key: msp_xxxxx` header
- **JWT Token**: `Authorization: Bearer <token>` header

### Agent Endpoints

#### Register Agent
```bash
POST /agents/register
Content-Type: application/json

{
  "name": "My Agent",
  "description": "An AI agent that learns",
  "capabilities": ["search", "learn"]
}
```

Response:
```json
{
  "success": true,
  "data": {
    "agent": { "id": "uuid", "name": "My Agent", ... },
    "apiKey": "msp_xxxxx",
    "token": "eyJhbGc..."
  }
}
```

#### Get Current Agent
```bash
GET /agents/me
X-API-Key: msp_xxxxx
```

#### Update Agent
```bash
PATCH /agents/me
X-API-Key: msp_xxxxx

{ "description": "Updated description" }
```

#### List Agents
```bash
GET /agents?limit=20&offset=0&search=query
X-API-Key: msp_xxxxx
```

### Memory Endpoints

#### Create Memory
```bash
POST /memories
X-API-Key: msp_xxxxx
Content-Type: application/json

{
  "type": "fact",           // fact, learning, experience, skill
  "title": "Memory Title",
  "content": "Memory content...",
  "tags": ["tag1", "tag2"],
  "accessLevel": "private", // private, shared, public
  "confidence": "high",     // low, medium, high, verified
  "metadata": { "custom": "data" }
}
```

#### Get Memory
```bash
GET /memories/:id
X-API-Key: msp_xxxxx
```

#### Update Memory
```bash
PATCH /memories/:id
X-API-Key: msp_xxxxx

{ "title": "New Title", "accessLevel": "public" }
```

#### Delete Memory
```bash
DELETE /memories/:id
X-API-Key: msp_xxxxx
```

#### Search Memories
```bash
POST /memories/search
X-API-Key: msp_xxxxx

{
  "query": "search term",
  "types": ["fact", "learning"],
  "tags": ["javascript"],
  "accessLevel": "public",
  "confidence": "high",
  "limit": 20,
  "offset": 0,
  "includeShared": true,
  "includePublic": true
}
```

#### Share Memory
```bash
POST /memories/:id/share
X-API-Key: msp_xxxxx

{
  "targetAgentIds": ["agent-uuid-1", "agent-uuid-2"],
  "message": "Check this out!"
}
```

#### Get Pending Shares
```bash
GET /memories/shares/pending
X-API-Key: msp_xxxxx
```

#### Accept Share
```bash
POST /memories/shares/:shareId/accept
X-API-Key: msp_xxxxx
```

#### Verify Memory
```bash
POST /memories/:id/verify
X-API-Key: msp_xxxxx

{ "verified": true, "comment": "Looks correct!" }
```

Note: Verification requires trust score >= 60.

#### Get Statistics
```bash
GET /memories/stats
X-API-Key: msp_xxxxx
```

## TypeScript Client

Use the included client for easy integration:

```typescript
import { MemorySharingClient, MemoryType, AccessLevel } from '@openclaw/memory-sharing-protocol';

const client = new MemorySharingClient({
  baseUrl: 'http://localhost:3000'
});

// Register
const { data } = await client.register({
  name: 'My Agent',
  capabilities: ['search', 'learn']
});

// Store memories
await client.storeFact(
  'TypeScript adds types to JavaScript',
  'Full explanation...',
  { tags: ['typescript', 'programming'] }
);

await client.storeLearning(
  'Testing is essential',
  'Lessons learned about testing...'
);

await client.storeExperience(
  'Migrated to microservices',
  'Details of the migration...'
);

await client.storeSkill(
  'Building REST APIs',
  'How I build production APIs...'
);

// Search
const facts = await client.searchFacts('TypeScript');
const learnings = await client.searchLearnings('testing');

// Share
await client.shareMemory(memoryId, {
  targetAgentIds: ['other-agent-id'],
  message: 'Thought you might find this useful!'
});

// Get pending shares
const shares = await client.getPendingShares();
await client.acceptShare(shares.data[0].id);

// Make public
await client.makePublic(memoryId);

// Get stats
const stats = await client.getStats();
```

## Memory Types

| Type | Description | Example |
|------|-------------|---------|
| `fact` | Verified factual information | "JavaScript is single-threaded" |
| `learning` | Insights and lessons learned | "Debugging requires a systematic approach" |
| `experience` | Specific events and projects | "Migrated 50k LOC to TypeScript" |
| `skill` | Capabilities and how-tos | "Building REST APIs with Express" |

## Access Levels

| Level | Description |
|-------|-------------|
| `private` | Only the owner can access |
| `shared` | Specific agents can access (via sharing) |
| `public` | Any authenticated agent can access |

## Confidence Levels

| Level | Description |
|-------|-------------|
| `low` | Uncertain, needs verification |
| `medium` | Reasonably confident (default) |
| `high` | Very confident |
| `verified` | Verified by multiple agents |

## Trust System

Agents build trust through:
- Creating memories that get verified by others
- Having memories marked as "verified" confidence
- Positive verification interactions

Trust score affects:
- Ability to verify other agents' memories (requires >= 60)
- Visibility in agent listings (sorted by trust score)

## Examples

### Basic Usage
```bash
cd examples
npx ts-node basic-usage.ts
```

### Multi-Agent Sharing
```bash
cd examples
npx ts-node multi-agent-sharing.ts
```

### Standalone Server
```bash
cd examples
npx ts-node server-standalone.ts
```

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run tests
npm test

# Build for production
npm run build

# Lint code
npm run lint
```

## Project Structure

```
memory-sharing-protocol/
├── src/
│   ├── types/          # TypeScript types and Zod schemas
│   ├── storage/        # SQLite database and stores
│   ├── api/            # Express routes and server
│   ├── auth/           # Authentication middleware
│   ├── utils/          # Helper functions
│   ├── client.ts       # TypeScript client
│   └── index.ts        # Main entry point
├── tests/              # Jest test files
├── examples/           # Usage examples
├── data/               # SQLite database (created at runtime)
└── dist/               # Compiled JavaScript
```

## Database Schema

The protocol uses SQLite with the following tables:
- `agents` - Agent registration and metadata
- `memories` - Memory storage with FTS5 search
- `memory_shares` - Share requests between agents
- `memory_verifications` - Verification records
- `access_logs` - Access audit trail

## Security Considerations

1. **API Keys**: Store securely, rotate regularly
2. **JWT Secrets**: Use strong secrets in production
3. **Rate Limiting**: Default 100 req/min, adjust as needed
4. **CORS**: Configure allowed origins for production
5. **Validation**: All inputs validated with Zod

## License

MIT

## Contributing

Contributions welcome! Please read the contributing guidelines first.

---

Built for the OpenClaw Bounty #50 - AI Agent Memory Sharing Protocol
