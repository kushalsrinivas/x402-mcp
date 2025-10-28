import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import express, { Express, Request, Response } from "express";
import { paymentMiddleware } from "x402-express";
// import { facilitator } from "@coinbase/x402"; // Uncomment for mainnet
import { Server as HttpServer } from "http";

// x402 Configuration
const X402_CONFIG = {
  payTo: "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7" as `0x${string}`,
  network: "base-sepolia" as const, // Changed to base-sepolia for testnet (or "base" for mainnet)
  facilitatorUrl: "https://x402.org/facilitator", // Testnet facilitator
  expressPort: 4021, // Port for Express server
};

// x402 tool schemas
const CreatePaymentRequestSchema = z.object({
  price: z.string().describe("Price in USD format (e.g., '$0.10', '$1.50')"),
  description: z.string().optional().describe("Description of what the payment is for"),
  resource: z.string().optional().describe("Resource identifier or URL"),
  maxTimeoutSeconds: z.number().optional().describe("Maximum time for payment in seconds (default: 60)"),
});

const CheckPaymentStatusSchema = z.object({
  paymentId: z.string().describe("The payment request ID to check status for"),
});

const CreateProtectedEndpointSchema = z.object({
  path: z.string().describe("The endpoint path (e.g., '/weather', '/api/data')"),
  method: z.enum(["GET", "POST", "PUT", "DELETE"]).describe("HTTP method for the endpoint"),
  price: z.string().describe("Price in USD format (e.g., '$0.10', '$1.50')"),
  description: z.string().optional().describe("Description of what the endpoint provides"),
  responseData: z.record(z.any()).optional().describe("The data to return when payment is verified"),
  inputSchema: z.record(z.any()).optional().describe("JSON schema for input parameters"),
  outputSchema: z.record(z.any()).optional().describe("JSON schema for output response"),
});

const ListProtectedEndpointsSchema = z.object({});

const GetExpressServerStatusSchema = z.object({});

const UpdateEndpointPriceSchema = z.object({
  path: z.string().describe("The endpoint path to update"),
  method: z.enum(["GET", "POST", "PUT", "DELETE"]).describe("HTTP method"),
  newPrice: z.string().describe("New price in USD format"),
});

// Define available tools
const TOOLS: Tool[] = [
  {
    name: "x402_create_payment_request",
    description: "Create an x402 payment request for a resource or service. Returns payment details including the payment URL and request ID.",
    inputSchema: {
      type: "object",
      properties: {
        price: { 
          type: "string", 
          description: "Price in USD format (e.g., '$0.10', '$1.50')" 
        },
        description: { 
          type: "string", 
          description: "Description of what the payment is for" 
        },
        resource: { 
          type: "string", 
          description: "Resource identifier or URL" 
        },
        maxTimeoutSeconds: { 
          type: "number", 
          description: "Maximum time for payment in seconds (default: 60)" 
        },
      },
      required: ["price"],
    },
  },
  {
    name: "x402_check_payment_status",
    description: "Check the status of an x402 payment request using its payment ID",
    inputSchema: {
      type: "object",
      properties: {
        paymentId: { 
          type: "string", 
          description: "The payment request ID to check status for" 
        },
      },
      required: ["paymentId"],
    },
  },
  {
    name: "x402_get_config",
    description: "Get the current x402 configuration including payment address, network, and facilitator URL",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "x402_list_networks",
    description: "List available networks for x402 payments",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "x402_create_protected_endpoint",
    description: "Create a new HTTP endpoint protected by x402 payment middleware. The endpoint will require payment before returning data.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "The endpoint path (e.g., '/weather', '/api/data')"
        },
        method: {
          type: "string",
          enum: ["GET", "POST", "PUT", "DELETE"],
          description: "HTTP method for the endpoint"
        },
        price: {
          type: "string",
          description: "Price in USD format (e.g., '$0.10', '$1.50')"
        },
        description: {
          type: "string",
          description: "Description of what the endpoint provides"
        },
        responseData: {
          type: "object",
          description: "The data to return when payment is verified"
        },
        inputSchema: {
          type: "object",
          description: "JSON schema for input parameters"
        },
        outputSchema: {
          type: "object",
          description: "JSON schema for output response"
        },
      },
      required: ["path", "method", "price"],
    },
  },
  {
    name: "x402_list_protected_endpoints",
    description: "List all protected endpoints registered with the Express server",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "x402_get_express_server_status",
    description: "Get the status of the Express HTTP server including port, running state, and endpoint count",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "x402_update_endpoint_price",
    description: "Update the price for an existing protected endpoint",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "The endpoint path to update"
        },
        method: {
          type: "string",
          enum: ["GET", "POST", "PUT", "DELETE"],
          description: "HTTP method"
        },
        newPrice: {
          type: "string",
          description: "New price in USD format"
        },
      },
      required: ["path", "method", "newPrice"],
    },
  },
];

// Express Server Manager with x402 Integration
class ExpressServerManager {
  private app: Express;
  private server: HttpServer | null = null;
  private isRunning: boolean = false;
  private protectedEndpoints: Map<string, {
    method: string;
    path: string;
    price: string;
    description?: string;
    responseData?: any;
    inputSchema?: any;
    outputSchema?: any;
  }> = new Map();
  private routeConfigs: Record<string, any> = {};

  constructor() {
    this.app = express();
    this.app.use(express.json());
    this.setupDefaultRoutes();
  }

  private setupDefaultRoutes() {
    // Health check endpoint (not protected)
    this.app.get("/health", (_req: Request, res: Response) => {
      res.json({
        status: "ok",
        message: "x402 MCP Express Server is running",
        protectedEndpoints: Array.from(this.protectedEndpoints.values()),
        network: X402_CONFIG.network,
        payTo: X402_CONFIG.payTo,
      });
    });
  }

  private applyPaymentMiddleware() {
    // Apply payment middleware with current route configurations
    if (Object.keys(this.routeConfigs).length > 0) {
      this.app.use(paymentMiddleware(
        X402_CONFIG.payTo,
        this.routeConfigs,
        { url: X402_CONFIG.facilitatorUrl as `${string}://${string}` } // For testnet; use facilitator for mainnet
      ));
    }
  }

  async createProtectedEndpoint(params: {
    path: string;
    method: string;
    price: string;
    description?: string;
    responseData?: any;
    inputSchema?: any;
    outputSchema?: any;
  }): Promise<{
    success: boolean;
    endpoint: string;
    message: string;
    url: string;
  }> {
    const { path, method, price, description, responseData, inputSchema, outputSchema } = params;
    const key = `${method.toUpperCase()} ${path}`;
    const endpointKey = `${method}_${path}`;

    // Check if endpoint already exists
    if (this.protectedEndpoints.has(endpointKey)) {
      throw new Error(`Endpoint ${key} already exists. Use update to modify it.`);
    }

    // Add route configuration for payment middleware
    this.routeConfigs[key] = {
      price,
      network: X402_CONFIG.network,
      config: {
        description: description || `Protected endpoint at ${path}`,
        ...(inputSchema && { inputSchema }),
        ...(outputSchema && { outputSchema }),
      },
    };

    // Store endpoint metadata
    this.protectedEndpoints.set(endpointKey, {
      method: method.toUpperCase(),
      path,
      price,
      description,
      responseData,
      inputSchema,
      outputSchema,
    });

    // Recreate the app with new middleware configuration
    await this.recreateApp();

    const fullUrl = `http://localhost:${X402_CONFIG.expressPort}${path}`;
    
    return {
      success: true,
      endpoint: key,
      message: `Protected endpoint created successfully`,
      url: fullUrl,
    };
  }

  private async recreateApp() {
    // Stop current server if running
    const wasRunning = this.isRunning;
    if (this.isRunning) {
      await this.stop();
    }

    // Create new app instance
    this.app = express();
    this.app.use(express.json());
    
    // Setup default routes first
    this.setupDefaultRoutes();
    
    // Apply payment middleware
    this.applyPaymentMiddleware();

    // Register all protected endpoints
    for (const [, endpoint] of this.protectedEndpoints.entries()) {
      const methodLower = endpoint.method.toLowerCase() as 'get' | 'post' | 'put' | 'delete';
      
      this.app[methodLower](endpoint.path, (_req: Request, res: Response) => {
        const response = endpoint.responseData || {
          message: `This is the protected content for ${endpoint.path}`,
          paid: true,
          timestamp: new Date().toISOString(),
        };
        res.json(response);
      });
    }

    // Restart server if it was running
    if (wasRunning) {
      await this.start();
    }
  }

  async updateEndpointPrice(path: string, method: string, newPrice: string): Promise<{
    success: boolean;
    message: string;
  }> {
    const endpointKey = `${method}_${path}`;
    const endpoint = this.protectedEndpoints.get(endpointKey);

    if (!endpoint) {
      throw new Error(`Endpoint ${method.toUpperCase()} ${path} not found`);
    }

    endpoint.price = newPrice;
    this.protectedEndpoints.set(endpointKey, endpoint);

    // Update route config
    const routeKey = `${method.toUpperCase()} ${path}`;
    if (this.routeConfigs[routeKey]) {
      this.routeConfigs[routeKey].price = newPrice;
    }

    // Recreate app with new configuration
    await this.recreateApp();

    return {
      success: true,
      message: `Price updated to ${newPrice} for ${method.toUpperCase()} ${path}`,
    };
  }

  listEndpoints() {
    return Array.from(this.protectedEndpoints.values()).map(ep => ({
      method: ep.method,
      path: ep.path,
      price: ep.price,
      description: ep.description,
      url: `http://localhost:${X402_CONFIG.expressPort}${ep.path}`,
    }));
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      port: X402_CONFIG.expressPort,
      network: X402_CONFIG.network,
      payTo: X402_CONFIG.payTo,
      facilitatorUrl: X402_CONFIG.facilitatorUrl,
      endpointCount: this.protectedEndpoints.size,
      endpoints: this.listEndpoints(),
    };
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      throw new Error("Express server is already running");
    }

    return new Promise((resolve, reject) => {
      try {
        this.server = this.app.listen(X402_CONFIG.expressPort, () => {
          this.isRunning = true;
          console.error(`Express server listening on port ${X402_CONFIG.expressPort}`);
          resolve();
        });

        this.server.on('error', (error) => {
          this.isRunning = false;
          reject(error);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  async stop(): Promise<void> {
    if (!this.isRunning || !this.server) {
      throw new Error("Express server is not running");
    }

    return new Promise((resolve, reject) => {
      this.server!.close((error) => {
        if (error) {
          reject(error);
        } else {
          this.isRunning = false;
          this.server = null;
          console.error("Express server stopped");
          resolve();
        }
      });
    });
  }
}

// x402 Protocol Handler
class X402Handler {
  private paymentRequests: Map<string, any> = new Map();

  /**
   * Create a new payment request
   */
  async createPaymentRequest(params: {
    price: string;
    description?: string;
    resource?: string;
    maxTimeoutSeconds?: number;
  }): Promise<{
    paymentId: string;
    paymentUrl: string;
    price: string;
    network: string;
    payTo: string;
    description?: string;
    expiresAt: string;
  }> {
    const paymentId = `x402_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const expiresAt = new Date(Date.now() + (params.maxTimeoutSeconds || 60) * 1000).toISOString();
    
    const paymentRequest = {
      paymentId,
      price: params.price,
      description: params.description || "Payment for resource access",
      resource: params.resource || "unnamed-resource",
      network: X402_CONFIG.network,
      payTo: X402_CONFIG.payTo,
      status: "pending",
      createdAt: new Date().toISOString(),
      expiresAt,
      maxTimeoutSeconds: params.maxTimeoutSeconds || 60,
    };

    // Store payment request
    this.paymentRequests.set(paymentId, paymentRequest);

    // Generate payment URL (this would typically come from the facilitator)
    const paymentUrl = `${X402_CONFIG.facilitatorUrl}/pay?id=${paymentId}&amount=${encodeURIComponent(params.price)}&to=${X402_CONFIG.payTo}&network=${X402_CONFIG.network}`;

    return {
      paymentId,
      paymentUrl,
      price: params.price,
      network: X402_CONFIG.network,
      payTo: X402_CONFIG.payTo,
      description: params.description,
      expiresAt,
    };
  }

  /**
   * Check payment status
   */
  async checkPaymentStatus(paymentId: string): Promise<{
    paymentId: string;
    status: string;
    paid: boolean;
    price?: string;
    network?: string;
    createdAt?: string;
    expiresAt?: string;
    paidAt?: string;
    transactionHash?: string;
  }> {
    const payment = this.paymentRequests.get(paymentId);

    if (!payment) {
      throw new Error(`Payment request not found: ${paymentId}`);
    }

    // Check if payment has expired
    const now = new Date();
    const expiresAt = new Date(payment.expiresAt);
    
    if (now > expiresAt && payment.status === "pending") {
      payment.status = "expired";
      this.paymentRequests.set(paymentId, payment);
    }

    return {
      paymentId: payment.paymentId,
      status: payment.status,
      paid: payment.status === "paid",
      price: payment.price,
      network: payment.network,
      createdAt: payment.createdAt,
      expiresAt: payment.expiresAt,
      paidAt: payment.paidAt,
      transactionHash: payment.transactionHash,
    };
  }

  /**
   * Get current configuration
   */
  getConfig() {
    return {
      payTo: X402_CONFIG.payTo,
      network: X402_CONFIG.network,
      facilitatorUrl: X402_CONFIG.facilitatorUrl,
    };
  }

  /**
   * List available networks
   */
  listNetworks() {
    return [
      {
        name: "base",
        displayName: "Base Mainnet",
        chainId: 8453,
        currency: "ETH",
        stablecoin: "USDC",
        isMainnet: true,
      },
      {
        name: "base-sepolia",
        displayName: "Base Sepolia Testnet",
        chainId: 84532,
        currency: "ETH",
        stablecoin: "USDC",
        isMainnet: false,
      },
      {
        name: "avalanche",
        displayName: "Avalanche C-Chain",
        chainId: 43114,
        currency: "AVAX",
        stablecoin: "USDC",
        isMainnet: true,
      },
      {
        name: "avalanche-fuji",
        displayName: "Avalanche Fuji Testnet",
        chainId: 43113,
        currency: "AVAX",
        stablecoin: "USDC",
        isMainnet: false,
      },
      {
        name: "solana",
        displayName: "Solana Mainnet",
        chainId: null,
        currency: "SOL",
        stablecoin: "USDC",
        isMainnet: true,
      },
      {
        name: "solana-devnet",
        displayName: "Solana Devnet",
        chainId: null,
        currency: "SOL",
        stablecoin: "USDC",
        isMainnet: false,
      },
    ];
  }

  /**
   * Simulate payment (for testing purposes)
   */
  simulatePayment(paymentId: string, transactionHash: string): boolean {
    const payment = this.paymentRequests.get(paymentId);
    
    if (!payment) {
      throw new Error(`Payment request not found: ${paymentId}`);
    }

    if (payment.status !== "pending") {
      throw new Error(`Payment is not pending: ${payment.status}`);
    }

    payment.status = "paid";
    payment.paidAt = new Date().toISOString();
    payment.transactionHash = transactionHash;
    this.paymentRequests.set(paymentId, payment);

    return true;
  }
}

// Initialize MCP Server
const server = new Server(
  {
    name: "x402-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const x402Handler = new X402Handler();
const expressManager = new ExpressServerManager();

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: TOOLS,
  };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "x402_create_payment_request": {
        const params = CreatePaymentRequestSchema.parse(args);
        const result = await x402Handler.createPaymentRequest(params);
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: "Payment request created successfully",
                data: result,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_check_payment_status": {
        const { paymentId } = CheckPaymentStatusSchema.parse(args);
        const result = await x402Handler.checkPaymentStatus(paymentId);
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                data: result,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_get_config": {
        const config = x402Handler.getConfig();
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: "Current x402 configuration",
                data: config,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_list_networks": {
        const networks = x402Handler.listNetworks();
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: "Available networks for x402 payments",
                data: networks,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_create_protected_endpoint": {
        const params = CreateProtectedEndpointSchema.parse(args);
        const result = await expressManager.createProtectedEndpoint(params);
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: result.message,
                data: {
                  endpoint: result.endpoint,
                  url: result.url,
                  price: params.price,
                  description: params.description,
                  network: X402_CONFIG.network,
                  payTo: X402_CONFIG.payTo,
                },
              }, null, 2),
            },
          ],
        };
      }

      case "x402_list_protected_endpoints": {
        ListProtectedEndpointsSchema.parse(args);
        const endpoints = expressManager.listEndpoints();
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: `Found ${endpoints.length} protected endpoint(s)`,
                data: endpoints,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_get_express_server_status": {
        GetExpressServerStatusSchema.parse(args);
        const status = expressManager.getStatus();
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: status.isRunning ? "Express server is running" : "Express server is stopped",
                data: status,
              }, null, 2),
            },
          ],
        };
      }

      case "x402_update_endpoint_price": {
        const params = UpdateEndpointPriceSchema.parse(args);
        const result = await expressManager.updateEndpointPrice(
          params.path,
          params.method,
          params.newPrice
        );
        
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                message: result.message,
                data: {
                  path: params.path,
                  method: params.method,
                  newPrice: params.newPrice,
                },
              }, null, 2),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(
        `Invalid arguments: ${error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`
      );
    }
    throw error;
  }
});

// Start the server
async function main() {
  // Start Express server
  try {
    await expressManager.start();
    console.error("✓ Express HTTP server started successfully");
  } catch (error) {
    console.error("⚠ Warning: Could not start Express server:", error);
    console.error("  Express endpoints will not be available until server starts");
  }

  // Start MCP server
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✓ x402-mcp Server running on stdio");
  console.error(`  Network: ${X402_CONFIG.network}`);
  console.error(`  Payment address: ${X402_CONFIG.payTo}`);
  console.error(`  Express port: ${X402_CONFIG.expressPort}`);
  console.error(`  Facilitator: ${X402_CONFIG.facilitatorUrl}`);
  console.error("\n📚 Available tools:");
  console.error("  - Payment Request Management (x402_create_payment_request, x402_check_payment_status)");
  console.error("  - Express Endpoint Management (x402_create_protected_endpoint, x402_list_protected_endpoints)");
  console.error("  - Server Configuration (x402_get_config, x402_get_express_server_status)");
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});

