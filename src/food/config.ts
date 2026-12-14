export const MEALS: [string, string][] = [['breakfast', 'Breakfast'], ['snack_am', 'Morning snack'], ['lunch', 'Lunch'], ['snack', 'Afternoon snack'], ['dinner', 'Dinner']]

/** the caffeine drinks every account has in its food list from the start (data/migrations.ts), in the order the Caffeine event shows them */
export const BEV_ORDER = ['Black Coffee', 'Espresso', 'Green Tea', 'Black Tea', 'Energy', 'Energy Zero', 'Cola', 'Cola Zero']
export const sizesFor = (name?: string): [string, number][] =>
  name && /^espresso$/i.test(name) ? [['Espresso', 30], ['Doppio', 60]]
    : [['Cup', 120], ['100 ml', 100], ['150 ml', 150], ['200 ml', 200], ['250 ml', 250], ['500 ml', 500], ['1000 ml', 1000]]
/** meal from clock time: <09:00 breakfast, <11:00 morning snack, <14:00 lunch, <18:00 afternoon snack, else dinner */
export const mealFor = (t?: string | null) => (!t ? 'snack' : t < '09:00' ? 'breakfast' : t < '11:00' ? 'snack_am' : t < '14:00' ? 'lunch' : t < '18:00' ? 'snack' : 'dinner')
/** a drink gets a food entry only when it brings at least 10 kcal */
export const needsEntry = (kcalPer100: number, ml: number) => (kcalPer100 || 0) * ml / 100 >= 10

export const CIQ_CREDIT = 'Generic foods: Anses. 2017. Ciqual French food composition table. Open licence. Values per 100 g of the edible part; carbohydrates exclude fibre; salt = sodium x 2.5.'

// starter foods: name, kcal, protein, carbs, fat, portion, fibre, salt, caffeine (per 100 g)
export const SEED: [string, number, number, number, number, number, number, number, number][] = [["Rolled oats",370,13.5,59,7,60,10,0.01,0],["Low-fat quark",67,12,4,0.3,250,0,0.1,0],["Skyr, plain",63,11,4,0.2,200,0,0.1,0],["Egg (boiled)",155,13,1.1,11,55,0,0.31,0],["Chicken breast (raw)",110,23,0,1.5,180,0,0.15,0],["Minced beef",250,17,0,20,150,0,0.18,0],["Salmon fillet",208,20,0,13,150,0,0.13,0],["Tuna in brine",116,26,0,1,130,0,0.9,0],["Rice (cooked)",130,2.7,28,0.3,200,0.4,0.0,0],["Pasta (cooked)",150,5.5,28,0.9,200,1.8,0.0,0],["Potatoes (boiled)",80,2,17,0.1,250,1.8,0.02,0],["Wholegrain bread",220,7,41,1.5,50,8,1.2,0],["Banana",89,1.1,20,0.3,120,2.6,0.0,0],["Apple",52,0.3,11.4,0.2,150,2.4,0.0,0],["Avocado",160,2,1.9,15,100,6.7,0.06,0],["Broccoli",34,2.8,2.7,0.4,200,2.6,0.06,0],["Tomato",18,0.9,2.6,0.2,120,1.2,0.01,0],["Almonds",579,21,9,50,30,12.5,0.0,0],["Olive oil",884,0,0,100,10,0,0.0,0],["Butter",717,0.9,0.1,81,10,0,0.02,0],["Whole milk",64,3.3,4.8,3.5,200,0,0.1,0],["Gouda",356,25,2,27,30,0,2.0,0],["Whey protein",380,78,7,6,30,0,0.5,0],["Salt, table",0,0,0,0,1,0,97.5,0],["Black Coffee",2,0.1,0,0,120,0,0.01,45],["Espresso",2,0.1,0,0.2,30,0,0.03,200],["Green Tea",1,0,0.2,0,200,0,0,15],["Black Tea",1,0,0.2,0,200,0,0,22],["Energy",45,0,11,0,250,0,0.2,32],["Energy Zero",3,0,0,0,250,0,0.2,32],["Cola",42,0,10.6,0,330,0,0.01,10],["Cola Zero",0.3,0,0,0,330,0,0.02,12]]
/** the food record made from a starter row */
export const seedPayload = ([name, k, p, c, f, portion, fb, sa, caf]: (typeof SEED)[number]) => ({
  name, kcal_per_100g: k, protein_per_100g: p, carbs_per_100g: c, fat_per_100g: f, fibre_per_100g: fb, salt_per_100g: sa,
  caffeine_per_100g: caf, is_caffeine_drink: BEV_ORDER.includes(name), default_portion_g: portion, is_favourite: false, use_count: 0, source: 'manual',
})
