use anyhow::Result;

mod artist_picture;
mod assignment;
mod build_pool;
mod build_site;
mod character;
mod cli;
mod fetch_songs;
mod image;
mod matching;
mod net;
mod pool_entry;
mod solve_mosaic;
mod song;

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn main() -> Result<()> {
    cli::run()
}
