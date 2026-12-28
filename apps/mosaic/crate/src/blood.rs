use std::ffi::{CStr, c_char};

use anyhow::{Result, bail, ensure};

use crate::image::{BLOCKS, FEATURES};
use crate::pool_entry::Features;

const ASSIGNED: u8 = 1;
const IMPOSSIBLE: u8 = 2;
const MASK_ROOM: usize = 4096;

#[expect(
    unsafe_code,
    reason = "the functions in Blood are called over the C ABI"
)]
unsafe extern "C" {
    fn mosaic_assign(
        cells: *const f32,
        cells_size: usize,
        weights: *const f32,
        weights_size: usize,
        pool: *const f32,
        pool_size: usize,
        chances: *const u32,
        chances_size: usize,
        chosen: *mut u32,
        chosen_size: usize,
    ) -> u8;
    fn mosaic_sheet(
        filled: *const u8,
        filled_size: usize,
        columns: u64,
        tile_width: u64,
        tile_height: u64,
        picture: *const u8,
        picture_size: usize,
        out: *mut u8,
        out_size: usize,
    ) -> u64;
    fn mosaic_blood_last_trap_msg() -> *const c_char;
}

#[expect(
    unsafe_code,
    reason = "Blood returns null or a string that lives as long as the thread"
)]
fn trap_message() -> String {
    unsafe {
        let message = mosaic_blood_last_trap_msg();
        if message.is_null() {
            return String::new();
        }
        CStr::from_ptr(message).to_string_lossy().into_owned()
    }
}

pub fn assign(
    cells: &[Features],
    weights: &[[f32; BLOCKS]],
    pool: &[Features],
    chances: &[u32],
    variants: usize,
) -> Result<Vec<Vec<usize>>> {
    if cells.is_empty() {
        return Ok(vec![Vec::new(); variants]);
    }
    ensure!(
        weights.len() == cells.len() && chances.len().is_multiple_of(cells.len()),
        "マスと重みの数が合わない"
    );
    let (cells, weights, pool) = (
        cells.as_flattened(),
        weights.as_flattened(),
        pool.as_flattened(),
    );
    let count = cells.len() / FEATURES;
    let mut chosen = vec![0_u32; count * variants];
    #[expect(
        unsafe_code,
        reason = "each pointer has the length of its slice, and every slice outlives the call"
    )]
    let status = unsafe {
        mosaic_assign(
            cells.as_ptr(),
            cells.len(),
            weights.as_ptr(),
            weights.len(),
            pool.as_ptr(),
            pool.len(),
            chances.as_ptr(),
            chances.len(),
            chosen.as_mut_ptr(),
            chosen.len(),
        )
    };
    match status {
        ASSIGNED => Ok(chosen
            .chunks(count)
            .map(|variant| variant.iter().map(|&tile| tile as usize).collect())
            .collect()),
        IMPOSSIBLE => bail!("割り当てられるサムネイルが残っていないマスがある"),
        _ => bail!("割り当ての計算が止まった: {}", trap_message()),
    }
}

pub fn with_transparency(
    filled: &[u8],
    columns: u32,
    tile: (u32, u32),
    picture: &[u8],
) -> Result<Vec<u8>> {
    let mut sheet = vec![0; picture.len() + MASK_ROOM];
    let write = |sheet: &mut Vec<u8>| {
        #[expect(
            unsafe_code,
            reason = "each pointer has the length of its slice, and every slice outlives the call"
        )]
        let size = unsafe {
            mosaic_sheet(
                filled.as_ptr(),
                filled.len(),
                u64::from(columns),
                u64::from(tile.0),
                u64::from(tile.1),
                picture.as_ptr(),
                picture.len(),
                sheet.as_mut_ptr(),
                sheet.len(),
            )
        };
        size as usize
    };
    let size = write(&mut sheet);
    ensure!(size > 0, "透明な部分を書けなかった: {}", trap_message());
    if size > sheet.len() {
        sheet.resize(size, 0);
        write(&mut sheet);
    }
    sheet.truncate(size);
    Ok(sheet)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROUNDS: usize = 60;
    const TILES: [(u32, u32); 3] = [(16, 9), (48, 27), (160, 90)];
    const PICTURE_QUALITY: f32 = 50.0;

    #[test]
    fn a_sheet_keeps_its_picture_and_is_opaque_only_under_its_tiles() {
        let mut rng = fastrand::Rng::with_seed(3);
        for round in 0..ROUNDS {
            let tile = TILES[round % TILES.len()];
            let (columns, rows) = (rng.u32(1..7), rng.u32(1..6));
            let filled: Vec<u8> = (0..columns * rows).map(|_| rng.u8(0..2)).collect();
            let (width, height) = (columns * tile.0, rows * tile.1);
            let colours: Vec<u8> = (0..width * height * 3).map(|_| rng.u8(..)).collect();
            let picture = webp::Encoder::from_rgb(&colours, width, height).encode(PICTURE_QUALITY);
            let sheet = with_transparency(&filled, columns, tile, &picture).unwrap();
            let opaque = webp::Decoder::new(&picture).decode().unwrap();
            let decoded = webp::Decoder::new(&sheet).decode().unwrap();
            let read = image::load_from_memory(&sheet).unwrap().to_rgba8();
            assert_eq!((decoded.width(), decoded.height()), (width, height));
            assert_eq!(read.dimensions(), (width, height));
            for (at, pixel) in decoded.chunks(4).enumerate() {
                let (x, y) = (at as u32 % width, at as u32 / width);
                let cell = y / tile.1 * columns + x / tile.0;
                let alpha = filled[cell as usize] * 255;
                assert_eq!(pixel[3], alpha);
                assert_eq!(read.get_pixel(x, y).0[3], alpha);
                assert_eq!(pixel[..3], opaque[at * 3..at * 3 + 3]);
            }
        }
    }

    #[test]
    fn a_stop_in_blood_becomes_an_error_with_its_reason() {
        let cells = [[0.0; FEATURES]];
        let error = assign(&cells, &[[1.0; BLOCKS]], &cells, &[9], 1).unwrap_err();
        assert!(error.to_string().contains("割り当ての計算が止まった: "));
        assert!(!error.to_string().ends_with(": "));
    }
}
