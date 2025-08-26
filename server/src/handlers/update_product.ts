import { db } from '../db';
import { productsTable } from '../db/schema';
import { type UpdateProductInput, type Product } from '../schema';
import { eq } from 'drizzle-orm';

export const updateProduct = async (input: UpdateProductInput): Promise<Product | null> => {
  try {
    // Check if product exists first
    const existingProduct = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, input.id))
      .execute();

    if (existingProduct.length === 0) {
      return null;
    }

    // Build update object with only provided fields
    const updateData: any = {
      updated_at: new Date()
    };

    // Add fields that are provided in input
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.category !== undefined) updateData.category = input.category;
    if (input.provider !== undefined) updateData.provider = input.provider;
    if (input.denomination !== undefined) updateData.denomination = input.denomination.toString();
    if (input.price !== undefined) updateData.price = input.price.toString();
    if (input.cost_price !== undefined) updateData.cost_price = input.cost_price.toString();
    if (input.is_active !== undefined) updateData.is_active = input.is_active;
    if (input.sort_order !== undefined) updateData.sort_order = input.sort_order;

    // Update product record
    const result = await db.update(productsTable)
      .set(updateData)
      .where(eq(productsTable.id, input.id))
      .returning()
      .execute();

    if (result.length === 0) {
      return null;
    }

    // Convert numeric fields back to numbers before returning
    const product = result[0];
    return {
      ...product,
      denomination: parseFloat(product.denomination),
      price: parseFloat(product.price),
      cost_price: parseFloat(product.cost_price)
    };
  } catch (error) {
    console.error('Product update failed:', error);
    throw error;
  }
};