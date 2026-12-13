export function isOptimizableLocalImage(src: string | undefined | null): boolean {
  if (!src) return false;
  return src.startsWith('/assets/images/') || src.startsWith('/uploads/');
}
