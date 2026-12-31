# Yazdan Zandiye Vakili Portfolio

Research-led personal portfolio built with Astro, Tailwind CSS, and TypeScript.

## Structure

- `/` introduces the main facts in five chapters: experience, engineering, research, about and contact. Beside the text, 15,600 blocks form a labelled picture of the current job, project or paper. The portrait is assembled by a real merge sort.
- `/experience/`, `/research/`, `/engineering/`, `/about/` and `/contact/` hold the details.
- `/admin/messages/` is the private inbox.

The detail pages share `src/styles/pages.css`. Skills are listed once in `src/config/profile.ts`, with the company where each was used and a related project, and both the experience page and the home page read from that list. When Supabase is not configured, the contact form prepares an email instead of storing the message.

The scene lives in `src/scripts/stage`: `shapes.ts` places the blocks, `renderer.ts` draws them with WebGL 2, `chapters.ts` follows the scroll position, and `index.ts` plays the matching step. The order of the engineering and paper steps there must match the lists in `src/pages/index.astro`. `public/portrait-blocks.png` holds the portrait as 120 × 130 pixels (red is brightness, green is the outline). Without WebGL the page shows a photograph, and with reduced motion it switches between still scenes.

The about photo (`src/scripts/portrait.ts`) starts as an old version made of blocks that new parts replace one at a time. Pointing at it or tapping it shows the old version again in that area.

## Colours

Palettes are defined in `src/config/palettes.ts`. Set `activePalette` to publish one. `npm run dev` shows a switcher for comparing them on any page.

## Content Source

All personal information lives in `src/config/profile.ts`.

Update that file first when changing bio text, social links, education, experience, publications, or skills.

Each entry in `engineeringCases` has an animated figure in `src/components/figures`. They are paired by order in `src/components/sections/EngineeringWork.astro`, so update that list when adding, removing, or reordering cases. Papers with an `illustration` appear as cards in the research section with their own animated figure.

## Local Development

```bash
npm install
npm run dev
```

Then open the local Astro dev server shown in the terminal.

## Build

```bash
npm run build
```

## CV Download

The hero button points to `/cv.pdf`, which is the current software-engineering résumé in `public/cv.pdf`.

## Private Inbox Setup

The contact form stores submissions in Supabase, and the private inbox lives at `/admin/messages`.

1. Create a Supabase project.
2. Run the SQL in `supabase/schema.sql` in the Supabase SQL editor.
3. Create and confirm an email/password Supabase Auth user with the admin email you want to use.
4. Set these public build variables in your local environment and GitHub repository variables:
   - `PUBLIC_SUPABASE_URL` (`https://cjtjvhtubrdomvjikcfa.supabase.co` for the current project)
   - `PUBLIC_SUPABASE_ANON_KEY`
5. Open `/admin/messages`, sign in with the admin account, and review the stored messages.

The site will still build without the variables. The contact form then opens a prepared email instead of storing the message. Never commit a service-role key or copy an anon key from another project.

## GitHub Pages Deployment

The repository includes `.github/workflows/deploy.yml` using Astro's official GitHub Pages action.

If you deploy this as a project site instead of a user site, update the site URL in `src/config/profile.ts` and the `site`/`base` configuration in `astro.config.ts`.

For a standard user site on GitHub Pages, the current defaults are already aligned with `https://yazdanzv.github.io`.
