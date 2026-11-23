import type { Product, ProductClaim, ProductInput, SessionProducts } from "../types";
import type { ApiTransport } from "./transport";

const demoProduct: Product = {
  id: "demo-product-1",
  tenant_id: "demo",
  sku: "DEMO-1",
  name: "Áo thun cotton cơ bản",
  short_description: "Áo thun cổ tròn, vải cotton.",
  description: "",
  brand: "Livento",
  brand_pronunciation: "Lai-ven-to",
  status: "active",
  price_vnd: 189000,
  stock: 50,
  approved_claims: 1,
  pending_claims: 0,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
};

export function createProductsApi(transport: ApiTransport) {
  const base = (tenantID: string) => `/workspaces/${tenantID}/products`;
  return {
    async listProducts(tenantID: string, includeArchived = false): Promise<Product[]> {
      const result = await transport.request<Product[] | null>(
        `${base(tenantID)}/${includeArchived ? "?include_archived=true" : ""}`,
        { mock: [demoProduct] },
      );
      return Array.isArray(result) ? result : [];
    },

    async getProduct(tenantID: string, productID: string): Promise<Product> {
      return transport.request<Product>(`${base(tenantID)}/${productID}`, {
        mock: { ...demoProduct, id: productID, claims: [] },
      });
    },

    async createProduct(tenantID: string, input: ProductInput): Promise<Product> {
      return transport.request<Product>(`${base(tenantID)}/`, {
        method: "POST",
        body: input,
        mock: { ...demoProduct, id: `product-${Date.now()}` },
      });
    },

    async updateProduct(
      tenantID: string,
      productID: string,
      input: ProductInput,
    ): Promise<Product> {
      return transport.request<Product>(`${base(tenantID)}/${productID}`, {
        method: "PUT",
        body: input,
        mock: { ...demoProduct, id: productID },
      });
    },

    async archiveProduct(tenantID: string, productID: string): Promise<Product> {
      return transport.request<Product>(`${base(tenantID)}/${productID}`, {
        method: "DELETE",
        mock: { ...demoProduct, id: productID, status: "archived" },
      });
    },

    async createProductClaim(
      tenantID: string,
      productID: string,
      // confirmed_risk: the owner accepted the server's CLAIM_RISK_CONFIRMATION_REQUIRED warning.
      input: { claim_type: string; claim_text: string; confirmed_risk?: boolean },
    ): Promise<ProductClaim> {
      return transport.request<ProductClaim>(`${base(tenantID)}/${productID}/claims`, {
        method: "POST",
        body: input,
        mock: {
          id: `claim-${Date.now()}`,
          product_id: productID,
          claim_type: input.claim_type,
          claim_text: input.claim_text,
          status: "draft",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });
    },

    async updateProductClaim(
      tenantID: string,
      productID: string,
      claimID: string,
      input: {
        claim_text?: string;
        claim_type?: string;
        status?: ProductClaim["status"];
        // Required to approve: the wording the person actually read.
        expected_text?: string;
        confirmed_risk?: boolean;
      },
    ): Promise<ProductClaim> {
      return transport.request<ProductClaim>(`${base(tenantID)}/${productID}/claims/${claimID}`, {
        method: "PUT",
        body: input,
        mock: {
          id: claimID,
          product_id: productID,
          claim_type: input.claim_type || "feature",
          claim_text: input.claim_text || "",
          status: input.status || "draft",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });
    },

    async getSessionProducts(tenantID: string, sessionID: string): Promise<SessionProducts> {
      return transport.request<SessionProducts>(`${base(tenantID)}/sessions/${sessionID}`, {
        mock: { session_id: sessionID, product_ids: [], locked: false },
      });
    },

    async setSessionProducts(
      tenantID: string,
      sessionID: string,
      productIDs: string[],
    ): Promise<SessionProducts> {
      return transport.request<SessionProducts>(`${base(tenantID)}/sessions/${sessionID}`, {
        method: "PUT",
        body: { product_ids: productIDs },
        mock: { session_id: sessionID, product_ids: productIDs, locked: false },
      });
    },
  };
}
