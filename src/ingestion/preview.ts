import { listActiveDocuments } from './policy-file.ts';

// A dry run of ingestion: shows what each policy file turns into,
// without calling Gemini or touching the database. Free to run as often as you like.
//
//   npm run ingest:preview                  one line per policy file
//   npm run ingest:preview -- gold-fr-2026  ...plus every chunk of that file, in full
for (const document of await listActiveDocuments()) {
  console.log(
    document.sourceFilename.padEnd(22), document.documentType.padEnd(28),
    `${document.product} / ${document.variant ?? 'default'}`.padEnd(38),
    `hash ${document.contentHash.slice(0, 12)}…`,
  );
}
