import type { DatabaseSync } from 'node:sqlite';
import type { BrandItem, CategoryItem, SpecOption, SpecOptionType } from '../../src/shared/types';

export class SqliteTaxonomyRepository {
  constructor(private readonly db: DatabaseSync) {}

  listCategories(includeInactive = false): CategoryItem[] {
    const q = includeInactive
      ? 'SELECT * FROM categories ORDER BY id ASC'
      : 'SELECT * FROM categories WHERE is_active = 1 ORDER BY id ASC';
    const rows = this.db.prepare(q).all() as unknown as Array<{
      id: number;
      slug: string;
      name: string;
      sku_prefix: string;
      description: string;
      is_active: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      skuPrefix: r.sku_prefix,
      description: r.description,
      isActive: r.is_active === 1,
    }));
  }

  createCategory(input: {
    slug: string;
    name: string;
    skuPrefix: string;
    description: string;
  }): CategoryItem {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        'INSERT INTO categories (slug, name, sku_prefix, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      )
      .run(
        input.slug.trim().toLowerCase(),
        input.name.trim(),
        input.skuPrefix.trim().toUpperCase(),
        input.description.trim(),
        now
      );
    const id = Number(res.lastInsertRowid);
    return {
      id,
      slug: input.slug.trim().toLowerCase(),
      name: input.name.trim(),
      skuPrefix: input.skuPrefix.trim().toUpperCase(),
      description: input.description.trim(),
      isActive: true,
    };
  }

  toggleCategoryActive(id: number, isActive: boolean): void {
    this.db.prepare('UPDATE categories SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
  }

  deleteCategory(id: number): boolean {
    const res = this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listBrands(includeInactive = false): BrandItem[] {
    const q = includeInactive
      ? 'SELECT * FROM brands ORDER BY name ASC'
      : 'SELECT * FROM brands WHERE is_active = 1 ORDER BY name ASC';
    const rows = this.db.prepare(q).all() as unknown as Array<{
      id: number;
      slug: string;
      name: string;
      sku_code: string;
      is_active: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      skuCode: r.sku_code,
      isActive: r.is_active === 1,
    }));
  }

  createBrand(input: { slug: string; name: string; skuCode: string }): BrandItem {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        'INSERT INTO brands (slug, name, sku_code, is_active, created_at) VALUES (?, ?, ?, 1, ?)'
      )
      .run(
        input.slug.trim().toLowerCase(),
        input.name.trim(),
        input.skuCode.trim().toUpperCase(),
        now
      );
    return {
      id: Number(res.lastInsertRowid),
      slug: input.slug.trim().toLowerCase(),
      name: input.name.trim(),
      skuCode: input.skuCode.trim().toUpperCase(),
      isActive: true,
    };
  }

  toggleBrandActive(id: number, isActive: boolean): void {
    this.db.prepare('UPDATE brands SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
  }

  deleteBrand(id: number): boolean {
    const res = this.db.prepare('DELETE FROM brands WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listSpecOptions(): SpecOption[] {
    const rows = this.db
      .prepare('SELECT * FROM spec_options ORDER BY spec_type ASC, sort_order ASC, id ASC')
      .all() as unknown as Array<{
      id: number;
      spec_type: SpecOptionType;
      value: string;
      sort_order: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      specType: r.spec_type,
      value: r.value,
      sortOrder: r.sort_order,
    }));
  }

  createSpecOption(specType: SpecOptionType, value: string): SpecOption {
    const clean = value.trim();
    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM spec_options WHERE spec_type = ?')
      .get(specType) as { m: number };
    const nextOrder = maxRow.m + 1;
    const res = this.db
      .prepare('INSERT INTO spec_options (spec_type, value, sort_order) VALUES (?, ?, ?)')
      .run(specType, clean, nextOrder);
    return {
      id: Number(res.lastInsertRowid),
      specType,
      value: clean,
      sortOrder: nextOrder,
    };
  }

  deleteSpecOption(id: number): boolean {
    const res = this.db.prepare('DELETE FROM spec_options WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}
