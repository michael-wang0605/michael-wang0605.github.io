# Private portfolio

The portfolio follows the rest of the site: black space, small Source Code Pro
text, and one luminous object. Each page is a list of names beside a field of
particles that re-forms into an object for the active project. All collection
content and attachments are encrypted. Unrelated public pages and shared styles
are unchanged.

## Routes and entries

- `portfolio.html`: a short introduction and six featured projects.
- `portfolio-work.html`: government, startups, and other experience.
- `portfolio-research.html`: AI bias, ferroptosis, materials benchmarking, and lab tools.
- `portfolio-side-quests.html`: hackathons, competitions, a working paper, and software.
- `portfolio-life.html`: baseball, the fishing photograph, school, a year-only timeline, and community work.
- `portfolio-entry.html?entry=ID`: reusable detail view.

The Archive page and its five entries (`a03`, `a07`, `w04`, `a01`, `a02`) were
removed. The remaining 29 entry URLs are unchanged:

- Work: `w05`, `w01`, `w03`, `w02`, `w06`, `w08`, `w07`.
- Research: `r01`, `r02`, `r04`, `r05`.
- Side Quests: `a04`, `a06`, `q03`, `q02`, `a05`, `r03`, `q01`, `q04`, `q05`, `q06`, `q07`, `q08`.
- Life: `l02`, `l01`, `l03`, `l04`, `l05`, `l06`.

Projects moved to Side Quests were updated rather than duplicated. Existing
public routes were not renamed. `life.html` already redirected into the portfolio
before this task; that file and `life-background.js` remain unchanged.

## Content source

Edit `../personal-website-private/archive/archive.json`, outside the HTTP-served
repository. Its `assets/` directory contains the private attachment sources.
Backups before each content review remain beside it. Never move private source
under the website, even into an ignored folder: HTTP can still serve that folder.

Entries have `id`, `section`, `title`, `date`, `kind`, `summary`, `metadata`, and
`blocks`. Dates must be years or year ranges only (or blank if undocumented).
Optional `status` is `Current`, `Previously`, or `Operationally passive`.
`kind` is the label shown under each name. `metadata` holds the labelled facts on
a project page. Group order controls listing and previous / next order.
`../personal-website-private/update-portfolio-copy.py` holds the current wording.

Optional fields:

- `signal`: a short result shown under the object.
- `object`: the shape shown for the entry. Names are listed by
  `MWPortfolioObject.names` in `portfolio-object.js`.
- `objectAsset`: an image asset to draw as particles instead of a shape.

The optional top-level `featured` array lists the entry IDs shown on the index.

Sections have a `description` and `groups` that reference existing entry IDs. In a grouped
section, an entry left out of every group is not listed. Empty groups are omitted.

Block types: `paragraph`, `heading`, `list`, `quote`, `link`, `media`, `gallery`,
`timeline`, `note`, and `media-slot`. A note with `collapsed: true` is expandable.
Text blocks use `text`; lists use `items`; external links use `label` and `url`.
Media references an ID in `assets`. Images have no download clutter unless
`download: true` is set. Other attachments retain download links.

## Objects

`portfolio-object.js` holds the generic shapes and draws them with plain WebGL.
It runs a copy of itself as a worker to build shapes. It is public, so it must
not contain project names or data: which entry uses which shape stays in the
encrypted archive. Hovering, focusing, or scrolling to a name changes the object.
On narrow screens the object stays above the list. Locking clears it, and
particles made from a photograph are discarded. With reduced motion, objects
change without animation. Without WebGL, the names and text still work.

## Accuracy and privacy

The latest owner instructions govern roles, statuses, naming, prospective
relationships, and experimental findings. Government descriptions stay high-level.
Unverified older research numbers remain only in private provenance pending
underlying evaluation support. No deployments, realized savings, signed customers,
clinical validation, or publication status are inferred.

Public source links are included only where a project / author or award record
was checked. Award wording conflicts and missing evidence are recorded in
`../personal-website-private/portfolio-accuracy-review.md`. The private
`editorialSources` object is stripped from the published encrypted bundle.

Birth and childhood identifiers were removed from the portfolio timeline. Raw
CV / old HTML downloads were replaced by sanitized text references. Originals
remain backed up outside the website. Photo metadata was stripped with identical
decoded pixels. The site no longer hosts a CV or links to one.

## Local rebuild and checks

```powershell
node tools/protect-portfolio.mjs ../personal-website-private/archive/archive.json
node tools/check-portfolio.mjs ../personal-website-private/archive/archive.json
python -m http.server 8000 --bind 0.0.0.0
```

The rebuild verifies the existing password, then atomically replaces
`public/assets/portfolio.enc.json`. A wrong password leaves it unchanged. Never
put a real password in source, command arguments, docs, or browser fixtures.
The optional private `rebuild-portfolio-local.py` helper provides masked local
entry without printing or persisting the secret. The static site has no package
manager or general build step. No deployment is part of this update.

Node checks cover encryption, tampering, private paths, year-only dates, statuses,
all six protected shells, every entry, in-place navigation, Side Quests
session retention, history, assets, locking, and cleanup. Private browser checks
use an intercepted encrypted test copy without replacing real ciphertext. They
cover desktop / tablet / mobile, actual images, sanitized downloads, scrollable
navigation, year-only / privacy audits, statuses, history, lock, refresh, and exit.

Private views keep the same root, starfield canvas, and lifecycle. The only prior
shared-script exception remains the small guarded portfolio history hook in
`site-shell.js`; this update does not change it. Public navigation still clears
the private session. Keys, passwords, and plaintext are not persisted in browser
storage, and attachment Blob URLs are revoked when discarded.

Protection remains browser-side AES-256-GCM with PBKDF2-SHA-256 (600,000
iterations), not server-side authorization. Downloadable ciphertext can be
subjected to offline password guessing; security depends on the password and
host / script integrity. Already public files and history are not made private
by including sanitized copies in this collection.
