/** A nominee as written in the award data files: a title, or [label, detail]. */
export type RawOption = string | [label: string, detail: string];
/**
 * [category, nominees, film]. `film` says which part names the film or show the nominee stands
 * for (used for posters): the label (default), or the detail (people, scores). A detail starting
 * "from " (songs) always names the film.
 */
export type RawCategory = [name: string, options: RawOption[], film?: "label" | "detail"];
export type RawSection = { name: string; categories: RawCategory[] };
