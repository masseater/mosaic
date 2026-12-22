# Mosaic

![Mosaic logo](.github/logo.svg)

Mosaic is a website for fans of virtual singers that redraws the official illustration of each singer on its list, such as Hatsune Miku and Kasane Teto, with nothing but the thumbnails of the videos that use the singer, and it is published on [masseater.dev](https://masseater.dev/mosaic/). This repository holds the site and the tool that builds the thumbnail files the site serves.

## Usage

Install [Vite+](https://viteplus.dev), which installs the packages and runs every task, and [Rust](https://www.rust-lang.org/tools/install), whose toolchain version the repository pins. The site is written in TypeScript with [Effect](https://effect.website) and [plover](https://github.com/masseater/plover) and runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/), deployed with [Alchemy](https://alchemy.run). The tool takes the songs of a singer from [VocaDB](https://vocadb.net) and the thumbnails of their videos from [Niconico](https://www.nicovideo.jp) and [YouTube](https://www.youtube.com).

```sh
vp install
cargo run --release -- all miku --limit 50
```

The second command builds the files of Hatsune Miku from 50 songs: it crawls the songs, fetches the thumbnails, matches them to the illustration and writes the files the site serves. Without `--limit 50` it uses every song, which takes hours the first time, and without `miku` it builds every singer.

Every check of the repository runs through `vp run verify`. The README of the app has the details of the site and of the tool.
