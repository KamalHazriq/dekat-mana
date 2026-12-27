import { Beef, Cat, Coffee, CookingPot, Croissant, EggFried, FishSymbol, Gamepad2, Hamburger, Heart, IceCreamCone, Pizza, Plane, Shrimp, Soup, Store, Ticket, Utensils, type LucideIcon } from 'lucide-react'
import { foodOf, type Food } from '../lib/foods'
import { INK, sortOf } from '../lib/kinds'
import type { Category, Place } from '../lib/places'

const FOOD: Record<Food, LucideIcon> = {
  malay: EggFried, indian: CookingPot, chinese: Soup, japanese: FishSymbol, korean: CookingPot, thai: Soup, arab: Beef, western: Utensils, grill: Beef,
  burger: Hamburger, pizza: Pizza, seafood: Shrimp, street: Store, bakery: Croissant, dessert: IceCreamCone, coffee: Coffee, cats: Cat, games: Gamepad2,
}
const OTHER: Record<Category, LucideIcon> = { food: Utensils, cafe: Coffee, activity: Ticket, date: Heart, travel: Plane }

/** What a place is, as a small drawing in the colour of its kind. The word always stands next to it. */
export function Mark({ place, className = '' }: { place: Pick<Place, 'category' | 'cuisine' | 'type' | 'name' | 'matchedName'>; className?: string }) {
  const food = foodOf(place)
  const Icon = food ? FOOD[food] : OTHER[place.category]
  return <Icon className={`inline-block size-[1.15em] shrink-0 align-[-0.2em] ${INK[sortOf(place)]} ${className}`} aria-hidden="true" />
}
