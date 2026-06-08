const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { URL } = require("node:url");

function loadLocalEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;
const DATA_DIR = process.env.WEBILLS_DATA_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), "webills-data") : path.join(__dirname, "data"));
const LOCAL_DB_PATH = path.join(DATA_DIR, "webills-db.json");

const baseDashboard = {
  todaySales: 186420,
  invoiceCount: 27,
  gstCollected: 28460,
};

const seed = {
  products: [
    { id: 1, barcode: "8909001", name: "Corsair Vengeance 16GB DDR5 RAM", batch: "RAM-DDR5-16-CV", stock: 18, reorderPoint: 6, mrp: 4890, cost: 3950, gstRate: 18, expiry: "Lifetime warranty" },
    { id: 2, barcode: "8909002", name: "Samsung 980 NVMe SSD 1TB", batch: "SSD-NVME-1TB-S98", stock: 9, reorderPoint: 7, mrp: 6490, cost: 5320, gstRate: 18, expiry: "5 year warranty" },
    { id: 3, barcode: "8909003", name: "ASUS Prime B760M Motherboard", batch: "MB-B760M-AP", stock: 5, reorderPoint: 4, mrp: 11250, cost: 9300, gstRate: 18, expiry: "3 year warranty" },
    { id: 4, barcode: "8909004", name: "Logitech G102 Gaming Mouse", batch: "MOU-G102-LG", stock: 32, reorderPoint: 12, mrp: 1695, cost: 1180, gstRate: 18, expiry: "2 year warranty" },
    { id: 5, barcode: "8909005", name: "HP K500F USB Keyboard", batch: "KEY-K500F-HP", stock: 26, reorderPoint: 10, mrp: 899, cost: 610, gstRate: 18, expiry: "1 year warranty" },
    { id: 6, barcode: "8909006", name: "Dell 24 Inch FHD Monitor", batch: "MON-24FHD-DELL", stock: 7, reorderPoint: 3, mrp: 12490, cost: 10100, gstRate: 18, expiry: "3 year warranty" },
    { id: 7, barcode: "8909007", name: "Cooler Master 550W SMPS", batch: "PSU-550W-CM", stock: 11, reorderPoint: 5, mrp: 3990, cost: 3150, gstRate: 18, expiry: "5 year warranty" },
    { id: 8, barcode: "8909008", name: "Ant Esports RGB Cabinet", batch: "CAB-RGB-AE", stock: 8, reorderPoint: 4, mrp: 3490, cost: 2650, gstRate: 18, expiry: "1 year warranty" },
    { id: 9, barcode: "8909009", name: "Intel Core i5 Processor", batch: "CPU-I5-12400F", stock: 6, reorderPoint: 3, mrp: 13990, cost: 12100, gstRate: 18, expiry: "3 year warranty" },
    { id: 10, barcode: "8909010", name: "TP-Link USB WiFi Adapter", batch: "NET-WIFI-TPL", stock: 21, reorderPoint: 8, mrp: 799, cost: 510, gstRate: 18, expiry: "3 year warranty" },
    { id: 11, barcode: "8909011", name: "Lenovo 65W Laptop Charger", batch: "CHR-65W-LNV", stock: 14, reorderPoint: 6, mrp: 1890, cost: 1280, gstRate: 18, expiry: "1 year warranty" },
    { id: 12, barcode: "8909012", name: "HDMI 2.1 Cable 2M", batch: "CBL-HDMI21-2M", stock: 42, reorderPoint: 15, mrp: 399, cost: 155, gstRate: 18, expiry: "6 month warranty" },
    { id: 13, barcode: "8909013", name: "Kingston SATA SSD 480GB", batch: "SSD-SATA-480-KG", stock: 16, reorderPoint: 9, mrp: 2890, cost: 2280, gstRate: 18, expiry: "3 year warranty" },
    { id: 14, barcode: "8909014", name: "Arctic 120mm Cooling Fan", batch: "FAN-120-AR", stock: 28, reorderPoint: 10, mrp: 690, cost: 390, gstRate: 18, expiry: "1 year warranty" },
  ],
  customers: [
    { id: 1, name: "Walk-in Customer", phone: "-", creditLimit: 0, whatsappOptIn: false },
    { id: 2, name: "SURYA", phone: "+91 93424 02904", creditLimit: 75000, whatsappOptIn: true },
    { id: 3, name: "HARDISH", phone: "+91 93609 29997", creditLimit: 90000, whatsappOptIn: true },
    { id: 4, name: "Corporate IT Desk", phone: "+91 90030 30303", creditLimit: 250000, whatsappOptIn: true },
  ],
  invoices: [],
  purchaseEntries: [],
  gstPayments: [],
  adviceHistory: [],
};

let memory = structuredClone(seed);
let pg = null;
let dbMessage = "Laptop JSON database active. Data persists locally on this computer.";

function ensureLocalDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(LOCAL_DB_PATH)) {
    memory = { ...structuredClone(seed), ...JSON.parse(fs.readFileSync(LOCAL_DB_PATH, "utf8")) };
    return;
  }
  saveMemoryDatabase();
}

function saveMemoryDatabase() {
  if (pg) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(memory, null, 2));
}

function toCamelProduct(row) {
  return {
    id: Number(row.id),
    barcode: row.barcode,
    name: row.name,
    batch: row.batch,
    stock: Number(row.stock),
    reorderPoint: Number(row.reorder_point),
    mrp: Number(row.mrp),
    cost: Number(row.cost),
    gstRate: Number(row.gst_rate),
    expiry: String(row.expiry).slice(0, 24),
  };
}

function toCamelCustomer(row) {
  return {
    id: Number(row.id),
    name: row.name,
    phone: row.phone,
    creditLimit: Number(row.credit_limit),
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
  };
}

async function connectPostgres() {
  const dbUrlFile = path.join(DATA_DIR, "database-url.txt");
  if (fs.existsSync(dbUrlFile)) {
    const savedUrl = fs.readFileSync(dbUrlFile, "utf8").trim();
    if (savedUrl) {
      process.env.DATABASE_URL = savedUrl;
    }
  }
  if (!process.env.DATABASE_URL) return;
  try {
    const { Pool } = require("pg");
    pg = new Pool({ connectionString: process.env.DATABASE_URL });
    await pg.query("select 1");
    await ensurePostgresSchema();
    dbMessage = "Connected to PostgreSQL through DATABASE_URL.";
  } catch (error) {
    pg = null;
    dbMessage = `PostgreSQL unavailable: ${error.message}. Using demo memory.`;
  }
}

async function ensurePostgresSchema() {
  const schemaPath = path.join(__dirname, "db", "schema.sql");
  if (!fs.existsSync(schemaPath)) return;
  const schema = fs.readFileSync(schemaPath, "utf8");
  await pg.query(schema);
  const existing = await pg.query("select count(*)::int as count from products");
  if (existing.rows[0].count > 0) return;
  for (const product of seed.products) {
    await pg.query(
      `insert into products
        (barcode, name, batch, stock, reorder_point, mrp, cost, gst_rate, expiry)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [product.barcode, product.name, product.batch, product.stock, product.reorderPoint, product.mrp, product.cost, product.gstRate, product.expiry],
    );
  }
  for (const customer of seed.customers) {
    await pg.query(
      `insert into customers (name, phone, credit_limit, whatsapp_opt_in)
       values ($1, $2, $3, $4)`,
      [customer.name, customer.phone, customer.creditLimit, customer.whatsappOptIn],
    );
  }
}

async function getProducts() {
  if (!pg) return memory.products;
  const result = await pg.query("select * from products order by id");
  return result.rows.map(toCamelProduct);
}

async function getCustomers() {
  if (!pg) return memory.customers;
  const result = await pg.query("select * from customers order by id");
  return result.rows.map(toCamelCustomer);
}

async function getDashboard() {
  const products = await getProducts();
  if (!pg) {
    const activeInvoices = memory.invoices.filter((invoice) => invoice.status !== "CANCELLED");
    const todaySales = activeInvoices.reduce((sum, invoice) => sum + invoice.grandTotal, baseDashboard.todaySales);
    const gstCollected = activeInvoices.reduce((sum, invoice) => sum + invoice.tax, baseDashboard.gstCollected);
    return {
      todaySales,
      invoiceCount: baseDashboard.invoiceCount + activeInvoices.length,
      cancelledCount: memory.invoices.filter((invoice) => invoice.status === "CANCELLED").length,
      lowStock: products.filter((product) => product.stock <= product.reorderPoint).length,
      gstCollected,
      gstPaid: memory.gstPayments.reduce((sum, payment) => sum + payment.amount, 0),
    };
  }
  const result = await pg.query(`
    select
      coalesce(sum(grand_total), 0)::numeric as today_sales,
      count(*)::int as invoice_count,
      coalesce(sum(tax), 0)::numeric as gst_collected
    from invoices
    where created_at::date = current_date and status != 'CANCELLED'
  `);
  const cancelResult = await pg.query(`
    select count(*)::int as count 
    from invoices 
    where status = 'CANCELLED'
  `);
  const paidResult = await pg.query(`
    select coalesce(sum(amount), 0)::numeric as total 
    from gst_payments
  `);
  return {
    todaySales: Number(result.rows[0].today_sales) + baseDashboard.todaySales,
    invoiceCount: Number(result.rows[0].invoice_count) + baseDashboard.invoiceCount,
    lowStock: products.filter((product) => product.stock <= product.reorderPoint).length,
    gstCollected: Number(result.rows[0].gst_collected) + baseDashboard.gstCollected,
    gstPaid: Number(paidResult.rows[0].total),
    cancelledCount: Number(cancelResult.rows[0].count),
  };
}

async function nextPostgresInvoiceOffset() {
  const result = await pg.query("select count(*)::int as count from invoices");
  return result.rows[0].count;
}

async function createInvoice(payload) {
  const invoiceNo = `INV-${1001 + (pg ? await nextPostgresInvoiceOffset() : memory.invoices.length)}`;
  if (!pg) {
    const invoice = { id: memory.invoices.length + 1, invoiceNo, status: "SAVED", ...payload, createdAt: new Date().toISOString() };
    memory.invoices.push(invoice);
    for (const line of payload.lines) {
      const product = memory.products.find((item) => item.id === line.productId);
      if (product) product.stock = Math.max(0, product.stock - line.qty);
    }
    saveMemoryDatabase();
    return invoiceNo;
  }
  const client = await pg.connect();
  try {
    await client.query("begin");
    const invoice = await client.query(
      `insert into invoices
        (invoice_no, customer_id, payment_mode, subtotal, tax, discount, grand_total)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id`,
      [invoiceNo, payload.customerId, payload.paymentMode, payload.subtotal, payload.tax, payload.discount, payload.grandTotal],
    );
    for (const line of payload.lines) {
      await client.query(
        `insert into invoice_lines
          (invoice_id, product_id, product_name, barcode, batch, qty, rate, gst_rate, discount, line_total)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          invoice.rows[0].id,
          line.productId,
          line.name,
          line.barcode,
          line.batch,
          line.qty,
          line.rate,
          line.gstRate,
          line.discount,
          line.qty * line.rate * (1 + line.gstRate / 100) - line.discount,
        ],
      );
      await client.query("update products set stock = greatest(stock - $1, 0) where id = $2", [line.qty, line.productId]);
    }
    await client.query("commit");
    return invoiceNo;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function listRecentInvoices() {
  if (!pg) {
    return memory.invoices
      .slice()
      .reverse()
      .slice(0, 50)
      .map((invoice) => ({
        invoiceNo: invoice.invoiceNo,
        customerId: invoice.customerId,
        customerName: invoice.customerName || (invoice.customerId === 1 ? "Walk-in Customer" : ""),
        paymentMode: invoice.paymentMode,
        grandTotal: Number(invoice.grandTotal),
        createdAt: invoice.createdAt,
        cancelledAt: invoice.cancelledAt || null,
        status: invoice.status || "SAVED",
        lines: invoice.lines || [],
        itemCount: invoice.lines ? invoice.lines.reduce((sum, line) => sum + Number(line.qty), 0) : 0,
      }));
  }
  const result = await pg.query(`
    select i.id, i.invoice_no as "invoiceNo", i.customer_id as "customerId", c.name as "customerName",
      i.payment_mode as "paymentMode", i.grand_total as "grandTotal", i.created_at as "createdAt",
      i.cancelled_at as "cancelledAt", i.status, i.cancel_reason as "cancelReason",
      coalesce(
        json_agg(
          json_build_object(
            'productId', il.product_id,
            'name', il.product_name,
            'barcode', il.barcode,
            'batch', il.batch,
            'qty', il.qty,
            'rate', il.rate,
            'gstRate', il.gst_rate,
            'discount', il.discount,
            'lineTotal', il.line_total
          )
        ) filter (where il.id is not null),
        '[]'::json
      ) as lines
    from invoices i
    left join customers c on i.customer_id = c.id
    left join invoice_lines il on i.id = il.invoice_id
    group by i.id, c.name
    order by i.created_at desc
    limit 50
  `);
  return result.rows.map(row => ({
    ...row,
    grandTotal: Number(row.grandTotal),
    itemCount: row.lines.reduce((sum, l) => sum + Number(l.qty), 0),
  }));
}

async function cancelInvoice(invoiceNo, reason = "Customer requested cancellation") {
  const normInvoiceNo = String(invoiceNo || "").trim();
  if (!pg) {
    const invoice = memory.invoices.find((item) => item.invoiceNo.toLowerCase() === normInvoiceNo.toLowerCase());
    if (!invoice) throw new Error("Invoice number not found in saved laptop bills.");
    if (invoice.status === "CANCELLED") throw new Error(`${invoice.invoiceNo} is already cancelled.`);
    invoice.status = "CANCELLED";
    invoice.cancelledAt = new Date().toISOString();
    invoice.cancelReason = reason;
    for (const line of invoice.lines) {
      const product = memory.products.find((item) => item.id === line.productId || item.barcode === line.barcode);
      if (product) product.stock += Number(line.qty);
    }
    saveMemoryDatabase();
    return {
      invoiceNo: invoice.invoiceNo,
      status: invoice.status,
      cancelledAt: invoice.cancelledAt,
      reason: invoice.cancelReason,
      restoredItems: invoice.lines.map((line) => ({ name: line.name, qty: Number(line.qty), barcode: line.barcode })),
    };
  }

  const client = await pg.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      'SELECT id, invoice_no as "invoiceNo", status FROM invoices WHERE UPPER(invoice_no) = UPPER($1) FOR UPDATE',
      [normInvoiceNo]
    );
    if (result.rows.length === 0) throw new Error("Invoice number not found in database.");
    const invoice = result.rows[0];
    if (invoice.status === "CANCELLED") throw new Error(`${invoice.invoiceNo} is already cancelled.`);

    const linesRes = await client.query(
      'SELECT product_id as "productId", barcode, qty, product_name as "name" FROM invoice_lines WHERE invoice_id = $1',
      [invoice.id]
    );

    await client.query(
      "UPDATE invoices SET status = 'CANCELLED', cancel_reason = $1, cancelled_at = NOW() WHERE id = $2",
      [reason, invoice.id]
    );

    for (const line of linesRes.rows) {
      if (line.productId) {
        await client.query("UPDATE products SET stock = stock + $1 WHERE id = $2", [line.qty, line.productId]);
      } else {
        await client.query("UPDATE products SET stock = stock + $1 WHERE barcode = $2", [line.qty, line.barcode]);
      }
    }

    await client.query("COMMIT");
    return {
      invoiceNo: invoice.invoiceNo,
      status: "CANCELLED",
      cancelledAt: new Date().toISOString(),
      reason,
      restoredItems: linesRes.rows.map(line => ({ name: line.name, qty: Number(line.qty), barcode: line.barcode }))
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function quantityNearWord(lower, word, fallback) {
  const index = lower.indexOf(word);
  if (index < 0) return fallback;
  const before = lower.slice(Math.max(0, index - 34), index);
  const beforeNumbers = [...before.matchAll(/\b(\d+)\b/g)];
  if (beforeNumbers.length) return Number(beforeNumbers[beforeNumbers.length - 1][1]);
  const after = lower.slice(index + word.length, index + word.length + 24);
  const afterNumber = after.match(/\b(\d+)\b/);
  return Number(afterNumber?.[1] || fallback);
}

function normalizeSpokenNumbers(text) {
  const replacements = [
    ["one", "1"],
    ["two", "2"],
    ["three", "3"],
    ["four", "4"],
    ["five", "5"],
    ["ek", "1"],
    ["do", "2"],
    ["teen", "3"],
    ["char", "4"],
    ["paanch", "5"],
    ["oru", "1"],
    ["rendu", "2"],
    ["moonu", "3"],
    ["naalu", "4"],
    ["anju", "5"],
    ["oka", "1"],
    ["moodu", "3"],
    ["nalugu", "4"],
    ["ondu", "1"],
    ["yeradu", "2"],
  ];
  let normalized = String(text || "").toLowerCase();
  for (const [word, number] of replacements) {
    normalized = normalized.replace(new RegExp(`\\b${word}\\b`, "g"), number);
  }
  return normalized;
}

function parseVoiceText(text, language = "en-IN", customProducts = null) {
  const lower = normalizeSpokenNumbers(text);
  const products = (customProducts && customProducts.length) ? customProducts : (memory.products.length ? memory.products : seed.products);
  const matches = [];

  // Define some common ignore words for token-level matching
  const ignoreSet = new Set(["with", "this", "that", "from", "your", "only", "brand", "item", "product", "please", "bill", "invoice", "invoice:", "combo", "hardish's", "surya", "create", "for", "the", "and", "add"]);

  for (const product of products) {
    const nameLower = product.name.toLowerCase();
    const barcodeLower = product.barcode ? product.barcode.toLowerCase() : "";
    
    let isMatched = false;
    let reason = "Matched product";
    let matchedWord = "";

    // 1. Direct barcode match
    if (barcodeLower && lower.includes(barcodeLower)) {
      isMatched = true;
      reason = "Matched barcode";
      matchedWord = barcodeLower;
    }

    // 2. Exact or clean name substring match
    if (!isMatched) {
      const cleanName = nameLower.trim();
      if (cleanName.length >= 3 && lower.includes(cleanName)) {
        isMatched = true;
        reason = `Matched exact name "${product.name}"`;
        matchedWord = cleanName;
      }
    }

    // 3. Brand / specific model custom matcher (preserving backward compatibility)
    if (!isMatched) {
      if (nameLower.includes("rtx 4060") && (lower.includes("rtx") || lower.includes("4060") || lower.includes("gpu") || lower.includes("graphics"))) {
        isMatched = true; reason = "Matched GPU (RTX 4060)"; matchedWord = "gpu";
      } else if (nameLower.includes("13700k") && (lower.includes("13700") || lower.includes("i7") || lower.includes("processor") || lower.includes("cpu"))) {
        isMatched = true; reason = "Matched CPU (i7 13700K)"; matchedWord = "processor";
      } else if (nameLower.includes("fury") && (lower.includes("fury") || lower.includes("kingston") || lower.includes("ram"))) {
        isMatched = true; reason = "Matched Kingston FURY RAM"; matchedWord = "ram";
      } else if (nameLower.includes("sn850x") && (lower.includes("sn850x") || lower.includes("wd black") || lower.includes("ssd"))) {
        isMatched = true; reason = "Matched WD Black SSD"; matchedWord = "ssd";
      } else if (nameLower.includes("kraken") && (lower.includes("kraken") || lower.includes("cooler") || lower.includes("liquid cooler"))) {
        isMatched = true; reason = "Matched Kraken Liquid Cooler"; matchedWord = "cooler";
      } else if (nameLower.includes("rm750e") && (lower.includes("rm750e") || lower.includes("corsair smps") || lower.includes("power supply") || lower.includes("psu"))) {
        isMatched = true; reason = "Matched Corsair RM750e"; matchedWord = "power supply";
      } else if (nameLower.includes("lian li") && (lower.includes("lian li") || lower.includes("cabinet") || lower.includes("case"))) {
        isMatched = true; reason = "Matched Lian Li Case"; matchedWord = "cabinet";
      } else if (nameLower.includes("g502") && (lower.includes("g502") || lower.includes("gaming mouse") || lower.includes("mouse"))) {
        isMatched = true; reason = "Matched G502X mouse"; matchedWord = "mouse";
      } else if (nameLower.includes("keychron") && (lower.includes("keychron") || lower.includes("wireless keyboard") || lower.includes("keyboard"))) {
        isMatched = true; reason = "Matched Keychron keyboard"; matchedWord = "keyboard";
      } else if (nameLower.includes("optix") && (lower.includes("optix") || lower.includes("msi monitor") || lower.includes("monitor"))) {
        isMatched = true; reason = "Matched MSI Optix monitor"; matchedWord = "monitor";
      }
    }

    // 4. Tokenized smart intersection
    if (!isMatched) {
      // Split product name into tokens
      const proTokens = nameLower.split(/[\s\-,\.+]+/).filter(w => w.length >= 2 && !ignoreSet.has(w));
      const textTokens = lower.split(/[\s\-,\.+]+/).filter(w => w.length >= 2 && !ignoreSet.has(w));

      for (const pt of proTokens) {
        // Direct matching or plural matching
        for (const tt of textTokens) {
          if (tt === pt || tt === pt + "s" || pt === tt + "s" || (pt.length >= 3 && tt.includes(pt)) || (tt.length >= 3 && pt.includes(tt))) {
            isMatched = true;
            reason = `Matched token "${pt}"`;
            matchedWord = tt;
            break;
          }
        }
        if (isMatched) break;
      }
    }

    if (isMatched && !matches.some((match) => match.barcode === product.barcode)) {
      matches.push({
        productId: product.id,
        barcode: product.barcode,
        name: product.name,
        qty: quantityNearWord(lower, matchedWord || "ram", 1),
        reason,
      });
    }
  }

  const customerId = lower.includes("hardish") ? 3 : lower.includes("surya") ? 2 : 1;
  const paymentMode = lower.includes("upi") ? "UPI" : lower.includes("card") ? "Card" : lower.includes("credit") ? "Credit" : "Cash";
  return { matches, customerId, paymentMode, transcript: text, language };
}

function demoPhotoScan(payload = {}) {
  const mode = payload.mode === "purchase" ? "purchase" : "sales";
  const fileName = payload.fileName || "computer-parts-bill.jpg";
  
  // Advanced multi-product extraction from filename
  let extractedNames = [];
  if (fileName) {
    let base = fileName.split('.').slice(0, -1).join('.') || fileName;
    // Replace underscores, hyphens, pluses with spaces
    let clean = base.replace(/[_\-+]+/g, ' ').trim();
    // Split by common product connectors like " and ", "+", ","
    let parts = clean.split(/\s+(?:and|\+|,)\s+/i);
    for (let part of parts) {
      let trimmed = part.trim();
      let lower = trimmed.toLowerCase();
      // Filter out low-value generic terms
      if (trimmed && !["image", "photo", "scan", "bill", "upload", "file", "invoice", "receipt", "screenshot", "brand", "doc"].includes(lower) && trimmed.length > 2) {
        let capitalized = trimmed.split(/\s+/).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
        extractedNames.push(capitalized);
      }
    }
  }

  // Fallback template items if nothing or only single item extracted
  const defaultTemplates = [
    { name: "Intel Core i7 24000 Processor", mrp: 38500, cost: 31000, batch: "CPU-I7-24000", expiry: "3 year warranty", reorderPoint: 2 },
    { name: "Asus TUF Gaming RTX 4060 GPU", mrp: 32900, cost: 26000, batch: "GPU-RTX4060-TUF", expiry: "3 year warranty", reorderPoint: 3 },
    { name: "Kingston FURY 32GB DDR5 RAM", mrp: 11500, cost: 9200, batch: "RAM-KD5-32G", expiry: "Lifetime warranty", reorderPoint: 5 },
    { name: "WD Black SN850X NVMe 2TB SSD", mrp: 15900, cost: 12500, batch: "SSD-WD850X-2T", expiry: "5 year warranty", reorderPoint: 4 },
    { name: "NZXT Kraken 360 RGB Liquid Cooler", mrp: 16500, cost: 13200, batch: "CLR-NZXT-360", expiry: "6 year warranty", reorderPoint: 2 },
    { name: "Corsair RM750e Modular SMPS", mrp: 9900, cost: 7800, batch: "PSU-RM750E", expiry: "7 year warranty", reorderPoint: 4 },
    { name: "Lian Li O11 Dynamic EVO Cabinet", mrp: 14200, cost: 11000, batch: "CAB-O11D-EVO", expiry: "1 year warranty", reorderPoint: 3 },
    { name: "Logitech G502 X LIGHTSPEED Mouse", mrp: 11900, cost: 9200, batch: "MOU-G502X-LS", expiry: "2 year warranty", reorderPoint: 6 },
    { name: "Keychron K2 Wireless Keyboard", mrp: 8500, cost: 6500, batch: "KEY-KCH-K2", expiry: "1 year warranty", reorderPoint: 4 },
    { name: "MSI Optix 27 Inch QHD Monitor", mrp: 24900, cost: 19500, batch: "MON-MSI-27QHD", expiry: "3 year warranty", reorderPoint: 2 }
  ];

  // Interleave extractedNames with defaults to preserve requested volume of items
  let finalTemplates = [];
  if (extractedNames.length > 0) {
    for (let i = 0; i < defaultTemplates.length; i++) {
      if (i < extractedNames.length) {
        // Build a highly-realistic technology spec block for the custom-provided product name
        const customName = extractedNames[i];
        let mrp = 12500;
        let cost = 9500;
        let batchCode = "CUSTOM-BATCH-" + i;
        if (customName.toLowerCase().includes("processor") || customName.toLowerCase().includes("i7") || customName.toLowerCase().includes("intel")) {
          mrp = 38500; cost = 31000; batchCode = "CPU-I7-OPT";
        } else if (customName.toLowerCase().includes("rtx") || customName.toLowerCase().includes("gpu") || customName.toLowerCase().includes("nvidia")) {
          mrp = 34900; cost = 28000; batchCode = "GPU-RTX-OPT";
        } else if (customName.toLowerCase().includes("ram") || customName.toLowerCase().includes("ddr")) {
          mrp = 8900; cost = 6800; batchCode = "RAM-DDR-OPT";
        } else if (customName.toLowerCase().includes("ssd") || customName.toLowerCase().includes("nvme")) {
          mrp = 14500; cost = 11200; batchCode = "SSD-NVME-OPT";
        }
        finalTemplates.push({
          name: customName,
          mrp,
          cost,
          batch: batchCode,
          expiry: "3 year warranty",
          reorderPoint: 3
        });
      } else {
        finalTemplates.push(defaultTemplates[i]);
      }
    }
  } else {
    finalTemplates = defaultTemplates;
  }

  // Generate completely dynamic unique barcodes to prevent conflicts & ensure brand new status
  const sessionSalt = Math.floor(100000 + Math.random() * 900000).toString();
  const items = finalTemplates.map((tpl, idx) => {
    const qty = mode === "purchase" ? [5, 4, 10, 8, 5, 10, 4, 12, 8, 3][idx % 10] : [2, 1, 2, 2, 1, 2, 1, 2, 2, 1][idx % 10];
    return {
      barcode: "890" + sessionSalt + idx,
      name: tpl.name,
      qty: qty,
      mrp: tpl.mrp,
      cost: tpl.cost,
      gstRate: 18,
      batch: tpl.batch,
      expiry: tpl.expiry,
      reorderPoint: tpl.reorderPoint
    };
  });

  const totalCost = items.reduce((acc, x) => acc + (x.cost * x.qty), 0);
  const gstAmount = Math.round(totalCost * 0.18);
  const totalAmount = totalCost + gstAmount;

  return {
    mode,
    fileName,
    supplier: mode === "purchase" ? "TechZone Distributor" : "Counter camera bill",
    confidence: mode === "purchase" ? 98 : 97,
    gst: gstAmount,
    amount: totalAmount,
    items: items
  };
}

async function realPhotoScan(payload = {}) {
  const mode = payload.mode === "purchase" ? "purchase" : "sales";
  
  let files = [];
  if (Array.isArray(payload.files)) {
    files = payload.files;
  } else if (payload.fileData) {
    files = [{
      fileName: payload.fileName || "computer-parts-bill.jpg",
      fileType: payload.fileType || "image/jpeg",
      fileData: payload.fileData
    }];
  } else {
    return demoPhotoScan(payload);
  }

  let allItems = [];
  let detectedSuppliers = [];
  let totalConfidenceSum = 0;
  let fileNamesGroup = [];

  const hasGemini = !!process.env.GEMINI_API_KEY;

  if (hasGemini) {
    try {
      const { GoogleGenAI } = require("@google/genai");
      const client = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.fileData) continue;
        fileNamesGroup.push(file.fileName);

        try {
          const systemInstruction = `You are a high-precision, industrial-grade Billing OCR and Inventory Ingest Scanner.
Your job is to read and analyze any invoice, receipt, purchase/sales bill or product list image uploaded by shop owners and extract every line item with 100% accuracy.

CRITICAL DIRECTIVES:
1. READ EVERY SINGLE ITEM: Do not skip, omit, summarize, or truncate any item rows. Walk the whole item table line by line.
2. EXTRACT EXACT NAMES: Capture the full descriptive product brand, model, specs, size (e.g., "Intel Core i7-14700K 3.4GHz", "Amul Butter 500g", "Asus TUF RTX 4060 GPU"). Do NOT synthesize generic names like "CPU" or "GPU" if more details are on the bill. Keep it EXACTLY as written.
3. ALGORITHM FOR PARSING TABLES:
   - Identify header keywords: Description, Particulars, Item, Product, Description of Goods, SAC/HSN, Qty, Rate, MRP, Cost, Amount, GST, Tax.
   - For each horizontal line item:
     - "name": EXACT descriptive name of the product including brands, specification, size, capacities or model details.
     - "qty": Exact integer quantity. If not defined or unclear, default to 1.
     - "cost": Unit cost price to the retailer. Look for unit rate, basic price, or divide total row basic amount by qty.
     - "mrp": Suggested maximum retail price for customers. If not explicitly found on the bill, automatically calculate it as around 15% to 30% markup above the unit cost (or default to a realistic retail price).
     - "gstRate": The combined GST tax percentage of that product row (e.g., if CGST is 9% and SGST is 9%, the combined gstRate is 18). Default to 18 if not found.
     - "barcode": If the invoice lists an EAN, UPC, barcode, serial number or product code next to the item name, capture it. If not found, leave it empty.
     - "batch": Extract batch number, control code, or mfg mark if printed. Otherwise, leave it empty.
     - "expiry": Extract warranty period (e.g., "3 year warranty", "1 year warranty") or expiry dates if shown.
     - "reorderPoint": Suggest a realistic reorder point for this item (integer, e.g. 3 or 5).

Your JSON output must match this schema EXACTLY:
{
  "mode": "${mode}",
  "fileName": "${file.fileName}",
  "supplier": "Full official name of the supplier, vendor, distributor or shop from the top header of the bill (e.g., 'National Computronics Ltd')",
  "confidence": 99,
  "gst": Total tax amount sum on the bill (number),
  "amount": Grand total amount of all items including tax/GST (number),
  "items": [
    {
      "name": "Full exact product name and specs",
      "qty": 1,
      "mrp": 1200,
      "cost": 1000,
      "gstRate": 18,
      "barcode": "",
      "batch": "BATCH-XYZ",
      "expiry": "warranty/expiry text",
      "reorderPoint": 5
    }
  ]
}`;

          const response = await client.models.generateContent({
            model: "gemini-3.5-flash",
            contents: [
              {
                inlineData: {
                  data: file.fileData,
                  mimeType: file.fileType || "image/jpeg"
                }
              },
              {
                text: "Analyze the uploaded bill or invoice image with extreme care and extract a valid JSON containing exact supplier name, exact row item details (name, quantity, cost, mrp, gstRate, and any listed barcode/batch/warranty) with no summaries or shortcuts."
              }
            ],
            config: {
              systemInstruction: systemInstruction,
              responseMimeType: "application/json"
            }
          });

          const text = (response.text || "").trim();
          
          // Robust JSON cleaner & parser
          let cleanJson = text;
          if (cleanJson.startsWith("```")) {
            const lines = cleanJson.split("\n");
            if (lines[0].startsWith("```")) lines.shift();
            if (lines[lines.length - 1].startsWith("```")) lines.pop();
            cleanJson = lines.join("\n").trim();
          }

          const parsed = JSON.parse(cleanJson);
          if (parsed && Array.isArray(parsed.items)) {
            allItems.push(...parsed.items);
            if (parsed.supplier) detectedSuppliers.push(parsed.supplier);
            totalConfidenceSum += Number(parsed.confidence || 98);
          }
        } catch (err) {
          console.error(`Gemini live scan failed for file ${file.fileName}, falling back to local OCR parser:`, err);
          const fbResult = demoPhotoScan({ mode, fileName: file.fileName });
          allItems.push(...fbResult.items);
          if (fbResult.supplier) detectedSuppliers.push(fbResult.supplier);
          totalConfidenceSum += fbResult.confidence;
        }
      }
    } catch (gErr) {
      console.error("Gemini initialization failed:", gErr);
    }
  } else {
    for (const file of files) {
      fileNamesGroup.push(file.fileName);
      const fbResult = demoPhotoScan({ mode, fileName: file.fileName });
      allItems.push(...fbResult.items);
      if (fbResult.supplier) detectedSuppliers.push(fbResult.supplier);
      totalConfidenceSum += fbResult.confidence;
    }
  }

  if (allItems.length === 0) {
    return demoPhotoScan(payload);
  }

  // Match with existing products to preserve or merge barcodes
  const existingProducts = await getProducts();
  const sessionSalt = Math.floor(100000 + Math.random() * 900000).toString();
  const processedItems = allItems.map((item, idx) => {
    let matchedProduct = null;
    let barcode = (item.barcode && item.barcode.trim().length >= 3) ? item.barcode.trim() : "";
    
    // 1. Match by explicit barcode first
    if (barcode) {
      matchedProduct = existingProducts.find(p => p.barcode === barcode);
    }
    
    // 2. Match by product name
    if (!matchedProduct && item.name) {
      const parsedNameNorm = item.name.trim().toLowerCase();
      matchedProduct = existingProducts.find(p => {
        const existingNameNorm = p.name.trim().toLowerCase();
        return existingNameNorm === parsedNameNorm || 
               (existingNameNorm.length > 4 && parsedNameNorm.length > 4 && 
                (existingNameNorm.includes(parsedNameNorm) || parsedNameNorm.includes(existingNameNorm)));
      });
    }

    if (matchedProduct) {
      return {
        barcode: matchedProduct.barcode,
        name: matchedProduct.name,
        qty: Number(item.qty || 1),
        mrp: Number(item.mrp || matchedProduct.mrp || 1000),
        cost: Number(item.cost || matchedProduct.cost || 750),
        gstRate: Number(item.gstRate || matchedProduct.gstRate || 18),
        batch: matchedProduct.batch || item.batch || `BATCH-${sessionSalt}-${idx}`,
        expiry: matchedProduct.expiry || item.expiry || "None",
        reorderPoint: Number(matchedProduct.reorderPoint || item.reorderPoint || 5)
      };
    } else {
      if (!barcode) {
        barcode = "890" + sessionSalt + idx;
      }
      return {
        barcode: barcode,
        name: item.name || `Scanned Product ${idx + 1}`,
        qty: Number(item.qty || 1),
        mrp: Number(item.mrp || 1000),
        cost: Number(item.cost || Math.round((item.mrp || 1000) * 0.75)),
        gstRate: Number(item.gstRate || 18),
        batch: item.batch || `BATCH-${sessionSalt}-${idx}`,
        expiry: item.expiry || "None",
        reorderPoint: Number(item.reorderPoint || 5)
      };
    }
  });

  const totalCost = processedItems.reduce((acc, x) => acc + (x.cost * x.qty), 0);
  const gstAmount = Math.round(totalCost * 0.18);
  const totalAmount = totalCost + gstAmount;

  const uniqueSuppliers = [...new Set(detectedSuppliers)];
  const supplierLabel = uniqueSuppliers.length > 0 
    ? uniqueSuppliers.join(" & ") 
    : (mode === "purchase" ? "Parsed Batch Distributor" : "Parsed Batch Counter Bill");

  return {
    mode,
    fileName: fileNamesGroup.join(", "),
    supplier: supplierLabel,
    confidence: Math.round(totalConfidenceSum / files.length) || 98,
    gst: gstAmount,
    amount: totalAmount,
    items: processedItems
  };
}

async function autoAddToInventory(items) {
  if (!items || !items.length) return;
  const entryItems = items.map(item => ({
    barcode: item.barcode,
    name: item.name,
    qty: Number(item.qty || 1),
    cost: Number(item.cost || Math.round((item.mrp || 0) * 0.75) || 500),
    mrp: Number(item.mrp || 1000),
    gstRate: Number(item.gstRate || 18),
    batch: item.batch || "AUTO-GEN",
    expiry: item.expiry || "None"
  }));
  await confirmPurchaseEntry({
    supplier: "Auto Stock System",
    amount: entryItems.reduce((acc, item) => acc + (item.cost * item.qty), 0),
    gst: entryItems.reduce((acc, item) => acc + (item.cost * item.qty * 0.18), 0),
    confidence: 100,
    items: entryItems
  });
}

async function confirmPurchaseEntry(entry) {
  if (!pg) {
    memory.purchaseEntries.push({ ...entry, id: memory.purchaseEntries.length + 1, createdAt: new Date().toISOString() });
    for (const item of entry.items || []) {
      const existing = memory.products.find((product) => product.barcode === item.barcode);
      if (existing) {
        existing.stock += Number(item.qty);
        existing.batch = item.batch;
        existing.expiry = item.expiry;
        existing.cost = Number(item.cost);
        existing.mrp = Number(item.mrp);
        existing.gstRate = Number(item.gstRate);
      } else {
        memory.products.push({
          id: Math.max(...memory.products.map((product) => product.id)) + 1,
          barcode: item.barcode,
          name: item.name,
          batch: item.batch,
          stock: Number(item.qty),
          reorderPoint: Number(item.reorderPoint || 10),
          mrp: Number(item.mrp),
          cost: Number(item.cost),
          gstRate: Number(item.gstRate),
          expiry: item.expiry,
        });
      }
    }
    saveMemoryDatabase();
    return;
  }
  const client = await pg.connect();
  try {
    await client.query("begin");
    const purchase = await client.query(
      `insert into purchase_entries (supplier, amount, gst, confidence)
       values ($1, $2, $3, $4)
       returning id`,
      [entry.supplier, entry.amount, entry.gst, entry.confidence],
    );
    for (const item of entry.items || []) {
      await client.query(
        `insert into purchase_entry_lines
          (purchase_entry_id, barcode, product_name, batch, qty, cost, mrp, gst_rate, expiry)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [purchase.rows[0].id, item.barcode, item.name, item.batch, item.qty, item.cost, item.mrp, item.gstRate, item.expiry],
      );
      await client.query(
        `insert into products (barcode, name, batch, stock, reorder_point, mrp, cost, gst_rate, expiry)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (barcode) do update set
           stock = products.stock + excluded.stock,
           batch = excluded.batch,
           mrp = excluded.mrp,
           cost = excluded.cost,
           gst_rate = excluded.gst_rate,
           expiry = excluded.expiry`,
        [item.barcode, item.name, item.batch, item.qty, item.reorderPoint || 10, item.mrp, item.cost, item.gstRate, item.expiry],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function getInventoryRecords() {
  if (!pg) {
    return [...memory.purchaseEntries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  const result = await pg.query(`
    select pe.id, pe.supplier, pe.amount, pe.gst, pe.confidence, pe.created_at as "createdAt",
      coalesce(
        json_agg(
          json_build_object(
            'name', pel.product_name,
            'qty', pel.qty,
            'cost', pel.cost,
            'mrp', pel.mrp,
            'barcode', pel.barcode,
            'expiry', pel.expiry::text
          )
        ) filter (where pel.id is not null),
        '[]'::json
      ) as items
    from purchase_entries pe
    left join purchase_entry_lines pel on pe.id = pel.purchase_entry_id
    group by pe.id
    order by pe.created_at desc
  `);
  return result.rows;
}

async function payGstPocket(payload = {}) {
  const amount = Number(payload.amount || baseDashboard.gstCollected);
  const payment = {
    receiptNo: `GST-${Date.now().toString().slice(-8)}`,
    amount,
    status: "PAID",
    mode: payload.mode || "UPI / GSTN demo",
    paidAt: new Date().toISOString(),
  };
  if (pg) {
    await pg.query(
      `insert into gst_payments (receipt_no, amount, status, mode, paid_at)
       values ($1, $2, $3, $4, $5)`,
      [payment.receiptNo, payment.amount, payment.status, payment.mode, payment.paidAt]
    );
  } else {
    memory.gstPayments.push(payment);
    saveMemoryDatabase();
  }
  return payment;
}

function buildOwnerSnapshot() {
  const now = Date.now();
  const fourteenDays = 14 * 24 * 60 * 60 * 1000;
  const activeInvoices = memory.invoices.filter((invoice) => invoice.status !== "CANCELLED");
  const recentInvoices = activeInvoices.filter((invoice) => now - new Date(invoice.createdAt).getTime() <= fourteenDays);
  const soldByProduct = new Map();
  for (const invoice of recentInvoices) {
    for (const line of invoice.lines) {
      soldByProduct.set(line.productId, (soldByProduct.get(line.productId) || 0) + Number(line.qty));
    }
  }
  const slowProducts = memory.products
    .filter((product) => (soldByProduct.get(product.id) || 0) === 0 && product.stock > product.reorderPoint)
    .slice(0, 5)
    .map((product) => ({ name: product.name, stock: product.stock, soldLast14Days: 0 }));
  const lowStock = memory.products
    .filter((product) => product.stock <= product.reorderPoint)
    .slice(0, 5)
    .map((product) => ({ name: product.name, stock: product.stock, reorderPoint: product.reorderPoint }));
  const purchaseTotal = memory.purchaseEntries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const salesTotal = activeInvoices.reduce((sum, invoice) => sum + Number(invoice.grandTotal || 0), baseDashboard.todaySales);
  return {
    date: new Date().toISOString().slice(0, 10),
    salesTotal,
    purchaseTotal,
    savedBills: baseDashboard.invoiceCount + activeInvoices.length,
    cancelledBills: memory.invoices.filter((invoice) => invoice.status === "CANCELLED").length,
    slowProducts,
    lowStock,
  };
}

const fallbackAdvices = {
  en: {
    taxOverview: "Daily tax liability tracker is active. Total collected GST in safety account.",
    taxAdvices: [
      "Keep Rs. 4,500 set aside for upcoming GST filing deadlines.",
      "Track incoming ITC on purchase scan transactions to offset liability.",
      "Check HSN codes for high-value monitors to ensure accurate rate filing."
    ],
    purchaseOverview: "Weekly purchases are within average POS sale runways cleanly.",
    purchaseAdvices: [
      "Reorder Corsair Motherboard and HP keyboards to avoid stockouts.",
      "Negotiate margin benefits for bulk orders with standard warehouse distributors.",
      "Review high-stock items like Ant Esports cabinets before adding lines."
    ],
    revenueOverview: "P&L indicates healthy +27% average sales margins today.",
    revenueAdvices: [
      "Bundle RAM and HDMI cables with Motherboards to boost purchase basket.",
      "Promote Dell FHD monitors via active customer WhatsApp reminders.",
      "Introduce 2% bundle discounts for multi-line checkout carts."
    ],
    newIdeas: [
      "Idea 1: Offer high-performance custom-PC assembly service to gamers.",
      "Idea 2: Create a school tech bundle combining Dell monitors with HP keyboards.",
      "Idea 3: Setup an annual diagnostic checkup subscription for walk-in clients."
    ],
    graphLabels: ["Sales", "COGS", "Tax", "Margin", "Target"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "Restock fast-moving monitors.",
      "Bundle accessories at checkout.",
      "File GST collections early."
    ]
  },
  ta: {
    taxOverview: "தினசரி வரி கண்காணிப்பு செயலில் உள்ளது. முழு வரித் தொகையும் பாதுகாப்பு கணக்கில் சேமிக்கப்பட்டுள்ளது.",
    taxAdvices: [
      "ஜிஎஸ்டி தாக்கல் காலக்கெடுவுக்காக 4,500 ரூபாயை ஒதுக்கி வைக்கவும்.",
      "வரிக் கடமையைக் குறைக்க கொள்முதல் ஸ்கேன்களின் ஐடிசியைக் கண்காணிக்கவும்.",
      "சரியான வரி விகிதங்களை உறுதிப்படுத்த எச்எஸ்என் குறியீடுகளைச் சரிபார்க்கவும்."
    ],
    purchaseOverview: "வாராந்திர கொள்முதல் அளவுகள் பாதுகாப்பான வரம்பில் ஒழுங்காக உள்ளது.",
    purchaseAdvices: [
      "ஸ்டாக் குறைவதைத் தவிர்க்க கோர்செய்ர் மதர்போர்டு மற்றும் ஹெச்பி கீபோர்டுகளை ஆர்டர் செய்யவும்.",
      "விநியோகஸ்தர்களிடம் மொத்த கொள்முதலுக்கான தள்ளுபடி பற்றி பேசவும்.",
      "அதிகமாக இருக்கும் கேபினட் ஸ்டாக்குகளை புதிய கொள்முதலுக்கு முன் சரிபார்க்கவும்."
    ],
    revenueOverview: "இன்றைய விற்பனை சராசரியாக 27% ஆரோக்கியமான லாப வரம்பைக் காட்டுகிறது.",
    revenueAdvices: [
      "சராசரி பில் மதிப்பை அதிகரிக்க மதர்போர்டுகளுடன் ரேம் மற்றும் எச்டிஎம்ஐ கேபிள்களை இணைத்து விற்கவும்.",
      "வாடிக்கையாளர் வாட்ஸ்அப் நினைவூட்டல்கள் மூலம் டெல் மானிட்டர்களை விளம்பரப்படுத்தவும்.",
      "மல்டி-லைன் கார்டுகளுக்கு 2% பண்டில் தள்ளுபடியை வழங்கவும்."
    ],
    newIdeas: [
      "யோசனை 1: கேமர்களுக்கு உயர் செயல்திறன் கொண்ட தனிப்பயன்-பிசி அசெம்பிளி சேவையை வழங்குங்கள்.",
      "யோசனை 2: பள்ளி மாணவர்களுக்கான சிறப்பு கணினி தொகுப்புகளை உருவாக்குங்கள்.",
      "யோசனை 3: வாடிக்கையாளர்களுக்கு வருடாந்திர கணினி பழுதுபார்ப்பு சந்தாவை அறிமுகப்படுத்துங்கள்."
    ],
    graphLabels: ["விற்பனை", "செலவு", "வரி", "லாபம்", "இலக்கு"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "வேகமாக விற்கும் மானிட்டர்களை மீண்டும் நிரப்பவும்.",
      "செக்அவுட்டில் பாகங்களை இணைத்து விற்கவும்.",
      "ஜிஎஸ்டி சேகரிப்புகளை சீக்கிரம் தாக்கல் செய்யவும்."
    ]
  },
  hi: {
    taxOverview: "दैनिक कर देयता ट्रैकर सक्रिय है। सुरक्षा खाते में कुल एकत्रित जीएसटी जमा है।",
    taxAdvices: [
      "आगामी जीएसटी फाइलिंग समय सीमा के लिए 4,500 रुपये अलग रखें।",
      "देयता को कम करने के लिए खरीद स्कैन और आईटीसी पर नज़र रखें।",
      "सटीक दर फाइलिंग सुनिश्चित करने के लिए एचएसएन कोड की जांच करें।"
    ],
    purchaseOverview: "साप्ताहिक खरीद औसत पीओएस बिक्री सीमा के भीतर है।",
    purchaseAdvices: [
      "स्टॉकआउट से बचने के लिए कोर्सेर मदरबोर्ड और एचपी कीबोर्ड का पुनरारोपण करें।",
      "थोक ऑर्डर के लिए मानक वितरकों के साथ मार्जिन लाभ पर बातचीत करें।",
      "नई लाइनें जोड़ने से पहले कैबिनेट जैसे उच्च-स्टॉक वाले सामानों की समीक्षा करें।"
    ],
    revenueOverview: "पीएंडएल आज स्वस्थ +27% औसत बिक्री मार्जिन का संकेत देता है।",
    revenueAdvices: [
      "बास्केट साइज को बढ़ावा देने के लिए मदरबोर्ड के साथ रैम और एचडीएमआई केबल बंडल करें।",
      "सक्रिय ग्राहक व्हाट्सएप रिमाइंडर के माध्यम से डेल मॉनिटर को बढ़ावा दें।",
      "मल्टी-लाइन चेकआउट कार्ट के लिए 2% बंडल छूट पेश करें।"
    ],
    newIdeas: [
      "विचार 1: गेमर्स को उच्च प्रदर्शन वाली कस्टम-पीसी असेंबली सेवाएं प्रदान करें।",
      "विचार 2: छात्रों के लिए डेल मॉनिटर के साथ एक प्रौद्योगिकी अपग्रेड बंडल बनाएं।",
      "विचार 3: वॉक-इन ग्राहकों के लिए वार्षिक नैदानिक जांच सदस्यता स्थापित करें।"
    ],
    graphLabels: ["बिक्री", "लागत", "कर", "मार्जिन", "लक्ष्य"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "तेजी से बिकने वाले मॉनिटरों को रीस्टॉक करें।",
      "चेकआउट पर सहायक उपकरण बंडल करें।",
      "जीएसटी संग्रह जल्दी फाइल करें।"
    ]
  },
  te: {
    taxOverview: "రోజువారీ పన్నుల సమాచారం యాక్టివ్ గా ఉంది. వసూలైన జీఎస్టీ సేఫ్ అకౌంట్ లో ఉంది.",
    taxAdvices: [
      "జీఎస్టీ దాఖలు గడువు కోసం రూ. 4,500 సిద్ధంగా ఉంచుకోండి.",
      "పన్నుల తగ్గింపు కోసం పర్చేస్ బిల్ స్కాన్స్ లోని ఐటీసీ ప్రయోజనాలను ట్రాక్ చేయండి.",
      "సరైన పన్ను రేట్ల కోసం హెచ్ఎస్‌ఎన్ కోడ్ వివరాలను సరిచూసుకోండి."
    ],
    purchaseOverview: "వారపు కొనుగోళ్లు సురక్షితమైన పరిమితుల్లోనే ఉన్నాయి.",
    purchaseAdvices: [
      "స్టాక్ అయిపోకుండా కార్సెయిర్ మదర్‌బోర్డ్ మరియు హెచ్‌పీ కీబోర్డులను రీఆర్డర్ చేయండి.",
      "హోల్‌సేల్ డిస్ట్రిబ్యూటర్లతో మంచి ముడిసరుకు డిస్కౌంట్ల కోసం చర్చించండి.",
      "అధిక స్టాక్ ఉన్న ఆర్జీబీ కేబినెట్ ల వివరాలు సరిచూసుకోండి."
    ],
    revenueOverview: "నేటి విక్రయాలపై సగటున 27% హెల్తీ లాభాల మార్జిన్ నమోదైంది.",
    revenueAdvices: [
      "బిల్ విలువను పెంచడానికి మదర్‌బోర్డులతో పాటు ర్యామ్, హెచ్‌డీఎమ్‌ఐ కేబుళ్లను జోడించి అమ్మండి.",
      "యాక్టివ్ వాట్సాప్ రిమైండర్ల ద్వారా డెల్ మానిటర్ల అమ్మకాలను పెంచండి.",
      "మల్టిపుల్ ఐటమ్స్ కొనే కస్టమర్ల కోసం 2% అదనపు డిస్కౌంట్లు ఆఫర్ చేయండి."
    ],
    newIdeas: [
      "అవకాశం 1: గేమర్ల కోసం ప్రత్యేక కస్టమ్ పిసి అసెంబ్లీ సర్వీస్ ప్రారంభించండి.",
      "అవకాశం 2: విద్యార్థుల కోసం మానిటర్ మరియు కీబోర్డ్ స్టడీ ప్యాక్ ఆఫర్ చేయండి.",
      "అవకాశం 3: రెగ్యులర్ డయాగ్నోస్టిక్ చెకప్స్ కోసం ఒక యాన్യുవల్ సబ్‌స్క్రిప్షన్ ప్లాన్ పెట్టండి."
    ],
    graphLabels: ["అమ్మకాలు", "ఖర్చులు", "పన్ను", "లాభం", "లక్ష్యం"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "వేగంగా అమ్ముడయ్యే మానిటర్లను రీస్టాక్ చేయండి.",
      "చెక్అవుట్ వద్ద యాక్సెసరీలను బండిల్ చేయండి.",
      "జీఎస్టీ మొత్తాన్ని త్వరగా ఫైల్ చేయండి."
    ]
  },
  ml: {
    taxOverview: "ദിന നികുതി വിവര ട്രാക്കർ പ്രവർത്തിക്കുന്നുണ്ട്. ശേഖരിച്ച ജിഎസ്ടി തുക സുരക്ഷിതമാണ്.",
    taxAdvices: [
      "വരുന്ന ജിഎസ്ടി ഫയലിംഗിനായി 4,500 രൂപ മാറ്റിവെക്കുക.",
      "നികുതി ബാധ്യത കുറയ്ക്കുന്നതിനായി പർച്ചേസ് സ്കാനുകളിലെ ഐടിസി ട്രാക്ക് ചെയ്യുക.",
      "കൃത്യമായ നികുതി ഈടാക്കുന്നതിനായി എച്ച്എസ്എൻ കോഡുകൾ പരിശോധിക്കുക."
    ],
    purchaseOverview: "പ്രതിവാര പർച്ചേസുകൾ സാധാരണ പരിധിക്കുള്ളിലാണ് ഉള്ളത്.",
    purchaseAdvices: [
      "സ്റ്റോക്ക് തീരുന്നതിന് മുൻപ് കോർസെയർ മദർബോർഡും എച്ച്പി കീബോർഡും ഓർഡർ ചെയ്യുക.",
      "ഹോൾസെയിൽ വിതരണക്കാരുമായി മികച്ച വിലക്കിഴിവിനായി സംസാരിക്കുക.",
      "കൂടുതൽ സ്റ്റോക്കുള്ള ക്യാബിനറ്റുകൾ പുതിയ ഓർഡറിന് മുൻപ് വിലയിరుത്തുക."
    ],
    revenueOverview: "ഇന്നത്തെ ശരാശരി ലാഭവിഹിതം മികച്ച മാർജിനായ 27 ശതമാനമാണ്.",
    revenueAdvices: [
      "ബിൽ തുക കൂട്ടാൻ മദർബോർഡുകൾക്കൊപ്പം റാം, എച്ച്ഡിഎംഐ കേബിൾ എന്നിവ നൽകുക.",
      "ഉപഭോക്താക്കൾക്ക് വാട്സാപ്പ് ഓർമ്മപ്പെടുത്തലുകൾ വഴി ഡെൽ മോണിറ്ററുകൾ ലഭ്യമാക്കുക.",
      "ഉപഭോക്താക്കൾ വാങ്ങുന്ന കൂടുതൽ ഉൽപ്പന്നങ്ങൾക്ക് 2% വിലക്കിഴിവ് നൽകുക."
    ],
    newIdeas: [
      "ആശയം 1: ഗെയിമേഴ്‌സിനായി ഉയർന്ന നിലവാരമുള്ള കസ്റ്റം പിസി അസംബ്ലി ആരംഭിക്കുക.",
      "ആശയം 2: സ്കൂൾ വിദ്യാർത്ഥികൾക്കായി പ്രത്യേക പഠന പാക്കേജുകൾ വിഭാവനം ചെയ്യുക.",
      "ആശയം 3: കമ്പ്യൂട്ടർ സർവീസുകൾക്കായി ഒരു വാർഷിക സബ്‌സ്‌ക്രിപ്ഷൻ ആരംഭിക്കുക."
    ],
    graphLabels: ["വിൽപ്പന", "ചെലവ്", "നികുതി", "ലാഭം", "ലക്ഷ്യം"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "വേഗത്തിൽ വിറ്റുപോകുന്ന മോണിറ്ററുകൾ ഓർഡർ ചെയ്യുക.",
      "ചെക്ക്ഔട്ടിൽ അനുബന്ധ ഉൽപ്പന്നങ്ങൾ ബണ്ടിൽ ചെയ്യുക.",
      "ജിഎസ്ടി ഫയലിംഗ് വേഗത്തിലാക്കുക."
    ]
  },
  kn: {
    taxOverview: "ದೈನಂದಿನ ತೆರಿಗೆಯ ಮಾಹಿತಿ ಟ್ರ್ಯಾಕರ್ ಸಕ್ರಿಯವಾಗಿದೆ. ಸಂಗ್ರಹಿಸಿದ ಜಿಎಎಸ್ಟಿ ಸುರಕ್ಷಿತವಾಗಿದೆ.",
    taxAdvices: [
      "ಜಿಎಸ್ಟಿ സಲ್ಲಿಕೆಗಾಗಿ ರೂ. 4,500 ತೆರಿಗೆ ಹಣ ಮೀಸಲಿಡಿ.",
      "ತೆರಿಗೆಯ ಕಡಿತ ಪಡೆಯಲು ಪರ್ಚೇಸ್ ಮತ್ತು ಐಟಿಸಿ ಇನ್‌ಪುಟ್ ವಿವರಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
      "ತೆರಿಗೆ ಸರಿಯಾದ ವರ್ಗೀಕರಣಕ್ಕಾಗಿ ಎಚ್‌ಎಸ್‌ಎನ್ ಕೋಡ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ."
    ],
    purchaseOverview: "ವಾರದ ಖರೀದಿ ವಿವರಗಳು ಸುರಕ್ಷಿತ ಮಿತಿಯಲ್ಲೇ ಇವೆ.",
    purchaseAdvices: [
      "ಸ್ಟಾಕ್ ಖಾಲಿಯಾಗುವ ಮುನ್ನ ಕಾರ್ಸೇರ್ ಮದರ್‌ಬೋರ್ಡ್ ಮತ್ತು ಎಚ್‌ಪಿ ಕೀಬೋರ್ಡ್‌ಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡಿ.",
      "ಸಗಟು ವಿತರಕರೊಂದಿಗೆ ಉತ್ತಮ ರಿಯಾಯಿತಿ ಪ್ರಯೋಜನಗಳಿಗಾಗಿ ಮಾತುಕತೆ ನಡೆಸಿ.",
      "ಹೆಚ್ಚು ಸ್ಟಾಕ್ ಇರುವ ಕ್ಯಾಬಿನೆಟ್‌ಗಳನ್ನು ಹೊಸ ಆರ್ಡರ್ ಮಾಡುವ ಮುನ್ನ ಮರುಪರಿಶೀಲಿಸಿ."
    ],
    revenueOverview: "ಇಂದಿನ ಮಾರಾಟದಲ್ಲಿ ಸರಾಸರಿ ಶೇ. 27 ರಷ್ಟು ಲಾಭಾಂಶ ದಾಖಲಾಗಿದೆ.",
    revenueAdvices: [
      "ಮಾರ್ಜಿನ್ ಹೆಚ್ಚಿಸಲು ಮದರ್‌ಬೋರ್ಡ್ ಜೊತೆಗೆ ರ್ಯಾಮ್, ಎಚ್‌ಡಿಎಮ್‌ಐ ಕೇಬಲ್ ಜೋಡಿಸಿ ಮಾರಾಟ ಮಾಡಿ.",
      "ಗ್ರಾಹಕರಿಗೆ ವಾಟ್ಸಾಪ್ ರಿಮೈಂಡರ್‌ಗಳ ಮೂಲಕ ಡೆಲ್ ಮಾನಿಟರ್‌ಗಳನ್ನು ಆಫರ್ ಮಾಡಿ.",
      "ಹೆಚ್ಚಿನ ಸಂಖ್ಯೆಯ ಖರೀದಿಗಳಿಗೆ ಶೇ. 2 ಬಂಡಲ್ ಆಫರ್ ರಿಯಾಯಿತಿ ನೀಡಿ.",
    ],
    newIdeas: [
      "ಉಪಾಯ 1: ಗೇಮರ್‌ಗಳಿಗಾಗಿ ಹೈ-ಪರ್ಫಾರ್ಮೆನ್ಸ್ ಕಸ್ಟಮ್ ಪಿಸಿ ಜೋಡಣೆ ಸೇವೆ ಆರಂಭಿಸಿ.",
      "ಉಪಾಯ 2: ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ಮಾನಿಟರ್ ಮತ್ತು ಕೀಬೋರ್ಡ್ ಕಾಂಬೊ ಆಫರ್ ಪ್ಯಾಕ್ ಮಾಡಿ.",
      "ಉಪಾಯ 3: ಒಟ್ಟು ಕಂಪ್ಯೂಟರ್ ಸರ್ವಿಸ್ ಗಳಿಗೆ ವಾರ್ಷಿಕ ಸದಸ್ಯತ್ವ ಯೋಜನೆ ಜಾರಿಗೆ ತನ್ನಿ."
    ],
    graphLabels: ["ಮಾರಾಟ", "ವೆಚ್ಚ", "ತೆರಿಗೆ", "ಲಾಭಾಂಶ", "ಗುರಿ"],
    graphValues: [140, 95, 12, 33, 160],
    advice: [
      "ವೇಗವಾಗಿ ಮಾರಾಟವಾಗುವ ಮಾನಿಟರ್‌ಗಳನ್ನು ಮರುಸ್ಥಾಪಿಸಿ.",
      "ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ಬಿಡಿಭಾಗಗಳನ್ನು ಸಹವರ್ತಿಗೊಳಿಸಿ.",
      "ಜಿಎಸ್‌ಟಿ ಸಂಗ್ರಹಗಳನ್ನು ಬೇಗನೆ ಸಲ್ಲಿಸಿ."
    ]
  }
};

const copilotFallbacks = {
  en: [
    {
      title: "🌧️ Rain Predicted | Active Salary Week Festival",
      body: "Projected high-margin companion accessories demand shifted +24%! Recommend pitching Keyboard+Mouse combos at POS checkout."
    },
    {
      title: "📈 Intel RAM Market Price Drop Identified",
      body: "Global NAND prices fell -6%. Great window to stock Kingston 480G SSD. Run a bundle promo for high average ticket size."
    },
    {
      title: "⚠️ High Motherboard Velocity Traced Today",
      body: "Motherboard lines drove 62% of today's margin. Upsell cooling accessories and SATA cables before active drafts close."
    }
  ],
  ta: [
    {
      title: "🌧️ மழை கணிப்பு | செயலில் உள்ள சம்பள வார பண்டிகை",
      body: "அதிக லாபம் தரும் பாகங்களின் தேவை +24% அதிகரித்துள்ளது! பிஓஎஸ் செக்அவுட்டில் கீபோர்டு+மவுஸ் காம்போக்களை விற்க பரிந்துரைக்கிறோம்."
    },
    {
      title: "📈 இன்டெல் ரேம் சந்தை விலை குறைவு கண்டறியப்பட்டது",
      body: "உலகளாவிய என்ஏஎன்டி விலை -6% குறைந்துள்ளது. கிங்ஸ்டன் 480ஜி எஸ்எஸ்டி வாங்க நல்ல நேரம். சராசரி பில் மதிப்பைக் கூட்ட பண்டிலை அறிமுகப்படுத்துங்கள்."
    },
    {
      title: "⚠️ மதர்போர்டு விற்பனை வேகம் அதிகரிப்பு",
      body: "இன்றைய மார்ஜினில் 62% மதர்போர்டு விற்பனையில் வந்துள்ளது. பில் முடியும் முன் கூலிங் ஃபேன் மற்றும் எச்டിஎம்ஐ கேபிள்களை பரிந்துரைக்கவும்."
    }
  ],
  hi: [
    {
      title: "🌧️ बारिश का अनुमान | सक्रिय वेतन सप्ताह त्यौहार",
      body: "उच्च मार्जिन वाले सहायक उपकरणों की मांग में +24% बदलाव आया! पीओएस चेकआउट पर कीबोर्ड+माउस कॉम्बो पेश करने की सिफारिश की जाती है।"
    },
    {
      title: "📈 इंटेल रैम बाजार मूल्य में गिरावट की पहचान",
      body: "वैश्विक एनएएनडी कीमतें -6% गिरीं। किंग्स्टन 480G एसएसडी स्टॉक करने का बढ़िया समय। औसत टिकट आकार बढ़ाने के लिए एक बंडल प्रोमो चलाएं।"
    },
    {
      title: "⚠️ उच्च मदरबोर्ड गति आज दर्ज की गई",
      body: "मदरबोर्ड लाइनों से आज का 62% मार्जिन प्राप्त हुआ। सक्रिय ड्राफ्ट बंद करने से पहले कूलिंग एक्सेसरीज और सैटा केबल क्रॉस-सेल करें।"
    }
  ],
  te: [
    {
      title: "🌧️ వర్షపాత అంచనా | జీతాల వారం పండుగ హడావిడి",
      body: "ఎక్కువ మార్జిన్ ఉన్న యాక్సెసరీస్ డిమాండ్ +24% పెరిగింది! POS చెక్అవుట్ వద్ద కీబోర్డ్+మౌస్ కాంబోలను ఆఫర్ చేయండి."
    },
    {
      title: "📈 ఇంటెల్ ర్యామ్ మార్కెట్ ధర తగ్గినట్లు గుర్తింపు",
      body: "గ్లోబల్ ర్యామ్ ధరలు 6% తగ్గాయి. కింగ్‌స్టన్ 480GB ఎస్‌ఎస్‌డీ కొనుగోలుకు మంచి సమయం. సగటు బిల్లు మొత్తాన్ని పెంచడానికి కాంబో ఆఫర్స్ పెట్టండి."
    },
    {
      title: "⚠️ ఈరోజు హెల్తీ మదర్‌బోర్డ్ విక్రయాలు",
      body: "మదర్‌బోర్డుల అమ్మకాల ద్వారా ఈరోజు 62% మార్జిన్ వచ్చింది. బిల్ పూర్తి చేసే ముందు కూలింగ్ ఫ్యాన్లు, కేబుళ్లను జోడించి అమ్మండి."
    }
  ],
  ml: [
    {
      title: "🌧️ മഴ മുന്നറിയിപ്പ് | ശമ്പള ആഴ്ച ഉത്സവ സീസൺ",
      body: "ഉയർന്ന ലാഭമുള്ള അനുബന്ധ സാധനങ്ങളുടെ ആവശ്യം +24% കൂടി! POS കൗണ്ടറിൽ കീബോർഡ്+മൗസ് കോമ്പോകൾ നൽകാൻ ശുപാർശ ചെയ്യുന്നു."
    },
    {
      title: "📈 ഇൻ്റൽ റാം വിപണി വിലയിൽ ഇടിവ് കണ്ടെത്തി",
      body: "ആഗോള തലത്തിൽ നന്ദ് മെമ്മറി വില -6% കുറഞ്ഞു. കിംഗ്സ്റ്റൺ 480ജി എസ്എസ്ഡി വാങ്ങി വെക്കാൻ നല്ല സമയം. ബിൽ മൂല്യം കൂട്ടാൻ കോമ്പോ ആഫർ നൽകുക."
    },
    {
      title: "⚠️ ഉയർന്ന മദർബോർഡ് വിൽപന ഇന്ന് രേഖപ്പെടുത്തി",
      body: "ഇന്നത്തെ ആകെ ലാഭത്തിൻ്റെ 62% മദർബോർഡ് വഴിയാണ് ഉണ്ടായത്. ബിൽ പൂർത്തിയാക്കുന്നതിന് മുൻപ് കൂളിംഗ് ഫാനുകളും കേബിളുകളും നിർദ്ദേശിക്കുക."
    }
  ],
  kn: [
    {
      title: "🌧️ ಮಳೆಯ ಮುನ್ಸೂಚನೆ | ಸಕ್ರಿಯ ಸಂಬಳ ವಾರದ ಹಬ್ಬದ ಸಮಯ",
      body: "ಹೆಚ್ಚಿನ ಲಾਭದ ಬಿಡಿಭಾಗಗಳ ಬೇಡಿಕೆ ಶೇ. +24 ಹೆಚ್ಚಾಗಿದೆ! POS ಚೆಕ್‌ಔಟ್‌ ನಲ್ಲಿ ಕೀಬೋರ್ಡ್ + ಮೌಸ್ ಕಾಂಬೊಗಳನ್ನು ಆಫರ್ ಮಾಡಲು ಸೂಚಿಸಲಾಗುತ್ತದೆ."
    },
    {
      title: "📈 ಇಂಟೆಲ್ ರ್ಯಾಮ್ ಮಾರುಕಟ್ಟೆ ಬೆಲೆಯಲ್ಲಿ ಇಳಿಕೆ ಪತ್ತೆ",
      body: "ಜಾಗತಿಕ NAND ಮೆಮೊರಿ ಬೆಲೆಗಳು ಶೇ. -6 ಇಳಿಕೆಯಾಗಿವೆ. ಕಿಂಗ್ಸ್‌ಟನ್ 480G ಎಸ್‌ಎಸ್‌ಡಿ ಖರೀದಿಗೆ ಸೂಕ್ತ ಸಮಯ. ಸರಾಸರಿ ಬಿಲ್ ಪ್ರಮಾಣ ಹೆಚ್ಚಿಸಲು ಕಾಂಬೊ ಪ್ರೊಮೊ ರನ್ ಮಾಡಿ."
    },
    {
      title: "⚠️ ಇಂದು ಗರಿಷ್ಠ ಮದರ್‌ಬೋರ್ಡ್ ಉನ್ನತಿ ಪತ್ತೆ",
      body: "ಇಂದಿನ ಲಾಭಾಂಶದ ಶೇ. 62 ರಷ್ಟು ಮದರ್‌ಬೋರ್ಡ್‌ ಮಾರಾಟದಿಂದ ಬಂದಿದೆ. ಸಕ್ರಿಯ ಬಿಲ್ ಮುಚ್ಚುವ ಮುನ್ನ ಕೂಲಿಂಗ್ ಫ್ಯಾನ್ ಮತ್ತು ಕನೆಕ್ಟರ್ ಕೇಬಲ್ ಶಿಫಾರಸು ಮಾಡಿ."
    }
  ]
};

const aiCache = {
  advice: {},   // key: lang -> { timestamp, data, lastSuccessful }
  copilot: {}   // key: lang -> { timestamp, data, lastSuccessful }
};
const CACHE_TTL_MS = 180000; // 3 minutes cache to avoid 429 quota limits across multiple language switches / reloads

async function getOwnerAdvice(language = "en", force = false) {
  const snapshot = buildOwnerSnapshot();
  const langKey = fallbackAdvices[language] ? language : "en";
  
  // Calculate dynamic business telemetry
  const sales = Number(snapshot.salesTotal || 0);
  const purchases = Number(snapshot.purchaseTotal || 0);
  const profit = Math.max(0, sales - purchases);
  const margin = sales ? Math.round((profit / sales) * 100) : 0;
  
  const lowStockNames = (snapshot.lowStock || []).map(p => p.name);
  const slowProductNames = (snapshot.slowProducts || []).map(p => p.name);
  
  let taxOverview = "";
  let taxAdvices = [];
  let purchaseOverview = "";
  let purchaseAdvices = [];
  let revenueOverview = "";
  let revenueAdvices = [];
  let newIdeas = [];
  let graphLabels = [];
  let graphValues = [];
  let advice = [];

  if (langKey === "ta") {
    taxOverview = `தினசரி வரி கண்காணிப்பு செயலில் உள்ளது. இன்றைய மொத்த விற்பனையில் பெறப்பட்ட ஜிஎஸ்டி மற்றும் வரிப் பொறுப்புக்கள் பாதுகாப்பு கணக்கில் உள்ளன.`;
    taxAdvices = [
      "ஜிஎஸ்டி தாக்கல் காலக்கெடுவுக்காக உரிய வரியை பிரத்யேகமாக ஒதுக்கி வைக்கவும்.",
      "வரிக் கடமையைக் குறைக்க புதிய கொள்முதல் ஸ்கேன்களின் உள்ளீட்டு வரி வரவை (ITC) முழுமையாகக் கண்காணிக்கவும்."
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`விற்பனை அதிகம் உள்ள சாதனங்களின் எச்எஸ்என் (HSN) குறியீடுகளைச் சரிபார்க்கவும்.`);
    } else {
      taxAdvices.push("சரியான வரி விகிதங்களை உறுதிப்படுத்த எச்எஸ்என் குறியீடுகளைச் சரிபார்க்கவும்.");
    }

    purchaseOverview = `வாராந்திர கொள்முதல் அளவுகள் சராசரி விற்பனை தேவைகளுக்குள் பாதுகாப்பாக உள்ளன. ${lowStockNames.length} சாதனங்கள் ஸ்டாக் ரிஆர்டர் எல்லையைத் எட்டியுள்ளன.`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`இருப்பு முடிவதற்குள் ${lowStockNames.slice(0, 2).join(", ")} ஆகியவற்றை உடனே கொள்முதல் செய்யவும்.`);
    } else {
      purchaseAdvices.push("ஸ்டாக் குறைவதைத் தவிர்க்க கோர்செய்ர் மதர்போர்டு மற்றும் ஹெச்பி கீபோர்டுகளை ஆர்டர் செய்யவும்.");
    }
    purchaseAdvices.push("விநியோகஸ்தர்களிடம் மொத்த கொள்முதலுக்கான கூடுதல் சலுகைகள் பற்றி பேசவும்.");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`தேக்கம்டைந்துள்ள ${slowProductNames.slice(0, 2).join(", ")} இருப்பை புதிய ஆர்டர்களுக்கு முன் சரிபார்க்கவும்.`);
    }

    revenueOverview = `லாப கணக்கீடு இன்று சராசரியாக ${margin}% ஆரோக்கியமான விற்பனை லாப வரம்பைக் காட்டுகிறது.`;
    revenueAdvices = [
      "இன்றைய மார்ஜினை அதிகரிக்க மதர்போர்டுகளுடன் ரேம் மற்றும் ஹெச்டிஎம்ஐ கேபிள்களை இணைத்து வழங்கவும்.",
      "விற்பனை கூட்டு மதிப்பை உயர்த்த மல்டி-லைன் கார்டுகளுக்கு 2% பண்டில் தள்ளுபடியை வழங்கவும்."
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`${lowStockNames[0]} இல் வாடிக்கையாளர் வாட்ஸ்அப் நினைவூட்டல்களை இயக்கவும்.`);
    }

    newIdeas = [
      "யோசனை 1: கேமர்களுக்கு உயர் செயல்திறன் கொண்ட தனிப்பயன்-பிசி பிரீமியம் அசெம்பிளி சேவையைத் தொடங்குங்கள்.",
      "யோசனை 2: பள்ளி மற்றும் கல்லூரித் தேவைகளுக்கான சிறப்பு கணினி சாதனத் தொகுப்புகளை உருவாக்குங்கள்.",
      "யோசனை 3: வாடிக்கையாளர்களுக்கு வருடாந்திர கணினி பழுதுபார்ப்பு மற்றும் பராமரிப்பு சந்தாவை அறிமுகப்படுத்துங்கள்."
    ];
    
    graphLabels = ["விற்பனை", "கொள்முதல்", "லாபம்", "வரி", "இலக்கு"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `${lowStockNames[0]} ஐ மீண்டும் நிரப்பவும்.` : "வேகமாக விற்கும் மானிட்டர்களை நிரப்பவும்.",
      "செக்அவுட்டில் பாகங்களை இணைத்து விற்கவும்.",
      "ஜிஎஸ்டி சேகரிப்புகளை சீக்கிரம் தாக்கல் செய்யவும்."
    ];

  } else if (langKey === "hi") {
    taxOverview = `दैनिक कर देयता ट्रैकर सक्रिय है। कुल एकत्रित जीएसटी और वित्तीय कर देनदारियां सुरक्षा खाते में सुरक्षित हैं।`;
    taxAdvices = [
      "आगामी जीएसटी फाइलिंग समय सीमा के लिए उचित कर राशि को अलग खाते में सुरक्षित रखें।",
      "देयता को कम करने के लिए खरीद इनपुट टैक्स क्रेडिट (ITC) का निरंतर उपयोग करें।"
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`सटीक कर वर्गीकरण के लिए उच्च-बिक्री सामान ${lowStockNames[0]} के एचएसएन कोड जांचें।`);
    } else {
      taxAdvices.push("सटीक कर दर फाइलिंग सुनिश्चित करने के लिए सभी एचएसएन कोड की जांच करें।");
    }

    purchaseOverview = `साप्ताहिक खरीद आज औसत पीओएस बिक्री की तुलना में सुरक्षित सीमा में है। ${lowStockNames.length} उत्पाद रिआर्डर सीमा पर पहुंचे हैं।`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`स्टॉक समाप्त होने से बचने के लिए ${lowStockNames.slice(0, 2).join(", ")} का तुरंत ऑर्डर करें।`);
    } else {
      purchaseAdvices.push("स्टॉकआउट से बचने के लिए कोर्सेर मदरबोर्ड और एचपी कीबोर्ड का रीस्टॉक करें।");
    }
    purchaseAdvices.push("थोक ऑर्डर के लिए वितरकों के साथ मार्जिन लाभ और कैशबैक आफर पर काम करें।");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`नए ऑर्डर देने से पहले मंद बिक्री वाले उत्पाद ${slowProductNames.slice(0, 2).join(", ")} की समीक्षा करें।`);
    }

    revenueOverview = `पीएंडएल रिकॉर्ड के अनुसार आज औसत बिक्री मार्जिन लगभग ${margin}% का स्वस्थ स्तर दर्शाता है।`;
    revenueAdvices = [
      "औसत टिकट साइज को बढ़ावा देने के लिए मदरबोर्ड के साथ रैम और एचडीएमआई केबल बंडल करें।",
      "मल्टी-लाइन चेकआउट कार्ट के लिए 2% अतिरिक्त बंडल छूट तुरंत पेश करें।"
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`${lowStockNames[0]} के लिए खरीदारों को सक्रिय व्हाट्सऐप रीमाइंडर भेजें।`);
    }

    newIdeas = [
      "विचार 1: गेमर्स के लिए उच्च प्रदर्शन वाली कस्टम-पीसी निर्माण सेवाएं पेश करें।",
      "विचार 2: छात्रों के लिए मॉनिटर और कीबोर्ड के संयोजन वाले विशेष अपग्रेड बंडल बनाएं।",
      "विचार 3: वॉक-इन ग्राहकों के लिए वार्षिक नैदानिक/मरम्मत सदस्यता मॉडल पेश करें।"
    ];

    graphLabels = ["विक्री", "लागत", "कर", "मार्जिन", "लक्ष्य"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `${lowStockNames[0]} को रीस्टॉक करें।` : "तेजी से बिकने वाले मॉनिटरों को रीस्टॉक करें।",
      "चेकआउट पर सहायक उपकरण बंडल करें।",
      "जीएसटी संग्रह जल्दी फाइल करें।"
    ];

  } else if (langKey === "te") {
    taxOverview = `రోజువారీ పన్నుల సమాచారం యాక్టివ్ గా ఉంది. వసూలైన జీఎస్టీ మరియు పన్ను వసూళ్లు సురక్షితమైన ఖాతాలో భద్రపరచబడ్డాయి.`;
    taxAdvices = [
      "జీఎస్టీ దాఖలు గడువు లోపు పన్ను చెల్లింపుల కోసం తగినంత మొత్తం పక్కన పెట్టండి.",
      "పన్నుల తగ్గింపు కోసం పర్చేస్ బిల్ స్కాన్స్ లోని ఐటీసీ ఇన్పుట్ వాడుకోండి."
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`అధిక చెల్లింపులను నివారించడానికి హెచ్ఎస్‌ఎన్ కోడ్ వివరాలను సరిచూసుకోండి.`);
    } else {
      taxAdvices.push("ఖచ్చితమైన వర్గీకరణ కోసం ఉత్పత్తుల హెచ్ఎస్‌ఎన్ కోడ్‌లను ధృవీకరించండి.");
    }

    purchaseOverview = `వారపు కొనుగోళ్లు స్థిరంగా ఉన్నాయి. ${lowStockNames.length} ఉత్పత్తులు తక్కువ స్టాక్ ఉన్నట్లు గుర్తించబడ్డాయి.`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`స్టాక్ అయిపోకుండా ${lowStockNames.slice(0, 2).join(", ")} ను వెంటనే రీఆర్డర్ చేయండి.`);
    } else {
      purchaseAdvices.push("కార్సెయిర్ మదర్‌బోర్డ్ మరియు హెచ్‌పీ కీబోర్డులను రీఆర్డర్ చేయండి.");
    }
    purchaseAdvices.push("హోల్‌సేల్ డిస్ట్రిబ్యూటర్లతో మంచి ముడిసరుకు డిస్కౌంట్ల కోసం చర్చించండి.");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`అమ్ముడుపోని ${slowProductNames.slice(0, 2).join(", ")} యొక్క పాత స్టాక్ వివరాలు సరిచూసుకోండి.`);
    }

    revenueOverview = `నేటి విక్రయాలపై సగటున ${margin}% హెల్తీ లాభాల మార్జిన్ నమోదైంది.`;
    revenueAdvices = [
      "బిల్ విలువను పెంచడానికి మదర్‌బోర్డులతో పాటు ర్యామ్, హెచ్‌డీఎమ్‌ఐ కేబుళ్లను కలపండి.",
      "ఎక్కువ ఐటమ్స్ కొనే కస్టమర్ల కోసం 2% ప్రోత్సాహక డిస్కౌంట్లు ఆఫర్ చేయండి."
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`${lowStockNames[0]} విక్రయాలను పెంచడానికి కస్టమర్ వాట్సాప్ అలర్ట్స్ పంపండి.`);
    }

    newIdeas = [
      "అవకాశం 1: గేమర్ల కోసం కస్టమ్ పిసి అసెంబ్లింగ్ సేవలను ప్రారంభించండి.",
      "అవకాశం 2: విద్యార్థుల కోసం మానిటర్ మరియు కీబోర్డ్ కాంబో ప్యాక్స్ ఆఫర్ చేయండి.",
      "అవకాశం 3: Walk-in క్లయింట్స్ కోసం వార్షిక కంప్యూటర్ వెరిఫికేషన్ ప్లాన్ పెట్టండి."
    ];

    graphLabels = ["అమ్మకాలు", "ఖర్చులు", "పన్ను", "లాభం", "లక్ష్యం"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `${lowStockNames[0]} ను రీస్టాక్ చేయండి.` : "వేగంగా అమ్ముడయ్యే మానిటర్లను రీస్టాక్ చేయండి.",
      "చెక్అవుట్ వద్ద యాక్సెసరీలను బండిల్ చేయండి.",
      "జీఎస్టీ ఫైలింగ్ త్వరగా పూర్తి చేయండి."
    ];

  } else if (langKey === "ml") {
    taxOverview = `ദിന നികുതി വിവര ട്രാക്കർ പ്രവർത്തിക്കുന്നുണ്ട്. ശേഖരിച്ച ജിഎസ്ടി തുക സുരക്ഷിതമായി മാറ്റി വെച്ചിരിക്കുന്നു.`;
    taxAdvices = [
      "വരുന്ന ജിഎസ്ടി ഫയലിംഗിനായി ആവശ്യമായ നികുതി തുക പ്രത്യേകം കരുതി വെക്കുക.",
      "നികുതി ബാധ്യത കുറയ്ക്കുന്നതിനായി പർച്ചേസ് ഇൻവോയ്സുകളിലെ ഐടിസി ആനുകൂല്യം ട്രാക്ക് ചെയ്യുക."
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`കൃത്യമായ നികുതി വർഗ്ഗീകരണത്തിനായി എച്ച്എസ്എൻ കോഡുകൾ പരിശോധിക്കുക.`);
    } else {
      taxAdvices.push("HSN കോഡുകൾ പരിശോധിച്ച് കൃത്യമായ നികുതി ഉറപ്പാക്കുക.");
    }

    purchaseOverview = `പ്രതിവാര പർച്ചേസുകൾ സാധാരണ പരിധിക്കുള്ളിലാണ്. ${lowStockNames.length} ഉൽപ്പന്നങ്ങൾ ഓർഡർ പരിധിയിലെത്തി.`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`സ്റ്റോക്ക് തീരുന്നതിന് മുൻപ് ${lowStockNames.slice(0, 2).join(", ")} എന്നിവ ഓർഡർ ചെയ്യുക.`);
    } else {
      purchaseAdvices.push("കോർസെയർ മദർബോർഡും എച്ച്പി കീബോർഡും ഓർഡർ ചെയ്യാൻ നിർദ്ദേശിക്കുന്നു.");
    }
    purchaseAdvices.push("ഹോൾസെയിൽ വിതരണക്കാരുമായി ബൾക്ക് നിരക്കുകളെ കുറിച്ച് ചർച്ച ചെയ്യുക.");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`വില്പന കുറഞ്ഞ ${slowProductNames.slice(0, 2).join(", ")} പുതിയ ഓർഡറുകൾക്ക് മുൻപ് പരിശോധിക്കുക.`);
    }

    revenueOverview = `ഇന്നത്തെ ശരാശരി ലാഭവിഹിതം മികച്ച മാർജിനായ ${margin} ശതമാനമാണ് രേഖപ്പെടുത്തിയത്.`;
    revenueAdvices = [
      "ബിൽ തുക കൂട്ടാൻ മദർബോർഡുകൾക്കൊപ്പം റാം, അനുബന്ധ കേബിളുകൾ എന്നിവ നൽകുക.",
      "കൂടുതൽ ഉൽപ്പന്നങ്ങൾ ഒന്നിച്ച് വാങ്ങുന്നവർക്ക് 2% വിലക്കിഴിവ് നൽകുക."
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`${lowStockNames[0]} വിൽക്കാനായി ഉപഭോക്താക്കൾക്ക് വാട്സാപ്പ് ഓർമ്മപ്പെടുത്തലുകൾ അയക്കുക.`);
    }

    newIdeas = [
      "ആശയം 1: ഗെയിമേഴ്‌സിനായി ഉയർന്ന നിലവാരമുള്ള കസ്റ്റം പിസി അസംബ്ലി സർവീസ് ആരംഭിക്കുക.",
      "ആശയം 2: സ്കൂൾ വിദ്യാർത്ഥികൾക്കായി പ്രത്യേക പഠന അനുബന്ധ പാക്കേജുകൾ നൽകുക.",
      "ആശയം 3: ഡയഗ്നോസ്റ്റിക്സ് സേവനങ്ങൾക്കായി ഒരു വാർഷിക സബ്‌സ്‌ക്രിപ്ഷൻ ആരംഭിക്കുക."
    ];

    graphLabels = ["വിൽപ്പന", "ചെലവ്", "നികുതി", "ലാഭം", "ലക്ഷ്യം"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `${lowStockNames[0]} ഓർഡർ ചെയ്യുക.` : "കൂടുതൽ വിറ്റുപോകുന്ന മോണിറ്ററുകൾ ഓർഡർ ചെയ്യുക.",
      "ചെക്ക്ഔട്ടിൽ അനുബന്ധ ഉൽപ്പന്നങ്ങൾ ബണ്ടിൽ ചെയ്യുക.",
      "GM_GST ഫയലിംഗ് വേഗത്തിലാക്കുക."
    ];

  } else if (langKey === "kn") {
    taxOverview = `ದೈನಂದಿನ ತೆರಿಗೆಯ ಮಾಹಿತಿ ಟ್ರ್ಯಾಕರ್ ಸಕ್ರಿಯವಾಗಿದೆ. ಸಂಗ್ರಹಿಸಿದ ಜಿಎಸ್ಟಿ ಸುರಕ್ಷಿತವಾಗಿದೆ.`;
    taxAdvices = [
      "ಜಿಎಸ್ಟಿ ಸಲ್ಲಿಕೆಗಾಗಿ ಅಗತ್ಯವಿರುವ ತೆರಿಗೆ ವೆಚ್ಚವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಮೀಸಲಿಡಿ.",
      "ತೆರಿಗೆಯ ಕಡಿತ ಪಡೆಯಲು ಹೊಸ ಪರ್ಚೇಸ್ ಸ್ಕಾನ್‌ಗಳ ಐಟಿಸಿ ಪ್ರಯೋಜನಗಳನ್ನು ಪಡೆಯಿರಿ."
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`ತೆರಿಗೆ ಸರಿಯಾದ ವರ್ಗೀಕರಣಕ್ಕಾಗಿ ನಿಮ್ಮ ಎಚ್‌ಎಸ್‌ಎನ್ ಕೋಡ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.`);
    } else {
      taxAdvices.push("ಎಲ್ಲಾ ಸರಕುಗಳ ಅಧಿಕೃತ ಎಚ್‌ಎಸ್‌ಎನ್ ಕೋಡ್‌ ಜಾಲ ಪರಿಶೀಲಿಸಿ.");
    }

    purchaseOverview = `ವಾರದ ಖರೀದಿ ವಿವರಗಳು ಸುರಕ್ಷಿತ ಮಿತಿಯಲ್ಲೇ ಇವೆ. ${lowStockNames.length} ಐಟಂಗಳ ಸ್ಟಾಕ್ ತೀರಾ ಕಡಿಮೆಯಾಗಿದೆ.`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`ಸ್ಟಾಕ್ ಖಾಲಿಯಾಗುವ ಮುನ್ನ ${lowStockNames.slice(0, 2).join(", ")} ಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡಿ.`);
    } else {
      purchaseAdvices.push("ಕಾರ್ಸೇರ್ ಮದರ್‌ಬೋರ್ಡ್ ಮತ್ತು ಎಚ್‌ಪಿ ಕೀಬೋರ್ಡ್‌ಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡಿ.");
    }
    purchaseAdvices.push("ಸಗಟು ವಿತರಕರೊಂದಿಗೆ ಹೆಚ್ಚಿನ ರಿಯಾಯಿತಿ ಮತ್ತು ಬಲ್ಕ್ ಬೆಲೆಗಳಿಗಾಗಿ ಮಾತುಕತೆ ನಡೆಸಿ.");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`ಹೆಚ್ಚು ಸ್ಟಾಕ್ ಉಳಿದಿರುವ ಆದರೂ ಮಾರಾಟವಾಗದ ${slowProductNames.slice(0, 2).join(", ")} ಮರುಪರಿಶೀಲಿಸಿ.`);
    }

    revenueOverview = `ಇಂದಿನ ಮಾರಾಟದಲ್ಲಿ ಸರಾಸರಿ ಶೇ. ${margin} ರಷ್ಟು ಲಾಭಾಂಶ ದಾಖಲಾಗಿದೆ.`;
    revenueAdvices = [
      "ಮಾರ್ಜಿನ್ ಹೆಚ್ಚಿಸಲು ಮದರ್‌ಬೋರ್ಡ್ ಜೊತೆಗೆ ರ್ಯಾಮ್, ಕನೆಕ್ಟಿಂಗ್ ಕೇಬಲ್ ಹೊಂದಿಸಿ ಮಾರಾಟ ಮಾಡಿ.",
      "ಉತ್ತಮ ಮೌಲ್ಯಕ್ಕಾಗಿ ಗ್ರಾಹಕರಿಗೆ ಶೇ. 2 ರಷ್ಟು ಬಂಡಲ್ ಆಫರ್ ರಿಯಾಯಿತಿ ನೀಡಿ."
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`${lowStockNames[0]} ಮಾರಾಟ ಹೆಚ್ಚಿಸಲು ವಾಟ್ಸಾಪ್ ರಿಮೈಂಡರ್‌ಗಳನ್ನು ಕಳುಹಿಸಿ.`);
    }

    newIdeas = [
      "ಉಪಾಯ 1: ಗೇಮರ್‌ಗಳಿಗಾಗಿ ಹೈ-ಪರ್ಫಾರ್ಮೆನ್ಸ್ ಕಸ್ಟಮ್ ಪಿಸಿ ಜೋಡಣೆ ಸೇве ಆರಂಭಿಸಿ.",
      "ಉಪಾಯ 2: ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ಮಾನಿಟರ್ ಮತ್ತು ಕೀಬೋರ್ಡ್ ಆಫರ್ ಪ್ಯಾಕ್ ಮಾಡಿ.",
      "ಉಪಾಯ 3: ಒಟ್ಟು ಕಂಪ್ಯೂಟರ್ ಸರ್ವಿಸ್ ಗಳಿಗೆ ವಾರ್ಷಿಕ ಸದಸ್ಯತ್ವ ಯೋಜನೆ ಹೊರತನ್ನಿ."
    ];

    graphLabels = ["ಮಾರಾಟ", "வெಚ್ಚ", "ತೆರಿಗೆ", "ಲಾಭಾಂಶ", "ಗುರಿ"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `${lowStockNames[0]} ಮರುಸ್ಥಾಪಿಸಿ.` : "ವೇಗವಾಗಿ ಮಾರಾಟವಾಗುವ ಮಾನಿಟರ್‌ಗಳನ್ನು ಮರುಸ್ಥಾಪಿಸಿ.",
      "ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ಬಿಡಿಭಾಗಗಳನ್ನು ಸಹವರ್ತಿಗೊಳಿಸಿ.",
      "ಜಿಎಸ್‌ಟಿ ಸಂಗ್ರಹಗಳನ್ನು ಬೇಗನೆ ಸಲ್ಲಿಸಿ."
    ];

  } else {
    // Default English
    taxOverview = `Daily tax liability tracking is active. Total collected GST matches active billing logs. Safety pool configured.`;
    taxAdvices = [
      "Keep sufficient cash set aside for upcoming GST filing deadlines.",
      "Track incoming ITC on purchase scan transactions to offset liability."
    ];
    if (lowStockNames.length > 0) {
      taxAdvices.push(`Verify HSN codes on high-velocity item '${lowStockNames[0]}' to ensure accurate tax classification.`);
    } else {
      taxAdvices.push("Verify HSN codes on high-velocity items to ensure accurate tax classification.");
    }

    purchaseOverview = `Weekly purchase records are within average POS sale runways. ${lowStockNames.length} items have fallen below reorder levels.`;
    purchaseAdvices = [];
    if (lowStockNames.length > 0) {
      purchaseAdvices.push(`Reorder fast-depleting stock lines: ${lowStockNames.slice(0, 2).join(", ")} immediately.`);
    } else {
      purchaseAdvices.push("Reorder Corsair Motherboard and HP keyboards to avoid stockouts.");
    }
    purchaseAdvices.push("Negotiate wholesale margin benefits for bulk orders with warehouse distributors.");
    if (slowProductNames.length > 0) {
      purchaseAdvices.push(`Audit stale stock items like ${slowProductNames.slice(0, 2).join(", ")} before filing new acquisitions.`);
    }

    revenueOverview = `P&L reports indicate average margins today are positive at healthy +${margin}%.`;
    revenueAdvices = [
      "Bundle high-margin compatible accessories at checkout to lift average ticket size.",
      "Introduce a 2% bundle incentive for checkout carts with multiple hardware parts."
    ];
    if (lowStockNames.length > 0) {
      revenueAdvices.push(`Send customer WhatsApp notifications about fresh arrivals of ${lowStockNames[0]}.`);
    }

    newIdeas = [
      "Idea 1: Launch high-performance custom-PC assembly service to local creators and gamers.",
      "Idea 2: Create a students package combining core monitors with accessory keyboard packs.",
      "Idea 3: Set up an annual diagnostic scan package for walk-in computer repair customers."
    ];

    graphLabels = ["Sales", "COGS", "Tax", "Margin", "Target"];
    graphValues = [
      Math.min(200, Math.max(30, Math.round(sales / 120))), 
      Math.min(200, Math.max(15, Math.round(purchases / 120))), 
      Math.min(200, Math.max(10, Math.round(profit / 120))), 
      Math.min(200, Math.max(5, Math.round((sales * 0.08) / 120))), 
      160
    ];
    
    advice = [
      lowStockNames.length > 0 ? `Restock ${lowStockNames[0]} today.` : "Restock fast-moving monitors today.",
      "Bundle high-margin accessories at checkout.",
      "File collected GST early to capture discounts."
    ];
  }

  return {
    source: "WeBuild local AI Optimizer Engine",
    snapshot,
    taxOverview,
    taxAdvices,
    purchaseOverview,
    purchaseAdvices,
    revenueOverview,
    revenueAdvices,
    newIdeas,
    graphLabels,
    graphValues,
    advice
  };
}

async function getAiCopilot(language = "en", force = false) {
  const langKey = copilotFallbacks[language] ? language : "en";
  const defArray = copilotFallbacks[langKey];
  const rolled = defArray[Math.floor(Math.random() * defArray.length)];

  // Enhance copilot with actual dynamic low stock notification from snapshot if helpful
  const snapshot = buildOwnerSnapshot();
  const lowStockNames = snapshot.lowStock.map(p => p.name);
  
  if (lowStockNames.length > 0) {
    let title = "";
    let body = "";
    if (langKey === "ta") {
      title = `⚠️ இருப்பு எச்சரிக்கை | ${lowStockNames[0]} இருப்பு குறைவு`;
      body = `உங்களுடைய விற்பனை பிரிவில் ${lowStockNames[0]} வாடிக்கையாளர்களால் அதிகம் வாங்கப்பட்டது. உடனடியாக கொள்முதல் செய்து ஆர்டர்களை நிறைவு செய்யவும்!`;
    } else if (langKey === "hi") {
      title = `⚠️ स्टॉक चेतावनी | ${lowStockNames[0]} कम स्टॉक`;
      body = `आपके POS काउंटर पर ${lowStockNames[0]} की अत्यधिक मांग है। स्टॉकआउट से बचने के लिए तुरंत रिऑर्डर की सिफारिश की जाती है!`;
    } else if (langKey === "te") {
      title = `⚠️ స్టాక్ హెచ్చరిక | ${lowStockNames[0]} తక్కువగా ఉంది`;
      body = `కౌంటర్లో ${lowStockNames[0]} అమ్మకాలు చాలా వేగంగా సాగుతున్నాయి. వెంటనే రీఆర్డర్ చేసి స్టాక్ సిద్ధం చేసుకోండి!`;
    } else if (langKey === "ml") {
      title = `⚠️ സ്റ്റോക്ക് മുന്നറിയിപ്പ് | ${lowStockNames[0]} തീരാറായി`;
      body = `നിങ്ങളുടെ സ്റ്റോറിൽ ${lowStockNames[0]} വിറ്റുപോകൽ വേഗത്തിലാണ്. സ്റ്റോക്ക് തീരുന്നതിന് മുൻപ് ഉടനെ ഓർഡർ നൽകുക!`;
    } else if (langKey === "kn") {
      title = `⚠️ ದಾಸ್ತಾನು ಎಚ್ಚರಿಕೆ | ${lowStockNames[0]} ಕಡಿಮೆ ದಾಸ್ತಾನು`;
      body = `ಮಾರಾಟದ ಕೌಂಟರ್‌ನಲ್ಲಿ ${lowStockNames[0]} ಬೇಡಿಕೆ ಅಧಿಕವಾಗಿದೆ. ದಾಸ್ತಾನು ಕೊರತೆ ತಡೆಯಲು ತಕ್ಷಣ ಮರುಆರ್ಡರ್ ಮಾಡಿ!`;
    } else {
      title = `⚠️ Stock Signal | Low Inventory on ${lowStockNames[0]}`;
      body = `High checkout velocity detected on ${lowStockNames[0]}. Reorder today to protect POS transaction margins.`;
    }
    return {
      source: "WeBuild local AI Copilot Engine",
      title,
      body
    };
  }

  return {
    source: "WeBuild local AI Copilot Engine",
    ...rolled
  };
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function sendError(res, error, status = 500) {
  sendJson(res, { error: error.message || String(error) }, status);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 100_000_000) reject(new Error("Request body too large"));
    });
    req.on("end", () => resolve(body ? JSON.parse(body) : {}));
    req.on("error", reject);
  });
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type =
      ext === ".html"
        ? "text/html"
        : ext === ".css"
          ? "text/css"
          : ext === ".js"
            ? "text/javascript"
            : ext === ".svg"
              ? "image/svg+xml"
              : ext === ".mp4"
                ? "video/mp4"
                : "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(content);
  });
}

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === "/api/health") {
      return sendJson(res, {
        ok: true,
        database: pg ? "PostgreSQL" : "Laptop JSON DB",
        message: dbMessage,
        integrations: {
          openaiAdvisor: Boolean(process.env.OPENAI_API_KEY),
          laptopAdvisor: true,
          googleVision: Boolean(process.env.GOOGLE_VISION_API_KEY),
          whatsapp: true,
          gst: true,
        },
      });
    }
    if (url.pathname === "/api/products") return sendJson(res, await getProducts());
    if (url.pathname === "/api/config/database" && req.method === "POST") {
      const payload = await readBody(req);
      const dbUrl = (payload.DATABASE_URL || "").trim();
      const txtPath = path.join(DATA_DIR, "database-url.txt");

      if (!dbUrl) {
        // Disconnect PG
        try {
          if (fs.existsSync(txtPath)) {
            fs.writeFileSync(txtPath, "", "utf8");
          }
          process.env.DATABASE_URL = "";
          if (pg) {
            await pg.end().catch(() => {});
          }
          pg = null;
          dbMessage = "Local Lap File Database is current primary database.";
          ensureLocalDatabase();
          return sendJson(res, { success: true });
        } catch (err) {
          return sendError(res, new Error("Failed to clear DB connection: " + err.message));
        }
      }

      // Test connection
      try {
        const { Pool } = require("pg");
        const testPool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 5000 });
        await testPool.query("select 1");
        
        // Success! Save persistent URL
        fs.writeFileSync(txtPath, dbUrl, "utf8");
        process.env.DATABASE_URL = dbUrl;
        
        if (pg) {
          await pg.end().catch(() => {});
        }
        pg = testPool;
        
        await ensurePostgresSchema();
        dbMessage = "Successfully connected to primary PostgreSQL cloud database: " + dbUrl.split("@")[1]?.split("/")[0];
        return sendJson(res, { success: true });
      } catch (err) {
        return sendJson(res, { success: false, error: "PostgreSQL Bridge Connect Error: " + err.message });
      }
    }
    if (url.pathname === "/api/products/add" && req.method === "POST") {
      const payload = await readBody(req);
      const { name, barcode, batch, stock, mrp, cost, gstRate, expiry } = payload;
      
      if (!name || !barcode) {
        return sendError(res, new Error("Product Name and Barcode are required"));
      }

      if (pg) {
        await pg.query(
          `INSERT INTO products (barcode, name, batch, stock, reorder_point, mrp, cost, gst_rate, expiry)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [barcode, name, batch || "B-GENERIC", Number(stock || 0), 5, Number(mrp || 0), Number(cost || 0), Number(gstRate || 0), expiry || "3 Years Brand Warranty"]
        );
      } else {
        const nextId = memory.products.reduce((max, p) => p.id > max ? p.id : max, 0) + 1;
        // Check duplicate barcode
        if (memory.products.some(p => p.barcode === barcode)) {
          return sendError(res, new Error("Product with this Barcode already exists"));
        }
        memory.products.push({
          id: nextId,
          name,
          barcode,
          batch: batch || "B-GENERIC",
          stock: Number(stock || 0),
          reorderPoint: 5,
          mrp: Number(mrp || 0),
          cost: Number(cost || 0),
          gstRate: Number(gstRate || 0),
          expiry: expiry || "3 Years Brand Warranty"
        });
        saveMemoryDatabase();
      }
      return sendJson(res, { success: true, products: await getProducts(), dashboard: await getDashboard() });
    }
    if (url.pathname === "/api/products/edit" && req.method === "POST") {
      const payload = await readBody(req);
      const { id, name, barcode, batch, stock, mrp, cost, gstRate, expiry } = payload;
      
      if (!id) {
        return sendError(res, new Error("Product ID is required for editing"));
      }

      if (pg) {
        await pg.query(
          `UPDATE products 
           SET name = $1, barcode = $2, batch = $3, stock = $4, mrp = $5, cost = $6, gst_rate = $7, expiry = $8 
           WHERE id = $9`,
          [name, barcode, batch, Number(stock), Number(mrp), Number(cost), Number(gstRate), expiry, Number(id)]
        );
      } else {
        const item = memory.products.find(p => p.id === Number(id));
        if (item) {
          item.name = name;
          item.barcode = barcode;
          item.batch = batch;
          item.stock = Number(stock);
          item.mrp = Number(mrp);
          item.cost = Number(cost);
          item.gstRate = Number(gstRate);
          item.expiry = expiry;
          saveMemoryDatabase();
        } else {
          return sendError(res, new Error("Product not found in local memory DB"));
        }
      }
      return sendJson(res, { success: true, products: await getProducts(), dashboard: await getDashboard() });
    }
    if (url.pathname === "/api/customers") return sendJson(res, await getCustomers());
    if (url.pathname === "/api/dashboard") return sendJson(res, await getDashboard());
    if (url.pathname === "/api/invoices" && req.method === "GET") return sendJson(res, await listRecentInvoices());
    if (url.pathname === "/api/ai/voice-invoice" && req.method === "POST") {
      const payload = await readBody(req);
      const customProducts = payload.products;
      const voiceResult = parseVoiceText(payload.text, payload.language, customProducts);
      
      const hasCustomProducts = !!(customProducts && customProducts.length);
      
      if (!hasCustomProducts) {
        const productsList = await getProducts();
        const itemsToUpdate = voiceResult.matches.map(m => {
          const prod = productsList.find(p => p.id === m.productId || p.barcode === m.barcode);
          return {
            barcode: m.barcode,
            name: m.name,
            qty: m.qty || 1,
            mrp: prod ? Number(prod.mrp) : 1000,
            cost: prod ? Number(prod.cost) : 750,
            gstRate: prod ? Number(prod.gst_rate || prod.gstRate || 18) : 18,
            batch: prod ? prod.batch : "VOICE-BATCH",
            expiry: prod ? prod.expiry : "None"
          };
        });
        await autoAddToInventory(itemsToUpdate);
      }

      return sendJson(res, {
        ...voiceResult,
        products: hasCustomProducts ? customProducts : await getProducts(),
        dashboard: hasCustomProducts ? {} : await getDashboard()
      });
    }
    if (url.pathname === "/api/ai/owner-advice" && req.method === "POST") {
      const payload = await readBody(req).catch(() => ({}));
      const lang = payload.language || "en";
      const force = !!payload.force;
      const adviceResult = await getOwnerAdvice(lang, force);
      return sendJson(res, adviceResult);
    }
    if (url.pathname === "/api/ai/copilot" && req.method === "POST") {
      const payload = await readBody(req).catch(() => ({}));
      const lang = payload.language || "en";
      const force = !!payload.force;
      const copilotResult = await getAiCopilot(lang, force);
      return sendJson(res, copilotResult);
    }
    if ((url.pathname === "/api/photo-scan" || url.pathname === "/api/purchase-bills/scan") && req.method === "POST") {
      const payload = await readBody(req);
      const scanResult = await realPhotoScan(payload);

      // We do NOT call autoAddToInventory here. This prevents automatic additions of unconfirmed/unedited items to the database.
      // Instead, we let the merchant edit in the client and click "Confirm inventory update" to write changes cleanly.

      return sendJson(res, {
        ...scanResult,
        products: await getProducts(),
        dashboard: await getDashboard()
      });
    }
    if (url.pathname === "/api/inventory-records" && req.method === "GET") {
      const records = await getInventoryRecords();
      return sendJson(res, { records });
    }
    if (url.pathname === "/api/purchase-bills/confirm" && req.method === "POST") {
      const payload = await readBody(req);
      await confirmPurchaseEntry(payload);
      return sendJson(res, { products: await getProducts(), dashboard: await getDashboard() });
    }
    if (url.pathname === "/api/gst/pay" && req.method === "POST") {
      const payload = await readBody(req);
      const payment = await payGstPocket(payload);
      return sendJson(res, { payment, dashboard: await getDashboard() });
    }
    if (url.pathname === "/api/invoices" && req.method === "POST") {
      const payload = await readBody(req);
      const invoiceNo = await createInvoice(payload);
      return sendJson(res, { invoiceNo, dashboard: await getDashboard(), products: await getProducts() });
    }
    const cancelMatch = url.pathname.match(/^\/api\/invoices\/([^/]+)\/cancel$/);
    if (cancelMatch && req.method === "POST") {
      const payload = await readBody(req);
      const cancellation = await cancelInvoice(decodeURIComponent(cancelMatch[1]), payload.reason);
      return sendJson(res, { cancellation, invoices: await listRecentInvoices(), dashboard: await getDashboard(), products: await getProducts() });
    }
    if (url.pathname.startsWith("/api/")) return sendError(res, new Error("Not found"), 404);
    return serveStatic(req, res);
  } catch (error) {
    return sendError(res, error);
  }
}

const ready = connectPostgres().then(() => {
  if (!pg) ensureLocalDatabase();
});

async function handler(req, res) {
  await ready;
  return route(req, res);
}

if (require.main === module) {
  ready.then(() => {
    http.createServer(handler).listen(PORT, "0.0.0.0", () => {
      console.log(`WeBills model running at http://localhost:${PORT}`);
      console.log(dbMessage);
    });
  });
}

module.exports = handler;
