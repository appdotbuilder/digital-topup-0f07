import { db } from '../db';
import { productsTable } from '../db/schema';
import { type GetProductsInput, type Product } from '../schema';
import { eq, and, asc, type SQL } from 'drizzle-orm';

export const getProducts = async (input?: GetProductsInput): Promise<Product[]> => {
  try {
    // Build conditions array
    const conditions: SQL<unknown>[] = [];

    // Default to active products only unless explicitly specified otherwise
    if (input?.is_active !== false) {
      conditions.push(eq(productsTable.is_active, true));
    } else if (input?.is_active === false) {
      conditions.push(eq(productsTable.is_active, false));
    }

    // Apply optional filters
    if (input?.category) {
      conditions.push(eq(productsTable.category, input.category));
    }

    if (input?.provider) {
      conditions.push(eq(productsTable.provider, input.provider));
    }

    // Build complete query with all clauses
    const baseQuery = db.select().from(productsTable);
    
    const finalQuery = conditions.length > 0
      ? baseQuery
          .where(conditions.length === 1 ? conditions[0] : and(...conditions))
          .orderBy(asc(productsTable.sort_order), asc(productsTable.created_at))
      : baseQuery
          .orderBy(asc(productsTable.sort_order), asc(productsTable.created_at));

    const results = await finalQuery.execute();

    // Convert numeric fields back to numbers
    return results.map(product => ({
      ...product,
      denomination: parseFloat(product.denomination),
      price: parseFloat(product.price),
      cost_price: parseFloat(product.cost_price)
    }));
  } catch (error) {
    console.error('Get products failed:', error);
    throw error;
  }
};