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
const forbidden = { description: "The signed-in role cannot use this route.", content: { "application/json": { schema: errorSchema } } };
const notFound = { description: "Not found.", content: { "application/json": { schema: errorSchema } } };
const bearer = [{ bearerAuth: [] }];

function jsonBody(schema: object, example?: object) {
  return {
    required: true,
    content: {
      "application/json": {
        schema,
        ...(example ? { example } : {}),
      },
    },
  };
}

function pathParam(name: string, example: string) {
  return { name, in: "path", required: true, schema: { type: "string", example } };
}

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
      "Call login, then Authorize and paste the token.",
      "Customer routes use a customer token. Agent routes use an agent token. Owner routes use the owner token.",
    ].join("\n"),
  },
  servers: [{ url: "/api", description: "This server" }],
  tags: [
    { name: "Health" },
    { name: "Auth" },
    { name: "Catalog" },
    { name: "Store" },
    { name: "Pricing" },
    { name: "Checkout" },
    { name: "Account" },
    { name: "Applications" },
    { name: "Agent" },
    { name: "Admin" },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Ops check for the process, database, and Supabase",
        description: "No storefront, agent, or owner screen calls this route.",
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
    "/store/newsletter": {
      post: {
        tags: ["Store"],
        summary: "Subscribe an email to store news",
        requestBody: jsonBody(
          { type: "object", required: ["email"], properties: { email: { type: "string", format: "email", example: "asha@example.com" } } },
        ),
        responses: { "201": ok("Subscribed.", { type: "object" }), "200": ok("This email was already subscribed.", { type: "object" }), "400": badRequest },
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
        summary: "Price a cart from client line prices",
        description: "Unused by the storefront. Cart and checkout call `POST /checkout/quote` with slugs so the server reads the live price. This route expects name, seller, sellerType, qty, and unit. Applies a promo when the code matches, then shipping: ₹80 under ₹5,000 of merchandise after discount, otherwise free. Seeded codes are `SAVE100` and `ATELIER10`.",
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
    "/catalog/products/{slug}/reviews": {
      post: {
        tags: ["Catalog"],
        summary: "Leave a review after a captured purchase",
        security: bearer,
        parameters: [pathParam("slug", "brass-table-lamp")],
        requestBody: jsonBody(
          {
            type: "object",
            required: ["rating", "title", "text"],
            properties: {
              rating: { type: "integer", minimum: 1, maximum: 5, example: 5 },
              title: { type: "string", example: "Warm light" },
              text: { type: "string", example: "The brass finish matches the photos." },
            },
          },
        ),
        responses: { "201": ok("Review saved.", { type: "object" }), "400": badRequest, "401": unauthorized, "403": forbidden },
      },
    },
    "/checkout/quote": {
      post: {
        tags: ["Checkout"],
        summary: "Price checkout items from live stock",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["items"],
            properties: {
              code: { type: "string", example: "SAVE100" },
              items: {
                type: "array",
                items: {
                  type: "object",
                  required: ["slug", "qty"],
                  properties: { slug: { type: "string" }, qty: { type: "integer", minimum: 1 } },
                },
              },
            },
          },
          { code: "SAVE100", items: [{ slug: "brass-table-lamp", qty: 1 }, { slug: "gift-box", qty: 1 }] },
        ),
        responses: { "200": ok("Priced cart.", { type: "object" }), "400": badRequest, "409": { description: "A product is unavailable or out of stock." } },
      },
    },
    "/checkout/pay": {
      post: {
        tags: ["Checkout"],
        summary: "Capture payment and create the order",
        description: "Send a customer token to use a saved address. `capture: false` returns 402 and creates no order. Prices and stock are read on the server.",
        security: bearer,
        requestBody: jsonBody(
          {
            type: "object",
            required: ["capture", "items"],
            properties: {
              capture: { type: "boolean", example: true },
              code: { type: "string", example: "SAVE100" },
              items: { type: "array", items: { type: "object", properties: { slug: { type: "string" }, qty: { type: "integer" } } } },
              addressId: { type: "string" },
              name: { type: "string" },
              phone: { type: "string" },
              email: { type: "string", format: "email" },
              lines: { type: "string" },
            },
          },
          { capture: true, code: "SAVE100", items: [{ slug: "gift-box", qty: 1 }], addressId: "home" },
        ),
        responses: {
          "201": ok("Paid parent order with one child per seller.", { type: "object" }),
          "400": badRequest,
          "402": { description: "Payment was not captured. No order was created." },
          "409": { description: "Stock changed before capture." },
        },
      },
    },
    "/account": {
      get: {
        tags: ["Account"],
        summary: "Customer profile and addresses",
        security: bearer,
        responses: { "200": ok("Profile and saved addresses.", { type: "object" }), "401": unauthorized, "403": forbidden },
      },
    },
    "/account/profile": {
      patch: {
        tags: ["Account"],
        summary: "Update customer profile",
        security: bearer,
        requestBody: jsonBody(
          {
            type: "object",
            required: ["name", "email", "phone"],
            properties: {
              name: { type: "string", example: "Asha Menon" },
              email: { type: "string", format: "email", example: "asha@example.com" },
              phone: { type: "string", example: "98470 11220" },
            },
          },
        ),
        responses: { "200": ok("Updated profile.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/account/addresses": {
      post: {
        tags: ["Account"],
        summary: "Save a delivery address",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["name", "phone", "lines"],
          properties: {
            label: { type: "string", example: "Home" },
            name: { type: "string", example: "Asha Menon" },
            phone: { type: "string", example: "98470 11220" },
            lines: { type: "string", example: "14 Rose Lane, Panampilly Nagar, Kochi, Kerala 682036" },
          },
        }),
        responses: { "201": ok("Address saved.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/account/addresses/{id}": {
      delete: {
        tags: ["Account"],
        summary: "Remove a saved address",
        security: bearer,
        parameters: [pathParam("id", "home")],
        responses: { "200": ok("Address removed.", { type: "object" }), "401": unauthorized, "404": notFound },
      },
    },
    "/account/orders": {
      get: {
        tags: ["Account"],
        summary: "Customer order history",
        security: bearer,
        responses: { "200": ok("Captured orders for this customer.", { type: "array", items: { type: "object" } }), "401": unauthorized },
      },
    },
    "/account/orders/{id}": {
      get: {
        tags: ["Account"],
        summary: "Customer order detail",
        security: bearer,
        parameters: [pathParam("id", "SP-20418")],
        responses: { "200": ok("Parent order with seller children.", { type: "object" }), "401": unauthorized, "404": notFound },
      },
    },
    "/checkout/orders/{id}": {
      get: {
        tags: ["Checkout"],
        summary: "Reopen a captured order with the checkout email",
        description: "For a guest who no longer has the checkout tab. The email must match the order. A wrong email returns 404.",
        parameters: [
          pathParam("id", "SP-20418"),
          { name: "email", in: "query", required: true, schema: { type: "string", format: "email" } },
        ],
        responses: { "200": ok("Captured order.", { type: "object" }), "400": badRequest, "404": notFound },
      },
    },
    "/applications": {
      post: {
        tags: ["Applications"],
        summary: "Submit an agent application",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["businessName", "contact", "mobile", "email", "city", "state", "categories", "description", "confirmed"],
            properties: {
              businessName: { type: "string" },
              contact: { type: "string" },
              mobile: { type: "string" },
              email: { type: "string", format: "email" },
              city: { type: "string" },
              state: { type: "string" },
              categories: { type: "array", items: { type: "string" } },
              description: { type: "string" },
              gstin: { type: "string" },
              confirmed: { type: "boolean", enum: [true] },
            },
          },
          {
            businessName: "River Clay",
            contact: "Meera Nair",
            mobile: "98950 10001",
            email: "apply@example.com",
            city: "Kochi",
            state: "Kerala",
            categories: ["Home & Living"],
            description: "Small-batch clay planters fired in Kochi.",
            confirmed: true,
          },
        ),
        responses: { "201": ok("Application submitted.", { type: "object" }), "400": badRequest, "409": { description: "This email already has an open application." } },
      },
    },
    "/applications/{id}": {
      get: {
        tags: ["Applications"],
        summary: "Read an application with its reference and email",
        parameters: [
          pathParam("id", "APP-1838"),
          { name: "email", in: "query", required: true, schema: { type: "string", format: "email" } },
        ],
        responses: { "200": ok("The application.", { type: "object" }), "400": badRequest, "404": notFound },
      },
      patch: {
        tags: ["Applications"],
        summary: "Update an application after information was requested",
        parameters: [pathParam("id", "APP-1838")],
        requestBody: jsonBody({
          type: "object",
          required: ["businessName", "contact", "mobile", "email", "city", "state", "categories", "description"],
          properties: {
            businessName: { type: "string" },
            contact: { type: "string" },
            mobile: { type: "string" },
            email: { type: "string", format: "email" },
            city: { type: "string" },
            state: { type: "string" },
            categories: { type: "array", items: { type: "string" } },
            description: { type: "string" },
            gstin: { type: "string" },
          },
        }),
        responses: { "200": ok("Application returned to Submitted.", { type: "object" }), "400": badRequest, "404": notFound },
      },
    },
    "/agent/overview": {
      get: { tags: ["Agent"], summary: "Agent overview figures", security: bearer, responses: { "200": ok("Sales, commission, payout, and product counts.", { type: "object" }), "401": unauthorized, "403": forbidden } },
    },
    "/agent/products": {
      get: { tags: ["Agent"], summary: "Agent products", security: bearer, responses: { "200": ok("Products owned by the signed-in agent.", { type: "array", items: { type: "object" } }), "401": unauthorized } },
      post: {
        tags: ["Agent"],
        summary: "Create an agent product",
        security: bearer,
        requestBody: jsonBody(
          {
            type: "object",
            required: ["name", "price", "stock", "category", "brand", "description", "submit"],
            properties: {
              name: { type: "string" },
              price: { type: "number" },
              stock: { type: "integer" },
              category: { type: "string", example: "Home & Living" },
              brand: { type: "string" },
              description: { type: "string" },
              submit: { type: "boolean" },
            },
          },
          { name: "Clay Bowl", price: 900, stock: 8, category: "Home & Living", brand: "Atelier", description: "Hand-thrown bowl with a clear glaze.", submit: false },
        ),
        responses: { "201": ok("Draft or pending product.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/agent/products/{id}": {
      patch: {
        tags: ["Agent"],
        summary: "Update stock, price, or title on a live listing",
        security: bearer,
        parameters: [pathParam("id", "PRD-310")],
        requestBody: jsonBody({
          type: "object",
          properties: { stock: { type: "integer" }, price: { type: "number" }, name: { type: "string" } },
        }),
        responses: { "200": ok("Updated listing or a pending revision.", { type: "object" }), "401": unauthorized, "404": notFound },
      },
    },
    "/agent/products/{id}/submit": {
      post: { tags: ["Agent"], summary: "Submit a draft or rejected product", security: bearer, parameters: [pathParam("id", "PRD-312")], responses: { "200": ok("Product is pending approval.", { type: "object" }), "401": unauthorized, "404": notFound } },
    },
    "/agent/orders": {
      get: { tags: ["Agent"], summary: "Agent child orders", security: bearer, responses: { "200": ok("Child orders for this agent.", { type: "array", items: { type: "object" } }), "401": unauthorized } },
    },
    "/agent/orders/{id}/packing-slip": {
      get: { tags: ["Agent"], summary: "Packing slip without payment or commission", security: bearer, parameters: [pathParam("id", "SP-20418-A")], responses: { "200": ok("Ship-to and quantities.", { type: "object" }), "401": unauthorized, "404": notFound } },
    },
    "/agent/orders/{id}/pack": {
      post: { tags: ["Agent"], summary: "Mark a confirmed order packed", security: bearer, parameters: [pathParam("id", "SP-20418-A")], responses: { "200": ok("Order packed.", { type: "object" }), "401": unauthorized, "409": { description: "Order is not confirmed." } } },
    },
    "/agent/orders/{id}/ship": {
      post: {
        tags: ["Agent"],
        summary: "Save courier, tracking, and dispatch date",
        security: bearer,
        parameters: [pathParam("id", "SP-20418-A")],
        requestBody: jsonBody({
          type: "object",
          required: ["courier", "tracking", "dispatchDate"],
          properties: { courier: { type: "string", example: "Delhivery" }, tracking: { type: "string", example: "DLV449201183" }, dispatchDate: { type: "string", example: "2026-10-08" } },
        }),
        responses: { "200": ok("Shipment recorded.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/agent/orders/{id}/cancel": {
      post: { tags: ["Agent"], summary: "Cancel before shipment", security: bearer, parameters: [pathParam("id", "SP-20418-A")], responses: { "200": ok("Cancelled, refunded, and payout voided.", { type: "object" }), "401": unauthorized, "409": { description: "Cancel is available only before shipment." } } },
    },
    "/agent/ledger": {
      get: { tags: ["Agent"], summary: "Agent payout lines and recoveries", security: bearer, responses: { "200": ok("Ledger for this agent.", { type: "object" }), "401": unauthorized } },
    },
    "/agent/profile": {
      get: { tags: ["Agent"], summary: "Agent profile and payout details", security: bearer, responses: { "200": ok("Profile.", { type: "object" }), "401": unauthorized } },
      patch: {
        tags: ["Agent"],
        summary: "Update contacts and payout details",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["contact", "mobile", "email", "payout"],
          properties: {
            contact: { type: "string" },
            mobile: { type: "string" },
            email: { type: "string", format: "email" },
            gstin: { type: "string" },
            payout: { type: "object" },
          },
        }),
        responses: { "200": ok("Saved for the next payout.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/overview": {
      get: {
        tags: ["Admin"],
        summary: "Owner overview",
        security: bearer,
        parameters: [
          { name: "from", in: "query", schema: { type: "string", example: "2026-09-01" } },
          { name: "to", in: "query", schema: { type: "string", example: "2026-12-31" } },
        ],
        responses: { "200": ok("Analytics figures and orders in range.", { type: "object" }), "401": unauthorized, "403": forbidden },
      },
    },
    "/admin/applications": {
      get: {
        tags: ["Admin"],
        summary: "Application queue",
        security: bearer,
        parameters: [{ name: "status", in: "query", schema: { type: "string", enum: ["SUBMITTED", "INFORMATION_REQUESTED", "ACCEPTED_PENDING_ACTIVATION", "REJECTED"], example: "SUBMITTED" } }],
        responses: { "200": ok("Applications.", { type: "array", items: { type: "object" } }), "401": unauthorized },
      },
    },
    "/admin/applications/{id}/decision": {
      post: {
        tags: ["Admin"],
        summary: "Accept, request information, or reject an application",
        security: bearer,
        parameters: [pathParam("id", "APP-1842")],
        requestBody: jsonBody(
          { type: "object", required: ["decision"], properties: { decision: { type: "string", enum: ["accept", "request", "reject"] }, reason: { type: "string" } } },
          { decision: "accept" },
        ),
        responses: { "200": ok("Decision saved. Accept returns a setup token.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/agents": {
      get: { tags: ["Admin"], summary: "Agent directory", security: bearer, responses: { "200": ok("Agent accounts.", { type: "array", items: { type: "object" } }), "401": unauthorized } },
    },
    "/admin/agents/{id}/suspend": {
      post: { tags: ["Admin"], summary: "Suspend an agent and hide live listings", security: bearer, parameters: [pathParam("id", "AGT-014")], responses: { "200": ok("Agent suspended.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/agents/{id}/restore": {
      post: { tags: ["Admin"], summary: "Restore a suspended agent", security: bearer, parameters: [pathParam("id", "AGT-014")], responses: { "200": ok("Agent restored.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/agents/{id}/rate": {
      patch: {
        tags: ["Admin"],
        summary: "Set or clear a commission override",
        security: bearer,
        parameters: [pathParam("id", "AGT-021")],
        requestBody: jsonBody({ type: "object", required: ["rateOverride"], properties: { rateOverride: { type: "number", nullable: true, example: 10 } } }),
        responses: { "200": ok("Override saved for future orders.", { type: "object" }), "401": unauthorized },
      },
    },
    "/admin/agents/{id}/setup-link": {
      post: { tags: ["Admin"], summary: "Resend a 72-hour setup link", security: bearer, parameters: [pathParam("id", "AGT-031")], responses: { "200": ok("New setup token.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/products": {
      get: {
        tags: ["Admin"],
        summary: "Managed products",
        security: bearer,
        parameters: [{ name: "owner", in: "query", schema: { type: "string", enum: ["platform", "agent"] } }],
        responses: { "200": ok("Products.", { type: "array", items: { type: "object" } }), "401": unauthorized },
      },
      post: {
        tags: ["Admin"],
        summary: "Create a platform product",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["name", "price", "stock", "category", "brand", "description", "publish"],
          properties: {
            name: { type: "string" },
            price: { type: "number" },
            stock: { type: "integer" },
            category: { type: "string" },
            brand: { type: "string" },
            description: { type: "string" },
            publish: { type: "boolean" },
          },
        }),
        responses: { "201": ok("Draft or live platform product.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/products/queue": {
      get: { tags: ["Admin"], summary: "Agent products waiting for review", security: bearer, responses: { "200": ok("Pending and revision products.", { type: "array", items: { type: "object" } }), "401": unauthorized } },
    },
    "/admin/products/{id}/decision": {
      post: {
        tags: ["Admin"],
        summary: "Approve or reject an agent submission",
        security: bearer,
        parameters: [pathParam("id", "PRD-331")],
        requestBody: jsonBody({ type: "object", required: ["approve"], properties: { approve: { type: "boolean" }, reason: { type: "string" } } }, { approve: true }),
        responses: { "200": ok("Review saved.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/products/{id}/unpublish": {
      post: { tags: ["Admin"], summary: "Unpublish a live product", security: bearer, parameters: [pathParam("id", "PRD-101")], responses: { "200": ok("Product hidden from the storefront.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/reviews": {
      get: { tags: ["Admin"], summary: "All reviews", security: bearer, responses: { "200": ok("Reviews, including hidden ones.", { type: "array", items: { type: "object" } }), "401": unauthorized } },
    },
    "/admin/reviews/{id}/visibility": {
      post: {
        tags: ["Admin"],
        summary: "Hide or show a review",
        security: bearer,
        parameters: [pathParam("id", "rev-1")],
        requestBody: jsonBody({ type: "object", required: ["hidden"], properties: { hidden: { type: "boolean" } } }),
        responses: { "200": ok("Visibility updated.", { type: "object" }), "401": unauthorized },
      },
    },
    "/admin/orders": {
      get: {
        tags: ["Admin"],
        summary: "Search orders",
        security: bearer,
        parameters: [{ name: "q", in: "query", schema: { type: "string" }, description: "Order id, customer, seller, or payment id." }],
        responses: { "200": ok("Parent orders.", { type: "array", items: { type: "object" } }), "401": unauthorized },
      },
    },
    "/admin/orders/{id}": {
      get: { tags: ["Admin"], summary: "Order detail", security: bearer, parameters: [pathParam("id", "SP-20418")], responses: { "200": ok("Parent order.", { type: "object" }), "401": unauthorized, "404": notFound } },
    },
    "/admin/orders/children/{id}/status": {
      post: {
        tags: ["Admin"],
        summary: "Override fulfillment status",
        security: bearer,
        parameters: [pathParam("id", "SP-20418-A")],
        requestBody: jsonBody({ type: "object", required: ["status"], properties: { status: { type: "string", enum: ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"] } } }),
        responses: { "200": ok("Fulfillment updated.", { type: "object" }), "401": unauthorized },
      },
    },
    "/admin/orders/children/{id}/ship": {
      post: {
        tags: ["Admin"],
        summary: "Mark a child order shipped",
        security: bearer,
        parameters: [pathParam("id", "SP-20418-A")],
        requestBody: jsonBody({ type: "object", required: ["courier", "tracking"], properties: { courier: { type: "string" }, tracking: { type: "string" }, dispatchDate: { type: "string" } } }),
        responses: { "200": ok("Shipment recorded.", { type: "object" }), "401": unauthorized },
      },
    },
    "/admin/orders/children/{id}/refund": {
      post: { tags: ["Admin"], summary: "Refund a child order", security: bearer, parameters: [pathParam("id", "SP-20418-A")], responses: { "200": ok("Cancelled before shipment, or return opened after shipment.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/orders/children/{id}/returned": {
      post: { tags: ["Admin"], summary: "Close a return", security: bearer, parameters: [pathParam("id", "SP-18744-A")], responses: { "200": ok("Return completed.", { type: "object" }), "401": unauthorized } },
    },
    "/admin/ledger": {
      get: {
        tags: ["Admin"],
        summary: "Payout ledger",
        security: bearer,
        parameters: [{ name: "status", in: "query", schema: { type: "string", example: "ELIGIBLE" } }],
        responses: { "200": ok("Payout lines and recoveries.", { type: "object" }), "401": unauthorized },
      },
    },
    "/admin/ledger/settle": {
      post: {
        tags: ["Admin"],
        summary: "Mark eligible payout lines settled",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["payoutIds", "date", "amount", "mode", "utr"],
          properties: {
            payoutIds: { type: "array", items: { type: "string" }, example: ["PAY-19802"] },
            date: { type: "string", example: "2026-10-15" },
            amount: { type: "number", example: 2540 },
            mode: { type: "string", enum: ["NEFT", "IMPS", "RTGS", "UPI"] },
            utr: { type: "string" },
            note: { type: "string" },
          },
        }),
        responses: { "200": ok("Lines settled and open recoveries cleared.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/ledger/settlement": {
      post: {
        tags: ["Admin"],
        summary: "Record a Razorpay settlement note",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["orderId", "date", "reference"],
          properties: { orderId: { type: "string", example: "SP-20418" }, date: { type: "string", example: "2026-10-16" }, reference: { type: "string", example: "setl_20418" } },
        }),
        responses: { "200": ok("Settlement noted on the parent payment.", { type: "object" }), "400": badRequest, "401": unauthorized },
      },
    },
    "/admin/settings": {
      put: {
        tags: ["Admin"],
        summary: "Save store settings",
        security: bearer,
        requestBody: jsonBody({
          type: "object",
          required: ["brandName", "commissionPercent", "holdDays", "priceThresholdPercent", "coolingPeriodDays", "showOutOfStock", "banners", "featuredSlugs"],
          properties: {
            brandName: { type: "string" },
            commissionPercent: { type: "number" },
            holdDays: { type: "integer", enum: [5, 6, 7] },
            priceThresholdPercent: { type: "number" },
            coolingPeriodDays: { type: "integer" },
            showOutOfStock: { type: "boolean" },
            banners: { type: "array", items: { type: "object" } },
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
        responses: { "200": ok("Settings saved.", { type: "object" }), "400": badRequest, "401": unauthorized },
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
