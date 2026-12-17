import {
  pgTable,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  date,
  uuid,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

// ============================================================
// 1. PLATFORM & SUBSCRIPTION TABLES (SUPER ADMIN)
// ============================================================

export const plans = pgTable("plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(), // e.g., Starter, Growth
  monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2 }).notNull(),
  maxStaff: integer("max_staff").notNull().default(3),
  maxBranches: integer("max_branches").notNull().default(1),
  featuresJson: jsonb("features_json").$type<string[]>().default([]),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pharmacies = pgTable("pharmacies", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  address: text("address").notNull(),
  city: text("city").notNull().default("Davao City"),
  phone: text("phone").notNull(),
  tin: text("tin"), // Future BIR Accreditation
  ownerName: text("owner_name").notNull(),
  ownerEmail: text("owner_email").notNull(),
  status: text("status", {
    enum: ["trial", "active", "past_due", "suspended", "cancelled"],
  })
    .notNull()
    .default("trial"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    status: text("status", {
      enum: ["trial", "active", "past_due", "suspended", "cancelled"],
    })
      .notNull()
      .default("trial"),
    trialEndsAt: timestamp("trial_ends_at"),
    currentPeriodStart: timestamp("current_period_start").defaultNow().notNull(),
    currentPeriodEnd: timestamp("current_period_end").notNull(),
    gracePeriodDays: integer("grace_period_days").notNull().default(5),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("subscriptions_pharmacy_idx").on(table.pharmacyId)]
);

export const paymentProofs = pgTable(
  "payment_proofs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text("payment_method", {
      enum: ["gcash", "maya", "bank_transfer"],
    }).notNull(),
    referenceNumber: text("reference_number").notNull(),
    proofImageUrl: text("proof_image_url"),
    monthsCovered: integer("months_covered").notNull().default(1),
    status: text("status", {
      enum: ["pending", "approved", "rejected"],
    })
      .notNull()
      .default("pending"),
    notes: text("notes"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("payment_proofs_pharmacy_idx").on(table.pharmacyId)]
);

// ============================================================
// 2. PHARMACY STAFF & RBAC
// ============================================================

export const pharmacyMembers = pgTable(
  "pharmacy_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(), // Better Auth user.id
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    role: text("role", {
      enum: ["owner", "pharmacist", "cashier"],
    })
      .notNull()
      .default("cashier"),
    pinHash: text("pin_hash"), // Supervisor override PIN for voids/discounts
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("members_pharmacy_idx").on(table.pharmacyId)]
);

// ============================================================
// 3. CATALOG, MULTI-UNIT PRICING & SUPPLIERS
// ============================================================

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contactPerson: text("contact_person"),
    phone: text("phone"),
    address: text("address"),
    notes: text("notes"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("suppliers_pharmacy_idx").on(table.pharmacyId)]
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    brandName: text("brand_name").notNull(),
    genericName: text("generic_name").notNull(),
    strength: text("strength").notNull(), // e.g., 500mg
    form: text("form").notNull(), // Tablet, Capsule, Syrup, etc.
    category: text("category", {
      enum: ["rx", "otc", "maintenance", "vitamins", "personal_care", "supplies"],
    })
      .notNull()
      .default("otc"),
    barcode: text("barcode"),
    baseUnit: text("base_unit").notNull().default("piece"), // smallest unit
    vatType: text("vat_type", {
      enum: ["vatable", "vat_exempt", "zero_rated"],
    })
      .notNull()
      .default("vatable"),
    reorderLevelBaseUnits: integer("reorder_level_base_units").notNull().default(50),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("products_pharmacy_idx").on(table.pharmacyId)]
);

export const productUnits = pgTable(
  "product_units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    unitName: text("unit_name").notNull(), // Piece, Blister (10s), Box (100s)
    conversionFactor: integer("conversion_factor").notNull().default(1),
    sellingPrice: numeric("selling_price", { precision: 12, scale: 2 }).notNull(),
    barcode: text("barcode"),
    isDefault: boolean("is_default").notNull().default(false),
  },
  (table) => [index("product_units_product_idx").on(table.productId)]
);

// ============================================================
// 4. FEFO INVENTORY BATCHES & MOVEMENTS
// ============================================================

export const inventoryBatches = pgTable(
  "inventory_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id),
    batchNumber: text("batch_number").notNull(),
    expiryDate: date("expiry_date").notNull(),
    initialQtyBase: integer("initial_qty_base").notNull(),
    remainingQtyBase: integer("remaining_qty_base").notNull(),
    unitCostBase: numeric("unit_cost_base", { precision: 12, scale: 4 }).notNull(),
    drReference: text("dr_reference"),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
  },
  (table) => [
    index("batches_pharmacy_product_idx").on(table.pharmacyId, table.productId),
    index("batches_expiry_idx").on(table.expiryDate),
  ]
);

export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    batchId: uuid("batch_id").references(() => inventoryBatches.id),
    type: text("type", {
      enum: [
        "stock_in",
        "sale",
        "void_return",
        "adjustment_add",
        "adjustment_deduct",
        "expired_writeoff",
      ],
    }).notNull(),
    qtyChangeBase: integer("qty_change_base").notNull(),
    reason: text("reason"),
    referenceId: text("reference_id"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("movements_pharmacy_idx").on(table.pharmacyId)]
);

// ============================================================
// 5. SHIFTS & BIR-READY SALES
// ============================================================

export const shifts = pgTable(
  "shifts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    openedBy: text("opened_by").notNull(),
    openedAt: timestamp("opened_at").defaultNow().notNull(),
    openingCash: numeric("opening_cash", { precision: 12, scale: 2 }).notNull(),
    closedBy: text("closed_by"),
    closedAt: timestamp("closed_at"),
    expectedCash: numeric("expected_cash", { precision: 12, scale: 2 }),
    actualCash: numeric("actual_cash", { precision: 12, scale: 2 }),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
  },
  (table) => [index("shifts_pharmacy_idx").on(table.pharmacyId)]
);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientTxId: uuid("client_tx_id").notNull().unique(), // Future offline sync idempotency
    pharmacyId: uuid("pharmacy_id")
      .notNull()
      .references(() => pharmacies.id, { onDelete: "cascade" }),
    shiftId: uuid("shift_id").references(() => shifts.id),
    invoiceNumber: text("invoice_number").notNull(), // Sequential gapless SI
    cashierName: text("cashier_name").notNull(),
    customerName: text("customer_name"),
    discountType: text("discount_type", {
      enum: ["none", "senior_citizen", "pwd"],
    })
      .notNull()
      .default("none"),
    discountIdNumber: text("discount_id_number"),
    grossTotal: numeric("gross_total", { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull(),
    vatableSales: numeric("vatable_sales", { precision: 12, scale: 2 }).notNull(),
    vatExemptSales: numeric("vat_exempt_sales", { precision: 12, scale: 2 }).notNull(),
    zeroRatedSales: numeric("zero_rated_sales", { precision: 12, scale: 2 }).notNull(),
    vatAmount: numeric("vat_amount", { precision: 12, scale: 2 }).notNull(),
    netTotal: numeric("net_total", { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text("payment_method", {
      enum: ["cash", "gcash", "maya", "bank_transfer", "card"],
    }).notNull(),
    amountTendered: numeric("amount_tendered", { precision: 12, scale: 2 }).notNull(),
    changeAmount: numeric("change_amount", { precision: 12, scale: 2 }).notNull(),
    status: text("status", {
      enum: ["completed", "voided", "refunded"],
    })
      .notNull()
      .default("completed"),
    voidReason: text("void_reason"),
    voidedBy: text("voided_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("sales_pharmacy_idx").on(table.pharmacyId)]
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    productUnitId: uuid("product_unit_id").references(() => productUnits.id),
    batchId: uuid("batch_id").references(() => inventoryBatches.id),
    unitNameSnapshot: text("unit_name_snapshot").notNull(),
    qtySold: integer("qty_sold").notNull(),
    qtyBaseDeducted: integer("qty_base_deducted").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    unitCostBaseSnapshot: numeric("unit_cost_base_snapshot", {
      precision: 12,
      scale: 4,
    }).notNull(),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
    vatTypeSnapshot: text("vat_type_snapshot").notNull(),
  },
  (table) => [index("sale_items_sale_idx").on(table.saleId)]
);
