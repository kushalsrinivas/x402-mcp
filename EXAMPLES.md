# x402-mcp Examples

This document provides practical examples of using the x402-mcp hybrid server.

## Quick Start Example

### 1. Start the Server

```bash
npm run dev
```

You should see:

```
✓ Express HTTP server started successfully
✓ x402-mcp Server running on stdio
  Network: base-sepolia
  Payment address: 0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7
  Express port: 4021
  Facilitator: https://x402.org/facilitator
```

### 2. Test the Health Endpoint

The health endpoint is **not protected** and can be accessed without payment:

```bash
curl http://localhost:4021/health
```

Response:

```json
{
  "status": "ok",
  "message": "x402 MCP Express Server is running",
  "protectedEndpoints": [],
  "network": "base-sepolia",
  "payTo": "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7"
}
```

## Example 1: Creating a Weather API

### Step 1: Create the Protected Endpoint (via MCP)

Use an MCP client to call:

```json
{
  "name": "x402_create_protected_endpoint",
  "arguments": {
    "path": "/weather",
    "method": "GET",
    "price": "$0.001",
    "description": "Get current weather data",
    "responseData": {
      "location": "San Francisco",
      "weather": "sunny",
      "temperature": 72,
      "humidity": 45
    }
  }
}
```

### Step 2: Try Accessing Without Payment

```bash
curl http://localhost:4021/weather
```

Response (402 Payment Required):

```json
{
  "error": "Payment required",
  "price": "$0.001",
  "network": "base-sepolia",
  "payTo": "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7",
  "instructions": "Include X-PAYMENT header with payment proof"
}
```

### Step 3: Make Payment and Access

1. User submits USDC payment on Base Sepolia blockchain
2. User retries request with payment proof:

```bash
curl http://localhost:4021/weather \
  -H "X-PAYMENT: <payment-proof-signature>"
```

Response (200 OK):

```json
{
  "location": "San Francisco",
  "weather": "sunny",
  "temperature": 72,
  "humidity": 45
}
```

## Example 2: AI Image Generation API

### Create the Endpoint

```json
{
  "name": "x402_create_protected_endpoint",
  "arguments": {
    "path": "/generate-image",
    "method": "POST",
    "price": "$0.50",
    "description": "Generate AI images from text prompts",
    "responseData": {
      "image_url": "https://example.com/generated-image-123.png",
      "prompt": "A sunset over mountains",
      "model": "stable-diffusion-xl",
      "generated_at": "2024-01-01T12:00:00Z"
    },
    "inputSchema": {
      "type": "object",
      "properties": {
        "prompt": {
          "type": "string",
          "description": "Text description of the image to generate"
        },
        "style": {
          "type": "string",
          "enum": ["realistic", "artistic", "anime"],
          "default": "realistic"
        }
      },
      "required": ["prompt"]
    },
    "outputSchema": {
      "type": "object",
      "properties": {
        "image_url": { "type": "string" },
        "prompt": { "type": "string" },
        "model": { "type": "string" },
        "generated_at": { "type": "string" }
      }
    }
  }
}
```

## Example 3: Multiple Endpoints with Different Prices

Create a tiered API service:

### Free Tier - Hello Endpoint (for testing)

```json
{
  "name": "x402_create_protected_endpoint",
  "arguments": {
    "path": "/hello",
    "method": "GET",
    "price": "$0.0001",
    "description": "Basic hello world endpoint",
    "responseData": { "message": "Hello, World!" }
  }
}
```

### Basic Tier - Stock Quote

```json
{
  "name": "x402_create_protected_endpoint",
  "arguments": {
    "path": "/stock-quote",
    "method": "GET",
    "price": "$0.01",
    "description": "Get current stock quote",
    "responseData": {
      "symbol": "AAPL",
      "price": 175.5,
      "change": 2.3,
      "timestamp": "2024-01-01T12:00:00Z"
    }
  }
}
```

### Premium Tier - Market Analysis

```json
{
  "name": "x402_create_protected_endpoint",
  "arguments": {
    "path": "/market-analysis",
    "method": "GET",
    "price": "$1.00",
    "description": "Comprehensive market analysis with AI insights",
    "responseData": {
      "analysis": "Detailed market analysis...",
      "predictions": [...],
      "risk_score": 7.5
    }
  }
}
```

## Example 4: List and Manage Endpoints

### List All Protected Endpoints

```json
{
  "name": "x402_list_protected_endpoints",
  "arguments": {}
}
```

Response:

```json
{
  "success": true,
  "message": "Found 3 protected endpoint(s)",
  "data": [
    {
      "method": "GET",
      "path": "/weather",
      "price": "$0.001",
      "description": "Get current weather data",
      "url": "http://localhost:4021/weather"
    },
    {
      "method": "POST",
      "path": "/generate-image",
      "price": "$0.50",
      "description": "Generate AI images from text prompts",
      "url": "http://localhost:4021/generate-image"
    },
    {
      "method": "GET",
      "path": "/stock-quote",
      "price": "$0.01",
      "description": "Get current stock quote",
      "url": "http://localhost:4021/stock-quote"
    }
  ]
}
```

### Update Endpoint Price

```json
{
  "name": "x402_update_endpoint_price",
  "arguments": {
    "path": "/weather",
    "method": "GET",
    "newPrice": "$0.002"
  }
}
```

### Check Server Status

```json
{
  "name": "x402_get_express_server_status",
  "arguments": {}
}
```

Response:

```json
{
  "success": true,
  "message": "Express server is running",
  "data": {
    "isRunning": true,
    "port": 4021,
    "network": "base-sepolia",
    "payTo": "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7",
    "facilitatorUrl": "https://x402.org/facilitator",
    "endpointCount": 3,
    "endpoints": [...]
  }
}
```

## Example 5: Using Manual Payment Requests

For custom payment flows outside of HTTP endpoints:

```json
{
  "name": "x402_create_payment_request",
  "arguments": {
    "price": "$5.00",
    "description": "Premium subscription - 1 month",
    "resource": "premium-subscription-monthly",
    "maxTimeoutSeconds": 300
  }
}
```

Response:

```json
{
  "success": true,
  "message": "Payment request created successfully",
  "data": {
    "paymentId": "x402_1234567890_abc123",
    "paymentUrl": "https://x402.org/facilitator/pay?id=...",
    "price": "$5.00",
    "network": "base-sepolia",
    "payTo": "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7",
    "description": "Premium subscription - 1 month",
    "expiresAt": "2024-01-01T12:05:00.000Z"
  }
}
```

Check payment status:

```json
{
  "name": "x402_check_payment_status",
  "arguments": {
    "paymentId": "x402_1234567890_abc123"
  }
}
```

## Testing with curl

### Without Payment (expect 402)

```bash
curl -v http://localhost:4021/weather
```

### With Payment Header

```bash
curl http://localhost:4021/weather \
  -H "X-PAYMENT: <base64-encoded-payment-proof>"
```

### POST Request

```bash
curl -X POST http://localhost:4021/generate-image \
  -H "Content-Type: application/json" \
  -H "X-PAYMENT: <payment-proof>" \
  -d '{"prompt": "A beautiful sunset", "style": "realistic"}'
```

## Integration with x402 Clients

This server works seamlessly with x402 client SDKs:

- **JavaScript/TypeScript**: Use `@coinbase/x402` client SDK
- **Python**: Use `x402` Python client
- **AI Agents**: Agents can automatically handle the 402 flow

The client SDKs automatically:

1. Detect 402 responses
2. Generate payment transactions
3. Submit payments to blockchain
4. Retry requests with payment proof

## Production Checklist

Before deploying to production:

- [ ] Update `payTo` address to your mainnet wallet
- [ ] Change `network` from "base-sepolia" to "base"
- [ ] Set up CDP API keys (see README.md)
- [ ] Update middleware to use `facilitator` instead of URL
- [ ] Test with small amounts first
- [ ] Set up monitoring for payment verification
- [ ] Configure proper error handling
- [ ] Add rate limiting for endpoints
- [ ] Set up logging for payment events

## Need Help?

- [x402 Documentation](https://x402.org)
- [Discord Community](https://discord.gg/invite/cdp)
- [GitHub Issues](https://github.com/coinbase/x402/issues)
