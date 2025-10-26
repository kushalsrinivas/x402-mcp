import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

// x402 Configuration
const X402_CONFIG = {
  payTo: "0x243E0B615BfEa0f315109b8b415e3D6b9c3131F7" as `0x${string}`,
  network: "avalanche" as const,
  facilitatorUrl: "https://facilitator.x402.org",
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
];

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
        name: "avalanche",
        displayName: "Avalanche C-Chain",
        chainId: 43114,
        currency: "AVAX",
        stablecoin: "USDC",
      },
      {
        name: "avalanche-fuji",
        displayName: "Avalanche Fuji Testnet",
        chainId: 43113,
        currency: "AVAX",
        stablecoin: "USDC",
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
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("x402-mcp Server running on stdio");
  console.error(`Configured for network: ${X402_CONFIG.network}`);
  console.error(`Payment address: ${X402_CONFIG.payTo}`);
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});

