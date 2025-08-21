import { Client } from 'typesense'

// initialize the typesense client
const client = new Client({
  nodes: [
    {
      host: 'localhost',
      port: 8108,
      protocol: 'http',
    },
  ],
  apiKey: 'your-api-key',
  numRetries: 3,
  connectionTimeoutSeconds: 10,
  logLevel: 'debug',
})
