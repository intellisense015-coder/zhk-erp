import { z } from "zod";

const positiveNumber = z.number().positive("Must be greater than 0");
const nonNegativeNumber = z.number().min(0, "Cannot be negative");
const requiredText = (label: string) =>
  z.string().trim().min(1, `${label} is required`);

export const productSchema = z.object({
  name: requiredText("Product name"),
  sku: requiredText("SKU"),
  brand: requiredText("Brand"),
  model: requiredText("Model"),
  color: requiredText("Color"),
  description: z.string().trim().max(500, "Description must be 500 characters or less").optional(),
  imageUrl: z.string().trim().url("Enter a valid image URL").optional().or(z.literal("")),
  // Hidden form inputs serialize an unset optional value as "". Keep that
  // empty value valid; the database payload already normalizes it to null.
  imageSource: z.literal("catalog").or(z.literal("")).optional(),
  category: requiredText("Category"),
  vendorName: requiredText("Supplier"),
  vendorContactNumber: z.string().trim().refine((value) => !value || /^[+()\d\s-]{7,}$/.test(value), "Enter a valid supplier contact number"),
  vendorCompany: z.string().trim().optional(),
  costPrice: positiveNumber,
  sellingPrice: positiveNumber,
  inStockQuantity: nonNegativeNumber,
  paidAmount: nonNegativeNumber,
  reorderLevel: nonNegativeNumber,
}).superRefine((values, context) => {
  const totalCost = values.costPrice * values.inStockQuantity;
  if (values.paidAmount > totalCost) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["paidAmount"], message: "Amount paid cannot exceed the total cost." });
  }
});

export const purchaseSchema = z.object({
  supplierId: z.string().optional(),
  vendorName: requiredText("Supplier name"),
  supplierContactNumber: z.string().trim().regex(/^[+()\d\s-]{7,}$/, "Enter a valid contact number"),
  supplierCompany: z.string().trim().optional(),
  productId: requiredText("Product"),
  quantity: positiveNumber,
  unitCost: positiveNumber,
  paidAmount: nonNegativeNumber,
  capitalId: z.string().trim().optional(),
  fundingSource: z.enum(["capital", "supplier-credit", "other"]),
}).superRefine((values, context) => {
  if (values.fundingSource === "capital" && !values.capitalId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["capitalId"], message: "Capital account is required for capital-funded stock" });
  }
  if (values.fundingSource !== "capital" && values.capitalId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["capitalId"], message: "Remove the capital account for non-capital funding" });
  }
});

export const purchaseEditSchema = z.object({
  quantity: z.number().int("Quantity must be a whole number").positive("Must be greater than 0"),
  unitCost: z.number().positive("Must be greater than 0"),
});

export const saleLineItemSchema = z.object({
  productId: requiredText("Product"),
  quantity: positiveNumber,
  unitSellingPrice: positiveNumber,
  discount: nonNegativeNumber,
});

export const saleSchema = z.object({
  customerId: z.string().optional(),
  customerName: requiredText("Customer name"),
  customerContactNumber: z.string().trim().regex(/^[+()\d\s-]{7,}$/, "Enter a valid contact number"),
  customerCode: z.string().trim().regex(/^[A-Za-z0-9_-]{3,}$/, "Customer code is generated automatically"),
  items: z.array(saleLineItemSchema).min(1, "Add at least one product"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid work email"),
  password: z.string().min(1, "Password is required"),
});

export type ProductFormValues = z.infer<typeof productSchema>;
export type PurchaseFormValues = z.infer<typeof purchaseSchema>;
export type PurchaseEditFormValues = z.infer<typeof purchaseEditSchema>;
export type SaleFormValues = z.infer<typeof saleSchema>;
export type SaleLineItemFormValues = z.infer<typeof saleLineItemSchema>;
export type ExchangeFormValues = {
  mode: "exchange" | "buyback";
  customerId?: string;
  customerName: string;
  customerContactNumber: string;
  customerCode: string;
  givenProductId: string;
  givenQuantity: number;
  tradeInUnitValue: number;
  receivedProductId?: string;
  receivedQuantity?: number;
  receivedUnitSellingPrice?: number;
  receiveSource?: "inventory" | "supplier";
  supplierId?: string;
  supplierName: string;
  supplierContactNumber: string;
  supplierCompany?: string;
  supplierUnitCost: number;
  supplierPaidAmount: number;
};
export type LoginFormValues = z.infer<typeof loginSchema>;
