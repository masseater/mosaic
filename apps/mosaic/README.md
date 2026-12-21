# Mosaic site

The site is published at [masseater.dev/mosaic](https://masseater.dev/mosaic).

## Build tool

The Rust tool that builds the files the site serves for each singer. What it needs and a full run are in the [README of the repository](../../README.md); this page explains what its steps do and what they leave behind.

The tool has four steps, and `all` runs them in order. `songs` lists the songs of the singer on [VocaDB](https://vocadb.net), derived voicebanks included, one request at a time with a second between requests. `pool` fetches the thumbnail of every song that has a video on Niconico or YouTube, reading the Niconico thumbnails from the page of the video with at most four requests at once, and describes each thumbnail by its colors. `solve` fetches the official illustration of the singer and gives each place of it the thumbnail whose colors fit best, once for each variant of the singer. `site` packs the thumbnails four by four, each 640 by 360 pixels, into WebP files and writes the tile list and the share image into the folder the site serves.

Give a step and then the singers to run, such as `cargo run --release -- pool miku teto`, and `--limit` to cap the number of songs taken from VocaDB. Everything a step downloads stays in `crate/.cache/`, so a later run fetches only the new songs. A cold run for Hatsune Miku took 2 hours 40 minutes to crawl VocaDB, 57 minutes to fetch the thumbnails, 3 minutes to solve and about 22 minutes for each of the 8 variants of the site, which is more than one CI job allows.
