use anyhow::Result;

mod artist_picture;
mod assignment;
mod build_pool;
mod build_site;
mod cache_file;
mod character;
mod choose_tiles;
mod cli;
mod fetch_songs;
mod image;
mod matching;
mod nearest;
mod net;
mod number;
mod pool_entry;
mod solve_mosaic;
mod song;
mod transparency;

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn main() -> Result<()> {
    cli::run()
}
