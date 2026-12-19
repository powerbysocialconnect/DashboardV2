"use client";

import React, { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ImageUploadField } from "./ImageUploadField";
import type { PickerCategory, PickerProductLike } from "@/lib/themes/catalogPicker";

export interface QuickCreateCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoriesEndpoint: string;
  uploadEndpoint?: string;
  onCreated: (category: PickerCategory) => void;
}

/**
 * Side-panel form to create a new category without leaving the theme editor
 * or losing any unsaved editor changes.
 */
export function QuickCreateCategoryDialog({
  open,
  onOpenChange,
  categoriesEndpoint,
  uploadEndpoint,
  onCreated,
}: QuickCreateCategoryDialogProps) {
  const [name, setName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setImageUrl("");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a category name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(categoriesEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          imageUrl: imageUrl.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        category?: PickerCategory;
        error?: string;
      };
      if (!res.ok || !data.category) {
        setError(data.error || "Could not create category.");
        return;
      }
      toast.success(`Created "${data.category.name}"`);
      onCreated(data.category);
      reset();
      onOpenChange(false);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent
        data-testid="quick-create-category-dialog"
        className="w-[calc(100vw-1.5rem)] max-w-md sm:left-auto sm:right-4 sm:top-4 sm:bottom-4 sm:translate-x-0 sm:translate-y-0 sm:flex sm:flex-col sm:justify-between overflow-y-auto"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 flex-1">
          <DialogHeader>
            <DialogTitle>New category</DialogTitle>
            <DialogDescription>
              Saves to your store right away and selects it here. Your unsaved editor changes stay safe.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="quick-cat-name">Category name</Label>
              <Input
                id="quick-cat-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. Summer dresses"
                maxLength={120}
                autoFocus
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Photo (optional)</Label>
              <ImageUploadField
                value={imageUrl}
                onChange={setImageUrl}
                uploadEndpoint={uploadEndpoint}
                fieldKey="category_image"
                sectionId="quick_create_category"
                label="Category photo"
                placeholder="https://… or upload a photo"
                compact
              />
            </div>

            {error && (
              <p className="text-xs text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="mt-auto pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              Create category
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface QuickCreateProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productsEndpoint: string;
  uploadEndpoint?: string;
  currency: string;
  categories?: PickerCategory[];
  defaultCategoryId?: string;
  onCreated: (product: PickerProductLike) => void;
}

/**
 * Side-panel form to create a new product without leaving the theme editor
 * or losing any unsaved editor changes.
 */
export function QuickCreateProductDialog({
  open,
  onOpenChange,
  productsEndpoint,
  uploadEndpoint,
  currency,
  categories = [],
  defaultCategoryId,
  onCreated,
}: QuickCreateProductDialogProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [categoryId, setCategoryId] = useState(defaultCategoryId || "__none__");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setPrice("");
    setImageUrl("");
    setCategoryId(defaultCategoryId || "__none__");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const numericPrice = Number(price);
    if (!trimmed) {
      setError("Enter a product name.");
      return;
    }
    if (price.trim() === "" || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setError("Enter a valid price.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(productsEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          price: numericPrice,
          imageUrl: imageUrl.trim() || undefined,
          categoryId: categoryId !== "__none__" ? categoryId : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        product?: PickerProductLike;
        error?: string;
      };
      if (!res.ok || !data.product) {
        setError(data.error || "Could not create product.");
        return;
      }
      toast.success(`Saved "${data.product.name}" as a draft`, {
        description: "Add stock and details in Products before it goes on sale.",
        action: {
          label: "Add details in Products",
          onClick: () => {
            window.open(`/dashboard/products/${data.product!.id}`, "_blank", "noopener,noreferrer");
          },
        },
      });
      onCreated(data.product);
      reset();
      onOpenChange(false);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeCategories = categories.filter((c) => c.active !== false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent
        data-testid="quick-create-product-dialog"
        className="w-[calc(100vw-1.5rem)] max-w-md sm:left-auto sm:right-4 sm:top-4 sm:bottom-4 sm:translate-x-0 sm:translate-y-0 sm:flex sm:flex-col sm:justify-between overflow-y-auto"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 flex-1">
          <DialogHeader>
            <DialogTitle>New product</DialogTitle>
            <DialogDescription>
              Saves as a draft with 0 stock and selects it here. Your unsaved editor changes stay safe.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="quick-prod-name">Product name</Label>
              <Input
                id="quick-prod-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. Linen overshirt"
                maxLength={200}
                autoFocus
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quick-prod-price">Price ({currency})</Label>
              <Input
                id="quick-prod-price"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  setError(null);
                }}
                placeholder="29.00"
                disabled={submitting}
              />
            </div>

            {activeCategories.length > 0 && (
              <div className="space-y-1.5">
                <Label>Category (optional)</Label>
                <Select value={categoryId} onValueChange={setCategoryId} disabled={submitting}>
                  <SelectTrigger>
                    <SelectValue placeholder="No category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No category</SelectItem>
                    {activeCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Photo (optional)</Label>
              <ImageUploadField
                value={imageUrl}
                onChange={setImageUrl}
                uploadEndpoint={uploadEndpoint}
                fieldKey="product_image"
                sectionId="quick_create_product"
                label="Product photo"
                placeholder="https://… or upload a photo"
                compact
              />
            </div>

            {error && (
              <p className="text-xs text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="mt-auto pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim() || price.trim() === ""}>
              {submitting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              Create product
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
