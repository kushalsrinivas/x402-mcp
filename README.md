# x402-mcp

A TypeScript MCP (Model Context Protocol) Server for interacting with the x402 Payment Protocol.

## Overview

This MCP server provides tools to interact with the x402 payment protocol, allowing AI assistants and other MCP clients to create payment requests, check payment statuses, and manage cryptocurrency payments on Avalanche network. It's built with TypeScript, uses the official MCP SDK, and integrates with the x402-express package.

## Features

### x402 Payment Tools

- **x402_create_payment_request**: Create a new payment request with specified price and details
- **x402_check_payment_status**: Check the status of an existing payment request
- **x402_get_config**: Get the current x402 configuration (payment address, network, facilitator URL)
- **x402_list_networks**: List available networks for x402 payments (Avalanche C-Chain, Avalanche Fuji)

### Configuration

- **Payment Address**: `0xB18F04b407464CB376eC029Ce5b7f114b1Efa182`
- **Network**: Avalanche C-Chain
- **Facilitator URL**: `https://facilitator.x402.org`

## Installation

```bash
npm install
```

## Development

Run the server in development mode with hot reload:

```bash
npm run dev
```

## Build

Compile TypeScript to JavaScript:

```bash
npm run build
```

## Production

Run the compiled server:

```bash
npm start
```

## Project Structure

```
x402-mcp/
├── src/
│   └── index.ts          # Main MCP server implementation
├── dist/                 # Compiled JavaScript output
├── package.json          # Dependencies and scripts
├── tsconfig.json         # TypeScript configuration
├── .gitignore           # Git ignore rules
└── README.md            # This file
```

## Usage with MCP Clients

### Configuration

Add this server to your MCP client configuration (e.g., Claude Desktop):

```json
{
  "mcpServers": {
    "x402-mcp": {
      "command": "node",
      "args": ["/path/to/x402-mcp/dist/index.js"]
    }
  }
}
```

For development:

```json
{
  "mcpServers": {
    "x402-mcp": {
      "command": "npm",
      "args": ["run", "dev"],
      "cwd": "/path/to/x402-mcp"
    }
  }
}
```

### Example Tool Calls

#### Create Payment Request

```json
{
  "name": "x402_create_payment_request",
  "arguments": {
    "price": "$0.50",
    "description": "Access to premium API endpoint",
    "resource": "/api/premium/data",
    "maxTimeoutSeconds": 120
  }
}
```

**Response:**

```json
{
  "success": true,
  "message": "Payment request created successfully",
  "data": {
    "paymentId": "x402_1234567890_abc123",
    "paymentUrl": "https://facilitator.x402.org/pay?id=...",
    "price": "$0.50",
    "network": "avalanche",
    "payTo": "0xB18F04b407464CB376eC029Ce5b7f114b1Efa182",
    "description": "Access to premium API endpoint",
    "expiresAt": "2024-01-01T12:02:00.000Z"
  }
}
```

#### Check Payment Status

```json
{
  "name": "x402_check_payment_status",
  "arguments": {
    "paymentId": "x402_1234567890_abc123"
  }
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "paymentId": "x402_1234567890_abc123",
    "status": "pending",
    "paid": false,
    "price": "$0.50",
    "network": "avalanche",
    "createdAt": "2024-01-01T12:00:00.000Z",
    "expiresAt": "2024-01-01T12:02:00.000Z"
  }
}
```

#### Get Configuration

```json
{
  "name": "x402_get_config",
  "arguments": {}
}
```

**Response:**

```json
{
  "success": true,
  "message": "Current x402 configuration",
  "data": {
    "payTo": "0xB18F04b407464CB376eC029Ce5b7f114b1Efa182",
    "network": "avalanche",
    "facilitatorUrl": "https://facilitator.x402.org"
  }
}
```

#### List Networks

```json
{
  "name": "x402_list_networks",
  "arguments": {}
}
```

**Response:**

```json
{
  "success": true,
  "message": "Available networks for x402 payments",
  "data": [
    {
      "name": "avalanche",
      "displayName": "Avalanche C-Chain",
      "chainId": 43114,
      "currency": "AVAX",
      "stablecoin": "USDC"
    },
    {
      "name": "avalanche-fuji",
      "displayName": "Avalanche Fuji Testnet",
      "chainId": 43113,
      "currency": "AVAX",
      "stablecoin": "USDC"
    }
  ]
}
```

## Error Handling

The server includes comprehensive error handling:

- **Payment not found**: Returns error when checking status of non-existent payment
- **Invalid payment status**: Prevents operations on payments in wrong state
- **Expired payments**: Automatically marks pending payments as expired
- **Invalid arguments**: Validates using Zod schemas with detailed error messages

## Technology Stack

- **TypeScript**: Type-safe development
- **Node.js**: Runtime environment
- **MCP SDK**: Official Model Context Protocol SDK
- **x402-express**: x402 Payment Protocol integration
- **Zod**: Runtime type validation

## How x402 Protocol Works

The x402 protocol is a standard for HTTP-based cryptocurrency payments. This MCP server:

1. **Creates Payment Requests**: Generates unique payment IDs and URLs for resources
2. **Tracks Payment Status**: Monitors pending, paid, and expired payment states
3. **Manages Timeouts**: Automatically expires payment requests after specified duration
4. **Network Integration**: Works with Avalanche C-Chain and Avalanche Fuji testnet

### Payment Flow

1. Call `x402_create_payment_request` with price and details
2. Server returns a payment URL and unique payment ID
3. User completes payment through the payment URL
4. Call `x402_check_payment_status` to verify payment completion
5. Grant access to resource once payment is confirmed

## Use Cases

- **AI API Monetization**: Charge for expensive AI model inference calls
- **Content Paywalls**: Gate premium content behind cryptocurrency payments
- **Micro-transactions**: Enable small payments for individual API calls
- **Resource Access Control**: Manage access to computational resources

## Customization

You can customize the x402 configuration in `src/index.ts`:

```typescript
const X402_CONFIG = {
  payTo: "0xYourAddress", // Your receiving wallet address
  network: "avalanche", // "avalanche" or "avalanche-fuji"
  facilitatorUrl: "https://facilitator.x402.org",
};
```

## Resources

- [x402 Protocol Documentation](https://x402.org)
- [x402-express Package](https://www.npmjs.com/package/x402-express)
- [Avalanche Network](https://www.avax.network)
- [MCP SDK Documentation](https://modelcontextprotocol.io)

## License

MIT
