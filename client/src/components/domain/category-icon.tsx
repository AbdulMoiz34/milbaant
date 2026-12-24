import { Apple, Baby, Backpack, Croissant, Gift, Milk, Package, Shirt, Soup, Wheat, type LucideProps } from 'lucide-react';

export const CATEGORY_ICONS = { soup: Soup, croissant: Croissant, apple: Apple, wheat: Wheat, milk: Milk, shirt: Shirt, baby: Baby, backpack: Backpack, gift: Gift, package: Package } as const;
export type CategoryIconName = keyof typeof CATEGORY_ICONS;

export function CategoryIcon({ name, ...rest }: { name: string } & LucideProps) {
  const Icon = CATEGORY_ICONS[name as CategoryIconName] ?? Package;
  return <Icon aria-hidden strokeWidth={1.8} {...rest} />;
}
