import { PrismaClient } from "@prisma/client";

declare global {
  var prismaGlobal: PrismaClient;
}

// Enhanced connection pool configuration for production stability
// Connection pool parameters are set via DATABASE_URL environment variable:
// - connection_limit: Maximum number of connections in the pool (recommended: 20-50 for production)
// - pool_timeout: How long to wait for a connection (recommended: 20-30 seconds)
// - connect_timeout: Connection establishment timeout (recommended: 30-60 seconds)
//
// Example optimized DATABASE_URL with pool settings:
// postgresql://user:pass@host:5432/db?connection_limit=25&pool_timeout=30&connect_timeout=60

// Optimized Prisma client configuration for connection pool management
const createPrismaClient = () => new PrismaClient({
  // Enhanced transaction options for better reliability
  transactionOptions: {
    maxWait: 30000, // 30 seconds max wait for transaction to start
    timeout: 60000, // 60 seconds timeout for transaction completion
    isolationLevel: 'ReadCommitted', // Optimal isolation level for most operations
  },
  // Connection management options
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  // Datasource configuration for connection pooling
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

if (process.env.NODE_ENV !== "production") {
  if (!global.prismaGlobal) {
    global.prismaGlobal = createPrismaClient();
  }
}

const prisma = global.prismaGlobal ?? createPrismaClient();

// Graceful shutdown handling to properly close database connections
const gracefulShutdown = () => {
  prisma.$disconnect()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      process.exit(1);
    });
};

// Handle process termination signals
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
process.on('beforeExit', gracefulShutdown);

export default prisma;
