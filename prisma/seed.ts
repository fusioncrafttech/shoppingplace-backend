import { createHash } from "crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { categoryTiles, products, storefront } from "./data/catalog";

const prisma = new PrismaClient();
const platform = "ShoppingPlace";
const demoPassword = "Password123";
const loomToken = "loom-demo-token";

const agents = [
  {
    id: "AGT-014",
    businessName: "Atelier North",
    contact: "Leela Krishnan",
    mobile: "98470 33021",
    email: "leela@ateliernorth.example",
    city: "Kochi",
    state: "Kerala",
    status: "ACTIVE",
    gstin: "32AABCU9603R1Z1",
    categories: ["Home & Living"],
    payoutMode: "BANK",
    payoutDetail: "XXXX 4412 · Atelier North",
    accountName: "Atelier North",
    accountNumber: "501002344412",
    bankName: "HDFC Bank",
    ifsc: "HDFC0001234",
    withLogin: true,
  },
  {
    id: "AGT-021",
    businessName: "Meadow Textiles",
    contact: "Ishaan Patel",
    mobile: "98240 77810",
    email: "ishaan@meadow.example",
    city: "Ahmedabad",
    state: "Gujarat",
    status: "ACTIVE",
    gstin: "24AABCU9603R1Z8",
    rateOverride: "10",
    categories: ["Fashion"],
    payoutMode: "UPI",
    payoutDetail: "meadow@okhdfcbank",
    upiId: "meadow@okhdfcbank",
    withLogin: true,
  },
  {
    id: "AGT-027",
    businessName: "Northline",
    contact: "Kabir Das",
    mobile: "98110 55290",
    email: "kabir@northline.example",
    city: "Pune",
    state: "Maharashtra",
    status: "ACTIVE",
    gstin: "27AABCU9603R1Z4",
    categories: ["Sports"],
    payoutMode: "BANK",
    payoutDetail: "XXXX 9088 · Northline Sport",
    accountName: "Northline Sport",
    accountNumber: "004405009088",
    bankName: "ICICI Bank",
    ifsc: "ICIC0000456",
    withLogin: true,
  },
  {
    id: "AGT-031",
    businessName: "Loom & Co",
    contact: "Rhea Mathew",
    mobile: "98950 66102",
    email: "rhea@loomco.example",
    city: "Kochi",
    state: "Kerala",
    status: "PENDING_ACTIVATION",
    categories: ["Fashion"],
    payoutMode: "BANK",
    payoutDetail: "Not on file yet",
    withLogin: false,
  },
] as const;

async function clear() {
  await prisma.recovery.deleteMany();
  await prisma.payout.deleteMany();
  await prisma.orderLine.deleteMany();
  await prisma.childOrder.deleteMany();
  await prisma.parentOrder.deleteMany();
  await prisma.collectionItem.deleteMany();
  await prisma.featuredProduct.deleteMany();
  await prisma.collection.deleteMany();
  await prisma.banner.deleteMany();
  await prisma.storeSettings.deleteMany();
  await prisma.review.deleteMany();
  await prisma.productSpec.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.productRevision.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.activationToken.deleteMany();
  await prisma.agentCategory.deleteMany();
  await prisma.agent.deleteMany();
  await prisma.applicationCategory.deleteMany();
  await prisma.agentApplication.deleteMany();
  await prisma.address.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.user.deleteMany();
  await prisma.promoCode.deleteMany();
}

function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function main() {
  await clear();
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  await prisma.user.create({
    data: {
      email: "owner@shoppingplace.example",
      passwordHash,
      name: "ShoppingPlace Owner",
      role: "ADMIN",
    },
  });

  const asha = await prisma.user.create({
    data: {
      email: "asha@example.com",
      passwordHash,
      name: "Asha Menon",
      phone: "98470 11220",
      role: "CUSTOMER",
      customer: {
        create: {
          addresses: {
            create: [
              {
                label: "Home",
                name: "Asha Menon",
                phone: "98470 11220",
                lines: "14 Rose Lane, Panampilly Nagar, Kochi, Kerala 682036",
              },
              {
                label: "Work",
                name: "Asha Menon",
                phone: "98470 11220",
                lines: "3rd floor, Bayview, MG Road, Kochi, Kerala 682016",
              },
            ],
          },
        },
      },
    },
    include: { customer: true },
  });

  const agentIds = new Map<string, string>();
  for (const agent of agents) {
    const user = agent.withLogin
      ? await prisma.user.create({
          data: {
            email: agent.email,
            passwordHash,
            name: agent.contact,
            phone: agent.mobile,
            role: "AGENT",
          },
        })
      : null;

    await prisma.agent.create({
      data: {
        id: agent.id,
        userId: user?.id,
        businessName: agent.businessName,
        contact: agent.contact,
        mobile: agent.mobile,
        email: agent.email,
        city: agent.city,
        state: agent.state,
        status: agent.status,
        gstin: "gstin" in agent ? agent.gstin : null,
        rateOverride: "rateOverride" in agent ? agent.rateOverride : null,
        payoutMode: agent.payoutMode,
        payoutDetail: agent.payoutDetail,
        accountName: "accountName" in agent ? agent.accountName : null,
        accountNumber: "accountNumber" in agent ? agent.accountNumber : null,
        bankName: "bankName" in agent ? agent.bankName : null,
        ifsc: "ifsc" in agent ? agent.ifsc : null,
        upiId: "upiId" in agent ? agent.upiId : null,
        termsAcceptedAt: agent.withLogin ? new Date("2026-08-01T00:00:00.000Z") : null,
        categories: { create: agent.categories.map((category) => ({ category })) },
      },
    });
    agentIds.set(agent.businessName, agent.id);
  }

  await prisma.activationToken.create({
    data: {
      agentId: "AGT-031",
      tokenHash: createHash("sha256").update(loomToken).digest("hex"),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  });

  const applications = [
    {
      id: "APP-1842",
      businessName: "Sable Ceramics",
      contact: "Anika Desai",
      mobile: "98250 44118",
      email: "anika@sable.example",
      city: "Jaipur",
      state: "Rajasthan",
      categories: ["Home & Living"],
      description: "Stoneware tableware in small batches, glazed in-house.",
      gstin: "08AABCU9603R1ZM",
      status: "SUBMITTED",
      submittedAt: new Date("2026-10-14T09:40:00+05:30"),
    },
    {
      id: "APP-1838",
      businessName: "Harbor Home",
      contact: "Farhan Qureshi",
      mobile: "98400 22819",
      email: "farhan@harbor.example",
      city: "Chennai",
      state: "Tamil Nadu",
      categories: ["Home & Living", "Fashion"],
      description: "Throws and cushion covers from a two-loom workshop.",
      status: "INFORMATION_REQUESTED",
      submittedAt: new Date("2026-10-11T16:05:00+05:30"),
      reason: "Please add a GSTIN or confirm that you are not registered, and name the city you ship from.",
    },
    {
      id: "APP-1810",
      businessName: "Paper Kite",
      contact: "Nayantara Rao",
      mobile: "98860 11024",
      email: "naya@paperkite.example",
      city: "Bengaluru",
      state: "Karnataka",
      categories: ["Beauty"],
      description: "Small-batch soaps. Catalog photos were not included.",
      status: "REJECTED",
      submittedAt: new Date("2026-09-02T11:12:00+05:30"),
      reason: "The catalog description does not list ingredients or the city of dispatch.",
    },
  ];

  for (const application of applications) {
    await prisma.agentApplication.create({
      data: {
        id: application.id,
        businessName: application.businessName,
        contact: application.contact,
        mobile: application.mobile,
        email: application.email,
        city: application.city,
        state: application.state,
        description: application.description,
        gstin: "gstin" in application ? application.gstin : null,
        status: application.status,
        submittedAt: application.submittedAt,
        reason: "reason" in application ? application.reason : null,
        categories: { create: application.categories.map((category) => ({ category })) },
      },
    });
  }

  const categoryIds = new Map<string, string>();
  for (const tile of categoryTiles) {
    const category = await prisma.category.create({ data: tile });
    categoryIds.set(category.name, category.id);
  }

  const codeByName = new Map<string, string>();
  for (const product of products) {
    const categoryId = categoryIds.get(product.category);
    if (!categoryId) throw new Error(`Missing category ${product.category}`);
    const agentId = product.seller === platform ? null : agentIds.get(product.seller);
    if (product.seller !== platform && !agentId) throw new Error(`Missing agent ${product.seller}`);

    await prisma.product.create({
      data: {
        id: product.code,
        slug: product.slug,
        name: product.name,
        price: product.price,
        stock: product.stock,
        brand: product.brand,
        categoryId,
        sellerType: product.seller === platform ? "PLATFORM" : "AGENT",
        agentId,
        rating: product.rating,
        reviewCount: product.reviewCount,
        tone: product.tone,
        description: product.description,
        status: product.status,
        listed: product.listed,
        topSeller: product.topSeller ?? false,
        createdAt: day(product.createdAt),
        submittedAt: product.submittedAt ? new Date(product.submittedAt) : null,
        reason: product.reason,
        images: { create: product.images.map((image, position) => ({ ...image, position })) },
        specs: { create: product.specs.map((spec, position) => ({ ...spec, position })) },
        reviews: {
          create: product.reviews.map((review) => ({
            id: review.id,
            author: review.author,
            rating: review.rating,
            title: review.title,
            text: review.text,
            date: day(review.date),
          })),
        },
        revision: product.revision ? { create: product.revision } : undefined,
      },
    });
    codeByName.set(product.name, product.code);
  }

  const codeBySlug = new Map(products.map((product) => [product.slug, product.code]));
  await prisma.storeSettings.create({
    data: {
      id: "default",
      brandName: storefront.brandName,
      commissionPercent: storefront.commissionPercent,
      holdDays: storefront.holdDays,
      priceThresholdPercent: storefront.priceThresholdPercent,
      coolingPeriodDays: storefront.coolingPeriodDays,
      showOutOfStock: storefront.showOutOfStock,
      banners: {
        create: storefront.banners.map((banner, position) => ({ ...banner, position })),
      },
      featured: {
        create: storefront.featuredSlugs.map((slug, position) => ({
          productId: required(codeBySlug, slug),
          position,
        })),
      },
      collections: {
        create: storefront.collections.map((collection, position) => ({
          id: collection.id,
          eyebrow: collection.eyebrow,
          title: collection.title,
          position,
          items: {
            create: collection.slugs.map((slug, itemPosition) => ({
              productId: required(codeBySlug, slug),
              position: itemPosition,
            })),
          },
        })),
      },
    },
  });

  await prisma.promoCode.createMany({
    data: [
      {
        code: "SAVE100",
        kind: "PLATFORM_FLAT",
        flatAmount: "100",
        minMerchandise: "500",
        label: "SAVE100 · platform funded · ₹100 off",
      },
      {
        code: "ATELIER10",
        kind: "AGENT_PERCENT",
        percent: "10",
        agentName: "Atelier North",
        label: "ATELIER10 · funded by Atelier North",
      },
    ],
  });

  await seedOrders(asha.customer?.id ?? null, agentIds, codeByName);

  console.log("Seeded ShoppingPlace.");
  console.log(`Demo password for every login: ${demoPassword}`);
  console.log(`Loom & Co activation token: ${loomToken}`);
}

function required(map: Map<string, string>, key: string) {
  const value = map.get(key);
  if (!value) throw new Error(`Missing ${key}`);
  return value;
}

type Line = {
  name: string;
  qty: number;
  gross: string;
  discount: string;
  base: string;
  refundedBase: string;
  commission?: string;
  lineNet?: string;
};

type Child = {
  id: string;
  seller: string;
  status: string;
  shippingShare: string;
  shipTo: { name: string; phone: string; address: string };
  courier?: string;
  tracking?: string;
  dispatchDate?: string;
  lines: Line[];
  payout?: {
    id: string;
    captureDate: string;
    holdUntil: string;
    status: string;
    gross: string;
    discount: string;
    base: string;
    rate: string;
    commission: string;
    shippingShare: string;
    net: string;
    payoutDate?: string;
    mode?: string;
    utr?: string;
    note?: string;
  };
};

async function seedOrders(customerId: string | null, agentIds: Map<string, string>, codeByName: Map<string, string>) {
  const ashaShip = {
    name: "Asha Menon",
    phone: "98470 11220",
    address: "14 Rose Lane, Panampilly Nagar, Kochi, Kerala 682036",
  };
  const orders: {
    id: string;
    placedAt: string;
    customerId: string | null;
    customer: { name: string; email: string; phone: string };
    status: string;
    paymentId?: string;
    captureState: string;
    promo?: string;
    merchandise: string;
    discount: string;
    shipping: string;
    total: string;
    refunded: string;
    razorpayFee?: string;
    children: Child[];
  }[] = [
    {
      id: "SP-20418",
      placedAt: "2026-10-12T19:06:00+05:30",
      customerId,
      customer: { name: "Asha Menon", email: "asha@example.com", phone: "98470 11220" },
      status: "PAID",
      paymentId: "pay_Demo20418",
      captureState: "CAPTURED",
      promo: "SAVE100",
      merchandise: "3300",
      discount: "100",
      shipping: "80",
      total: "3280",
      refunded: "0",
      razorpayFee: "65.6",
      children: [
        {
          id: "SP-20418-A",
          seller: "Atelier North",
          status: "CONFIRMED",
          shippingShare: "72.73",
          shipTo: ashaShip,
          lines: [
            { name: "Brass Table Lamp", qty: 1, gross: "2000", discount: "60.61", base: "1939.39", refundedBase: "0", commission: "232.73", lineNet: "1706.66" },
            { name: "Cotton Shade", qty: 2, gross: "1000", discount: "30.30", base: "969.70", refundedBase: "0", commission: "116.36", lineNet: "853.34" },
          ],
          payout: {
            id: "PAY-20418",
            captureDate: "2026-10-12",
            holdUntil: "2026-10-19",
            status: "ON_HOLD",
            gross: "3000",
            discount: "90.91",
            base: "2909.09",
            rate: "12",
            commission: "349.09",
            shippingShare: "72.73",
            net: "2632.73",
          },
        },
        {
          id: "SP-20418-P",
          seller: platform,
          status: "CONFIRMED",
          shippingShare: "7.27",
          shipTo: ashaShip,
          lines: [{ name: "Gift Box", qty: 1, gross: "300", discount: "9.09", base: "290.91", refundedBase: "0" }],
        },
      ],
    },
    {
      id: "SP-19802",
      placedAt: "2026-10-06T12:24:00+05:30",
      customerId: null,
      customer: { name: "Rohan Iyer", email: "rohan@example.com", phone: "98860 22011" },
      status: "PAID",
      paymentId: "pay_Demo19802",
      captureState: "CAPTURED",
      merchandise: "3200",
      discount: "0",
      shipping: "80",
      total: "3280",
      refunded: "0",
      razorpayFee: "65.6",
      children: [
        {
          id: "SP-19802-A",
          seller: "Meadow Textiles",
          status: "SHIPPED",
          shippingShare: "80",
          shipTo: { name: "Rohan Iyer", phone: "98860 22011", address: "18 Rest House Road, Bengaluru, Karnataka 560001" },
          courier: "Delhivery",
          tracking: "DLV449201183",
          dispatchDate: "2026-10-08",
          lines: [{ name: "Everyday Leather Tote", qty: 1, gross: "3200", discount: "0", base: "3200", refundedBase: "0", commission: "320", lineNet: "2880" }],
          payout: {
            id: "PAY-19802",
            captureDate: "2026-10-06",
            holdUntil: "2026-10-13",
            status: "ELIGIBLE",
            gross: "3200",
            discount: "0",
            base: "3200",
            rate: "10",
            commission: "320",
            shippingShare: "80",
            net: "2960",
          },
        },
      ],
    },
    {
      id: "SP-19110",
      placedAt: "2026-09-28T15:41:00+05:30",
      customerId,
      customer: { name: "Asha Menon", email: "asha@example.com", phone: "98470 11220" },
      status: "PAID",
      paymentId: "pay_Demo19110",
      captureState: "CAPTURED",
      merchandise: "500",
      discount: "0",
      shipping: "80",
      total: "580",
      refunded: "0",
      razorpayFee: "11.6",
      children: [
        {
          id: "SP-19110-A",
          seller: "Atelier North",
          status: "DELIVERED",
          shippingShare: "80",
          shipTo: ashaShip,
          courier: "India Post",
          tracking: "INP8821104",
          dispatchDate: "2026-09-29",
          lines: [{ name: "Cotton Shade", qty: 1, gross: "500", discount: "0", base: "500", refundedBase: "0", commission: "60", lineNet: "440" }],
          payout: {
            id: "PAY-19110",
            captureDate: "2026-09-28",
            holdUntil: "2026-10-05",
            status: "SETTLED",
            gross: "500",
            discount: "0",
            base: "500",
            rate: "12",
            commission: "60",
            shippingShare: "80",
            net: "520",
            payoutDate: "2026-10-06",
            mode: "NEFT",
            utr: "HDFCN52026100600123",
          },
        },
      ],
    },
    {
      id: "SP-18744",
      placedAt: "2026-09-20T10:02:00+05:30",
      customerId: null,
      customer: { name: "Meera Shah", email: "meera@example.com", phone: "98220 11880" },
      status: "PAID",
      paymentId: "pay_Demo18744",
      captureState: "CAPTURED",
      merchandise: "5400",
      discount: "0",
      shipping: "80",
      total: "5480",
      refunded: "0",
      razorpayFee: "109.6",
      children: [
        {
          id: "SP-18744-A",
          seller: "Northline",
          status: "RETURN_IN_PROGRESS",
          shippingShare: "80",
          shipTo: { name: "Meera Shah", phone: "98220 11880", address: "9 FC Road, Pune, Maharashtra 411004" },
          courier: "Blue Dart",
          tracking: "BD7731902",
          dispatchDate: "2026-09-21",
          lines: [{ name: "Court Sneakers", qty: 1, gross: "5400", discount: "0", base: "5400", refundedBase: "0", commission: "648", lineNet: "4752" }],
          payout: {
            id: "PAY-18744",
            captureDate: "2026-09-20",
            holdUntil: "2026-09-27",
            status: "BLOCKED",
            gross: "5400",
            discount: "0",
            base: "5400",
            rate: "12",
            commission: "648",
            shippingShare: "80",
            net: "4832",
            note: "Return in progress on the child order.",
          },
        },
      ],
    },
    {
      id: "SP-18601",
      placedAt: "2026-09-18T08:16:00+05:30",
      customerId: null,
      customer: { name: "Meera Shah", email: "meera@example.com", phone: "98220 11880" },
      status: "REFUNDED",
      paymentId: "pay_Demo18601",
      captureState: "CAPTURED",
      merchandise: "1890",
      discount: "0",
      shipping: "80",
      total: "1970",
      refunded: "1970",
      razorpayFee: "39.4",
      children: [
        {
          id: "SP-18601-A",
          seller: "Meadow Textiles",
          status: "CANCELLED",
          shippingShare: "0",
          shipTo: { name: "Meera Shah", phone: "98220 11880", address: "9 FC Road, Pune, Maharashtra 411004" },
          lines: [{ name: "Linen Shirt", qty: 1, gross: "1890", discount: "0", base: "1890", refundedBase: "1890", commission: "0", lineNet: "0" }],
          payout: {
            id: "PAY-18601",
            captureDate: "2026-09-18",
            holdUntil: "2026-09-25",
            status: "VOID",
            gross: "1890",
            discount: "0",
            base: "1890",
            rate: "10",
            commission: "0",
            shippingShare: "0",
            net: "0",
            note: "Cancelled before shipment. Customer refunded. Commission set to zero.",
          },
        },
      ],
    },
    {
      id: "SP-17550",
      placedAt: "2026-10-15T11:05:00+05:30",
      customerId: null,
      customer: { name: "Guest checkout", email: "guest@example.com", phone: "90000 00000" },
      status: "EXPIRED",
      captureState: "UNPAID",
      merchandise: "1450",
      discount: "0",
      shipping: "80",
      total: "1530",
      refunded: "0",
      children: [],
    },
  ];

  for (const order of orders) {
    await prisma.parentOrder.create({
      data: {
        id: order.id,
        customerId: order.customerId,
        placedAt: new Date(order.placedAt),
        customerName: order.customer.name,
        customerEmail: order.customer.email,
        customerPhone: order.customer.phone,
        status: order.status,
        paymentId: order.paymentId,
        captureState: order.captureState,
        promo: order.promo,
        merchandise: order.merchandise,
        discount: order.discount,
        shipping: order.shipping,
        total: order.total,
        refunded: order.refunded,
        razorpayFee: order.razorpayFee,
        children: {
          create: order.children.map((child) => ({
            id: child.id,
            agentId: child.seller === platform ? null : agentIds.get(child.seller),
            seller: child.seller,
            sellerType: child.seller === platform ? "PLATFORM" : "AGENT",
            status: child.status,
            shippingShare: child.shippingShare,
            shipName: child.shipTo.name,
            shipPhone: child.shipTo.phone,
            shipAddress: child.shipTo.address,
            courier: child.courier,
            tracking: child.tracking,
            dispatchDate: child.dispatchDate ? day(child.dispatchDate) : null,
            lines: {
              create: child.lines.map((line) => ({
                productId: codeByName.get(line.name),
                name: line.name,
                qty: line.qty,
                gross: line.gross,
                discount: line.discount,
                base: line.base,
                refundedBase: line.refundedBase,
                commission: line.commission,
                lineNet: line.lineNet,
              })),
            },
            payout: child.payout
              ? {
                  create: {
                    id: child.payout.id,
                    agentId: agentIds.get(child.seller) ?? "",
                    orderId: order.id,
                    captureDate: day(child.payout.captureDate),
                    holdUntil: day(child.payout.holdUntil),
                    status: child.payout.status,
                    gross: child.payout.gross,
                    discount: child.payout.discount,
                    base: child.payout.base,
                    rate: child.payout.rate,
                    commission: child.payout.commission,
                    shippingShare: child.payout.shippingShare,
                    net: child.payout.net,
                    payoutDate: child.payout.payoutDate ? day(child.payout.payoutDate) : null,
                    mode: child.payout.mode,
                    utr: child.payout.utr,
                    note: child.payout.note,
                  },
                }
              : undefined,
          })),
        },
      },
    });
  }

  await prisma.recovery.createMany({
    data: [
      {
        id: "REC-014",
        agentId: required(agentIds, "Meadow Textiles"),
        orderId: "SP-17440",
        amount: "420",
        status: "OPEN",
        reason: "Refund issued after the 2 Sep payout was settled.",
      },
      {
        id: "REC-009",
        agentId: required(agentIds, "Atelier North"),
        orderId: "SP-16002",
        amount: "180",
        status: "CLEARED",
        reason: "Agent returned the funds. Receipt UTR HDFCN52026090100077.",
      },
    ],
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
