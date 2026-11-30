"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { AppError } from "@/lib/errors/app-error";
import { handleActionErrors } from "@/lib/errors/handle-action-errors";
import type { IngredientFormValues } from "@/lib/schemas/products/products";
import {
  addProductIngredientService,
  removeProductIngredientService,
  updateProductIngredientService,
} from "@/lib/services/product-ingredients";

type SaveIngredientPayload = IngredientFormValues & {
  productId: string;
  originalSupplyId?: string;
};

function revalidate(productId: string) {
  revalidatePath(`/products/${productId}/ingredients`);
  revalidatePath("/products");
}

// One line at a time: `originalSupplyId` present means editing that line.
export const saveIngredient = handleActionErrors(
  async (_prev, data: SaveIngredientPayload) => {
    const user = await requireUser();
    const { productId, originalSupplyId, ...input } = data;

    const product = originalSupplyId
      ? await updateProductIngredientService(user.id, productId, originalSupplyId, input)
      : await addProductIngredientService(user.id, productId, input);
    if (!product) throw new AppError("PRODUCT_NOT_FOUND");

    revalidate(productId);
    return product;
  },
);

export const deleteIngredient = handleActionErrors(
  async (_prev, data: { productId: string; supplyId: string }) => {
    const user = await requireUser();
    const product = await removeProductIngredientService(user.id, data.productId, data.supplyId);
    if (!product) throw new AppError("PRODUCT_NOT_FOUND");

    revalidate(data.productId);
    return { removed: true as const };
  },
);
