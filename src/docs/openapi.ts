import type { JsonObject } from "swagger-ui-express";

const errorSchema = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", example: "VALIDATION" },
        message: { type: "string", example: "Check the submitted fields." },
        details: { description: "Present on validation failures." },
      },
    },
  },
} as const;

const seller = {
  type: "object",
  required: ["type", "name"],
  properties: {
    type: { type: "string", enum: ["platform", "agent"] },
    name: { type: "string", example: "Atelier North" },
  },
} as const;

const product = {
  type: "object",
  properties: {
    slug: { type: "string", example: "brass-table-lamp" },
    name: { type: "string", example: "Brass Table Lamp" },
    price: { type: "number", example: 2000 },
    stock: { type: "integer", example: 14 },
    brand: { type: "string", example: "Atelier" },
    category: { type: "string", example: "Home & Living" },
    seller,
    rating: { type: "number", example: 4.8 },
    reviewCount: { type: "integer", example: 24 },
    images: {
      type: "array",
      items: {
        type: "object",
        properties: {
          src: { type: "string" },
          alt: { type: "string" },
        },
      },
    },
    tone: { type: "string" },
    description: { type: "string" },
    specs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          value: { type: "string" },
        },
      },
    },
    reviews: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          author: { type: "string" },
          rating: { type: "integer" },
          title: { type: "string" },
          text: { type: "string" },
          date: { type: "string", example: "2026-09-18" },
        },
      },
    },
    createdAt: { type: "string", example: "2026-08-02" },
    topSeller: { type: "boolean" },
  },
} as const;

const banner = {
  type: "object",
  properties: {
    id: { type: "string" },
    eyebrow: { type: "string" },
    title: { type: "string" },
    text: { type: "string" },
    cta: { type: "string" },
    href: { type: "string" },
    image: { type: "string" },
    imageAlt: { type: "string" },
  },
} as const;

const category = {
  type: "object",
  properties: {
    name: { type: "string", example: "Home & Living" },
    blurb: { type: "string" },
    image: { type: "string" },
    tint: { type: "string", example: "#f7f1e8" },
  },
} as const;

const user = {
  type: "object",
  properties: {
    id: { type: "string" },
    email: { type: "string", format: "email" },
    name: { type: "string" },
    phone: { type: "string", nullable: true },
    role: { type: "string", enum: ["customer", "agent", "admin"] },
    customerId: { type: "string", nullable: true },
    agentId: { type: "string", nullable: true },
    businessName: { type: "string", nullable: true },
    accountStatus: { type: "string", nullable: true, example: "ACTIVE" },
  },
} as const;

const session = {
  type: "object",
  required: ["token", "user"],
  properties: {
    token: { type: "string" },
    user,
  },
} as const;

function ok(description: string, data: object) {
  return {
    description,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["data"],
          properties: { data },
        },
      },
    },
  };
}

const badRequest = { description: "The body failed validation.", content: { "application/json": { schema: errorSchema } } };
const unauthorized = { description: "Missing or invalid token.", content: { "application/json": { schema: errorSchema } } };
const notFound = { description: "Not found.", content: { "application/json": { schema: errorSchema } } };

export const openApiDocument: JsonObject = {
  openapi: "3.0.3",
  info: {
    title: "ShoppingPlace API",
    version: "0.1.0",
    description: [
      "Marketplace API for the storefront, agent console, and owner console.",
      "",
      "Success responses are `{ \"data\": ... }`. Failures are `{ \"error\": { \"code\", \"message\" } }`.",
      "",
      "Seeded password for every demo account: `Password123`.",
      "",
      "- Owner: `owner@shoppingplace.example`",
      "- Customer: `asha@example.com`",
      "- Atelier North: `leela@ateliernorth.example`",
      "- Meadow Textiles: `ishaan@meadow.example`",
      "- Northline: `kabir@northline.example`",
      "",
      "Loom & Co is waiting on activation. Use token `loom-demo-token` with `POST /auth/activate`.",
      "Call login, then Authorize and paste the token for `GET /auth/me`.",
    ].join("\n"),
  },
  servers: [{ url: "/api", description: "This server" }],
  tags: [
    { name: "Health" },
    { name: "Auth" },
    { name: "Catalog" },
    { name: "Store" },
    { name: "Pricing" },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Process and database check",
        responses: {
          "200": ok("The API and database are reachable.", {
            type: "object",
            properties: {
              status: { type: "string", example: "ok" },
              service: { type: "string", example: "shoppingplace-backend" },
              supabase: { type: "string", example: "connected" },
            },
          }),
          "500": { description: "The database check failed.", content: { "application/json": { schema: errorSchema } } },
        },
      },
    },
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a customer",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", minLength: 2, example: "Asha Menon" },
                  email: { type: "string", format: "email", example: "new.customer@example.com" },
                  password: { type: "string", minLength: 8, example: "Password123" },
                  phone: { type: "string", example: "98470 11220" },
                },
              },
            },
          },
        },
        responses: {
          "201": ok("Customer created and signed in.", session),
          "400": badRequest,
          "409": { description: "That email is already registered.", content: { "application/json": { schema: errorSchema } } },
          "429": { description: "Too many attempts.", content: { "application/json": { schema: errorSchema } } },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Sign in as a customer, agent, or owner",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email", example: "asha@example.com" },
                  password: { type: "string", example: "Password123" },
                },
              },
              example: { email: "asha@example.com", password: "Password123" },
            },
          },
        },
        responses: {
          "200": ok("Signed in.", session),
          "400": badRequest,
          "401": { description: "Invalid email or password.", content: { "application/json": { schema: errorSchema } } },
          "429": { description: "Too many attempts.", content: { "application/json": { schema: errorSchema } } },
        },
      },
    },
    "/auth/activate": {
      post: {
        tags: ["Auth"],
        summary: "Activate an agent from a one-time setup link",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["token", "password", "contact", "mobile", "email", "acceptTerms", "payout"],
                properties: {
                  token: { type: "string", example: "loom-demo-token" },
                  password: { type: "string", minLength: 8 },
                  contact: { type: "string" },
                  mobile: { type: "string" },
                  email: { type: "string", format: "email" },
                  acceptTerms: { type: "boolean", enum: [true] },
                  payout: {
                    oneOf: [
                      {
                        type: "object",
                        required: ["mode", "accountName", "accountNumber", "ifsc", "bankName"],
                        properties: {
                          mode: { type: "string", enum: ["BANK"] },
                          accountName: { type: "string" },
                          accountNumber: { type: "string" },
                          ifsc: { type: "string" },
                          bankName: { type: "string" },
                        },
                      },
                      {
                        type: "object",
                        required: ["mode", "upiId"],
                        properties: {
                          mode: { type: "string", enum: ["UPI"] },
                          upiId: { type: "string", example: "loom@okhdfcbank" },
                        },
                      },
                    ],
                  },
                },
              },
              example: {
                token: "loom-demo-token",
                password: "Password123",
                contact: "Rhea Mathew",
                mobile: "98950 66102",
                email: "rhea@loomco.example",
                acceptTerms: true,
                payout: {
                  mode: "UPI",
                  upiId: "loom@okhdfcbank",
                },
              },
            },
          },
        },
        responses: {
          "200": ok("Agent activated and signed in. The setup token cannot be used again.", session),
          "400": { description: "Invalid, used, or expired token, or terms were not accepted.", content: { "application/json": { schema: errorSchema } } },
          "409": { description: "The account or email is already in use.", content: { "application/json": { schema: errorSchema } } },
          "429": { description: "Too many attempts.", content: { "application/json": { schema: errorSchema } } },
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Current user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": ok("The signed-in user.", user),
          "401": unauthorized,
        },
      },
    },
    "/catalog/categories": {
      get: {
        tags: ["Catalog"],
        summary: "Category tiles",
        responses: {
          "200": ok("Categories in display order.", { type: "array", items: category }),
        },
      },
    },
    "/catalog/products": {
      get: {
        tags: ["Catalog"],
        summary: "Listed products",
        description: "Filters match the storefront catalog. Out-of-stock products are hidden when store settings say so.",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" }, description: "Matches name, brand, or category." },
          { name: "category", in: "query", schema: { type: "string", example: "Home & Living" } },
          { name: "brand", in: "query", schema: { type: "string", example: "Atelier" } },
          { name: "seller", in: "query", schema: { type: "string" }, description: "`Platform`, an agent business name, or omit for all." },
          { name: "minRating", in: "query", schema: { type: "number", example: 4 } },
          { name: "minPrice", in: "query", schema: { type: "number" } },
          { name: "maxPrice", in: "query", schema: { type: "number" } },
          {
            name: "sort",
            in: "query",
            schema: { type: "string", enum: ["relevance", "price-asc", "price-desc", "newest", "rating"], default: "relevance" },
          },
        ],
        responses: {
          "200": ok("Matching products plus the filter lists.", {
            type: "object",
            properties: {
              products: { type: "array", items: product },
              total: { type: "integer" },
              filters: {
                type: "object",
                properties: {
                  categories: { type: "array", items: { type: "string" } },
                  brands: { type: "array", items: { type: "string" } },
                  sellers: { type: "array", items: { type: "string" } },
                },
              },
            },
          }),
        },
      },
    },
    "/catalog/products/{slug}": {
      get: {
        tags: ["Catalog"],
        summary: "Product detail",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string", example: "brass-table-lamp" } }],
        responses: {
          "200": ok("A listed product.", product),
          "404": notFound,
        },
      },
    },
    "/store/home": {
      get: {
        tags: ["Store"],
        summary: "Homepage payload",
        responses: {
          "200": ok("Brand, banners, featured products, collections, and categories.", {
            type: "object",
            properties: {
              brandName: { type: "string", example: "ShoppingPlace" },
              commissionPercent: { type: "number", example: 12 },
              holdDays: { type: "integer", example: 7 },
              priceThresholdPercent: { type: "number", example: 15 },
              coolingPeriodDays: { type: "integer", example: 30 },
              showOutOfStock: { type: "boolean" },
              banners: { type: "array", items: banner },
              featured: { type: "array", items: product },
              collections: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    eyebrow: { type: "string" },
                    title: { type: "string" },
                    products: { type: "array", items: product },
                  },
                },
              },
              categories: { type: "array", items: category },
            },
          }),
          "500": { description: "Store settings have not been seeded.", content: { "application/json": { schema: errorSchema } } },
        },
      },
    },
    "/store/settings": {
      get: {
        tags: ["Store"],
        summary: "Store rules used by the storefront",
        responses: {
          "200": ok("Settings, banners, featured slugs, and collections.", {
            type: "object",
            properties: {
              brandName: { type: "string" },
              commissionPercent: { type: "number" },
              holdDays: { type: "integer", enum: [5, 6, 7] },
              priceThresholdPercent: { type: "number" },
              coolingPeriodDays: { type: "integer" },
              showOutOfStock: { type: "boolean" },
              banners: { type: "array", items: banner },
              featuredSlugs: { type: "array", items: { type: "string" } },
              collections: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    eyebrow: { type: "string" },
                    title: { type: "string" },
                    slugs: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          }),
        },
      },
    },
    "/pricing/quote": {
      post: {
        tags: ["Pricing"],
        summary: "Price a cart",
        description: "Applies a promo when the code matches, then shipping: ₹80 under ₹5,000 of merchandise after discount, otherwise free. Seeded codes are `SAVE100` and `ATELIER10`.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["items"],
                properties: {
                  code: { type: "string", example: "SAVE100" },
                  items: {
                    type: "array",
                    minItems: 1,
                    items: {
                      type: "object",
                      required: ["name", "seller", "sellerType", "qty", "unit"],
                      properties: {
                        name: { type: "string" },
                        seller: { type: "string" },
                        sellerType: { type: "string", enum: ["platform", "agent"] },
                        qty: { type: "integer", minimum: 1 },
                        unit: { type: "number", minimum: 0 },
                      },
                    },
                  },
                },
              },
              example: {
                code: "SAVE100",
                items: [
                  { name: "Brass Table Lamp", seller: "Atelier North", sellerType: "agent", qty: 1, unit: 2000 },
                  { name: "Gift Box", seller: "ShoppingPlace", sellerType: "platform", qty: 1, unit: 300 },
                ],
              },
            },
          },
        },
        responses: {
          "200": ok("Priced lines, seller groups, and totals. A bad code returns 200 with `promoError`.", {
            type: "object",
            properties: {
              lines: { type: "array", items: { type: "object" } },
              groups: { type: "array", items: { type: "object" } },
              merchandise: { type: "number", example: 2300 },
              discount: { type: "number", example: 100 },
              shipping: { type: "number", example: 80 },
              total: { type: "number", example: 2280 },
              promoLabel: { type: "string" },
              promoError: { type: "string" },
            },
          }),
          "400": badRequest,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
};
