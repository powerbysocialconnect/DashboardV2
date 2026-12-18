export interface FoldDishItem {
  name: string;
  description: string;
  price: string;
  tags: string;
}

export interface FoldMenuCategory {
  id: string;
  label: string;
  featuredImage: string;
  featuredImageAlt: string;
  featuredName: string;
  featuredDesc: string;
  featuredPrice: string;
  items: FoldDishItem[];
}

export const DEFAULT_MENU_CATEGORIES: FoldMenuCategory[] = [
  {
    id: "breakfast",
    label: "Breakfast",
    featuredImage: "/themes/fold/menu-full-fold.webp",
    featuredImageAlt: "Full Fold breakfast on a plate",
    featuredName: "Full Fold breakfast",
    featuredDesc: "Eggs, sausages, bacon, beans and toast",
    featuredPrice: "13.50",
    items: [
      { name: "Full Fold breakfast", description: "Eggs, sausages, bacon, beans and toast", price: "13.50", tags: "" },
      { name: "Poached eggs & rösti", description: "Herbed greens, chives and lemon", price: "11.50", tags: "V" },
      { name: "Mushrooms on toast", description: "Garlic butter, thyme and sourdough", price: "9.75", tags: "V" },
      { name: "Bacon brioche", description: "Smoked back bacon and brown sauce", price: "7.00", tags: "" },
      { name: "Pear & granola", description: "Poached pear, oats and Greek yoghurt", price: "7.50", tags: "V" },
    ],
  },
  {
    id: "coffee",
    label: "Coffee",
    featuredImage: "/themes/fold/menu-flat-white.webp",
    featuredImageAlt: "Flat white in a ceramic cup",
    featuredName: "Flat white",
    featuredDesc: "Double espresso, silky milk",
    featuredPrice: "3.50",
    items: [
      { name: "Flat white", description: "Double espresso, steamed milk", price: "3.50", tags: "V" },
      { name: "Espresso", description: "Short double shot", price: "2.70", tags: "VG" },
      { name: "Americano", description: "Espresso topped with hot water", price: "3.00", tags: "VG" },
      { name: "Cappuccino", description: "Foamed milk and cocoa", price: "3.60", tags: "V" },
      { name: "Oat latte", description: "Double espresso and oat drink", price: "3.80", tags: "VG" },
    ],
  },
  {
    id: "toasties",
    label: "Toasties",
    featuredImage: "/themes/fold/menu-mushroom-toastie.webp",
    featuredImageAlt: "Mushroom and cheddar toastie",
    featuredName: "Mushroom & cheddar",
    featuredDesc: "Thyme mushrooms and mature cheddar",
    featuredPrice: "8.50",
    items: [
      { name: "Mushroom & cheddar", description: "Thyme mushrooms and mature cheddar", price: "8.50", tags: "V" },
      { name: "Cheddar & red onion", description: "Cheddar and red onion chutney", price: "7.80", tags: "V" },
      { name: "Ham & mustard", description: "Roast ham, cheddar and English mustard", price: "8.90", tags: "" },
      { name: "Tuna melt", description: "Tuna, spring onion and cheddar", price: "8.60", tags: "" },
      { name: "Tomato & pesto", description: "Roasted tomato and basil pesto", price: "8.20", tags: "V" },
    ],
  },
  {
    id: "pastries",
    label: "Pastries",
    featuredImage: "/themes/fold/menu-cinnamon-bun.webp",
    featuredImageAlt: "Cinnamon bun with vanilla glaze",
    featuredName: "Cinnamon bun",
    featuredDesc: "Soft swirls with vanilla glaze",
    featuredPrice: "3.60",
    items: [
      { name: "Cinnamon bun", description: "Soft swirls with vanilla glaze", price: "3.60", tags: "V" },
      { name: "Butter croissant", description: "Flaky pastry with cultured butter", price: "3.00", tags: "V" },
      { name: "Almond croissant", description: "Almond frangipane and flaked almonds", price: "3.80", tags: "V" },
      { name: "Pain au chocolat", description: "Dark chocolate in buttery pastry", price: "3.50", tags: "V" },
      { name: "Lemon loaf", description: "Lemon sponge with a sharp glaze", price: "3.80", tags: "V" },
    ],
  },
  {
    id: "fresh-juices",
    label: "Fresh juices",
    featuredImage: "/themes/fold/menu-cloudy-apple.webp",
    featuredImageAlt: "Glass of cloudy apple juice",
    featuredName: "Cloudy apple",
    featuredDesc: "Pressed apple juice, served chilled",
    featuredPrice: "4.00",
    items: [
      { name: "Cloudy apple", description: "Pressed apple juice, served chilled", price: "4.00", tags: "VG GF" },
      { name: "Orange", description: "Freshly squeezed oranges", price: "4.30", tags: "VG GF" },
      { name: "Carrot & ginger", description: "Carrot, apple and fresh ginger", price: "4.60", tags: "VG GF" },
      { name: "Beetroot & apple", description: "Beetroot, apple and lemon", price: "4.60", tags: "VG GF" },
      { name: "Pink grapefruit", description: "Tart pink grapefruit juice", price: "4.50", tags: "VG GF" },
    ],
  },
  {
    id: "lunch",
    label: "Lunch",
    featuredImage: "/themes/fold/menu-roast-chicken.webp",
    featuredImageAlt: "Roast chicken bowl with grains and greens",
    featuredName: "Roast chicken bowl",
    featuredDesc: "Grains, greens and roasted squash",
    featuredPrice: "12.80",
    items: [
      { name: "Roast chicken bowl", description: "Grains, greens and roasted squash", price: "12.80", tags: "" },
      { name: "Soup of the day", description: "Ask at the counter, served with bread", price: "8.50", tags: "" },
      { name: "Mackerel on toast", description: "Pickled cucumber and horseradish", price: "11.50", tags: "" },
      { name: "Tomato & butter beans", description: "Basil oil and toasted sourdough", price: "10.50", tags: "VG" },
      { name: "Roasted squash salad", description: "Lentils, leaves and cider dressing", price: "11.00", tags: "VG GF" },
    ],
  },
  {
    id: "vegetarian",
    label: "Vegetarian",
    featuredImage: "/themes/fold/menu-beetroot-salad.webp",
    featuredImageAlt: "Beetroot and goat's cheese salad",
    featuredName: "Beetroot & goat's cheese",
    featuredDesc: "Roast beetroot, walnuts and leaves",
    featuredPrice: "11.80",
    items: [
      { name: "Beetroot & goat's cheese", description: "Roast beetroot, walnuts and leaves", price: "11.80", tags: "V GF" },
      { name: "Halloumi brioche", description: "Grilled halloumi and tomato relish", price: "8.40", tags: "V" },
      { name: "Harissa chickpeas", description: "Herbs, lemon and brown rice", price: "10.50", tags: "VG GF" },
      { name: "Leek & cheddar tart", description: "Side salad and mustard dressing", price: "10.90", tags: "V" },
      { name: "Roasted tomato toast", description: "White beans and salad", price: "9.75", tags: "VG" },
    ],
  },
  {
    id: "gluten-free",
    label: "Gluten Free",
    featuredImage: "/themes/fold/menu-buckwheat-pancakes.webp",
    featuredImageAlt: "Buckwheat pancakes with blueberries and yoghurt",
    featuredName: "Buckwheat pancakes",
    featuredDesc: "Blueberries, maple and yoghurt",
    featuredPrice: "10.50",
    items: [
      { name: "Buckwheat pancakes", description: "Blueberries, maple and yoghurt", price: "10.50", tags: "V GF" },
      { name: "Poached eggs & greens", description: "Herbed greens and gluten-free toast", price: "10.80", tags: "V GF" },
      { name: "Coconut yoghurt pot", description: "Berries, seeds and maple", price: "7.20", tags: "VG GF" },
      { name: "Jacket potato", description: "Cheddar, beans and salad", price: "8.50", tags: "V GF" },
      { name: "Flourless chocolate cake", description: "Dark chocolate and crème fraîche", price: "4.80", tags: "V GF" },
    ],
  },
];

export function slugifyCategory(label: string, fallback = "category"): string {
  const s = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || fallback;
}
