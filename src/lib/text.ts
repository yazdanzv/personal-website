/** Anchor name for a heading. */
export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Joins the parts of a stored label into a readable phrase. */
export const phrase = (text: string) => text.replace(' · Previously', ', previously').replaceAll(' · ', ', ');

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
